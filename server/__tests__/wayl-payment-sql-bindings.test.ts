import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import { orderItems, orders, payments, products } from "../../shared/schema.js";

const state = vi.hoisted(() => ({
  db: null as unknown,
  provider: vi.fn(),
  drain: vi.fn(async () => ({ processed: 0, failed: 0 })),
}));

vi.mock("../db.js", () => ({ getDb: () => state.db }));
vi.mock("../storage/loyalty-storage.js", () => ({ loyaltyStorage: {} }));
vi.mock("../storage/referral-storage.js", () => ({ ReferralStorage: class {} }));
vi.mock("../services/analytics-tracker.js", () => ({ analyticsTracker: {} }));
vi.mock("../services/loyalty-notifications.js", () => ({ loyaltyNotifications: {} }));
vi.mock("../services/order-notifications.js", () => ({
  sendTelegramMessage: vi.fn(async () => true),
  sendOrderNotification: vi.fn(async () => "sent"),
}));
vi.mock("../services/wayl-client.js", () => ({
  createWaylLink: vi.fn(),
  getWaylLinkByReferenceId: (...args: unknown[]) => state.provider(...args),
}));
vi.mock("../services/payment-maintenance.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/payment-maintenance.js")>();
  // Exercise the real transactional outbox insert without sending messages.
  return { ...actual, processPaymentOutboxForOrder: () => state.drain() };
});

import {
  reconcilePendingWaylPayments,
  recordWaylVerificationDiagnostic,
  verifyAndSyncWaylPayment,
} from "../services/wayl-order-payment.js";

const ORDER_ID = "synthetic-wayl-order";
const PAYMENT_ID = "synthetic-wayl-payment";
const PRODUCT_ID = "synthetic-wayl-product";
const INITIAL_VERIFIED_AT = "2026-12-01T09:15:00.000Z";
let pg: PGlite;

function quoteIdentifier(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

// Match every column selected by the real Drizzle service. Unrelated business
// constraints/triggers belong to the separate migration execution suites.
function fixtureTable(table: PgTable): string {
  const config = getTableConfig(table);
  const columns = config.columns.map((column) => {
    const type = column.getSQLType();
    const idDefault = column.name === "id" && /^(text|varchar)/.test(type)
      ? " DEFAULT gen_random_uuid()::text"
      : "";
    return `${quoteIdentifier(column.name)} ${type}${idDefault}${column.primary ? " PRIMARY KEY" : ""}`;
  });
  return `CREATE TABLE ${quoteIdentifier(config.name)} (${columns.join(", ")});`;
}

beforeAll(async () => {
  pg = new PGlite();
  await pg.waitReady;
  state.db = drizzle(pg);
  for (const table of [orders, payments, products, orderItems]) {
    await pg.exec(fixtureTable(table));
  }
  await pg.exec(`
    CREATE TABLE payment_events (
      id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
      order_id text NOT NULL, event_type text NOT NULL, status text NOT NULL,
      amount numeric NOT NULL, currency text NOT NULL, method text NOT NULL,
      provider text, provider_transaction_id text, idempotency_key text UNIQUE NOT NULL,
      occurred_at timestamptz, evidence jsonb, metadata jsonb, created_by text
    );
    CREATE TABLE payment_stock_reservations (
      order_id text, status text, release_reason text, updated_at timestamptz
    );
    CREATE TABLE payment_outbox (
      event_key text PRIMARY KEY, order_id text, event_type text, payload jsonb,
      status text, next_attempt_at timestamptz
    );
  `);
}, 20_000);

beforeEach(async () => {
  state.provider.mockReset();
  state.drain.mockClear();
  await pg.exec(`
    ALTER TABLE payments DROP CONSTRAINT IF EXISTS synthetic_completion_failure;
    TRUNCATE payment_events, payment_stock_reservations, payment_outbox,
      order_items_relational, payments, orders, products;
  `);
  await pg.query(
    `INSERT INTO products(id,name,price,stock,has_variants,variants)
     VALUES($1,'Synthetic product',55500,2,false,'[]'::jsonb)`,
    [PRODUCT_ID],
  );
  const lines = [{ productId: PRODUCT_ID, productName: "Synthetic product", quantity: 1,
    priceAtPurchase: 55500, lineTotal: 55500 }];
  await pg.query(
    `INSERT INTO orders(id,order_number,status,payment_status,total,rounded_total,
      shipping_cost,items,created_at,updated_at)
     VALUES($1,'SYNTHETIC-WAYL','pending_payment','pending',60500,60500,5000,$2::jsonb,
      now()-interval '2 minutes',now())`,
    [ORDER_ID, JSON.stringify(lines)],
  );
  await pg.query(
    `INSERT INTO payments(id,order_id,method,status,amount,currency,transaction_id,
      provider_response,created_at,updated_at)
     VALUES($1,$2,'wayl','pending',60500,'IQD',$2,$3::jsonb,now()-interval '2 minutes',now())`,
    [PAYMENT_ID, ORDER_ID, JSON.stringify({
      providerStatus: "Created", verifiedAt: INITIAL_VERIFIED_AT,
      attempts: [{ referenceId: ORDER_ID, status: "Created" }],
    })],
  );
  await pg.query("INSERT INTO payment_stock_reservations(order_id,status) VALUES($1,'active')", [ORDER_ID]);
  state.provider.mockResolvedValue({
    referenceId: ORDER_ID, total: 60500, currency: "IQD", status: "Complete",
  });
});

afterAll(async () => { await pg?.close(); });

async function financialState() {
  const result = await pg.query<{
    order_status: string; payment_status: string; record_status: string;
    captures: number; outbox: number; relational_lines: number; reservation_status: string;
  }>(`
    SELECT o.status AS order_status,o.payment_status,p.status AS record_status,
      (SELECT count(*)::int FROM payment_events) AS captures,
      (SELECT count(*)::int FROM payment_outbox) AS outbox,
      (SELECT count(*)::int FROM order_items_relational) AS relational_lines,
      (SELECT status FROM payment_stock_reservations LIMIT 1) AS reservation_status
    FROM orders o JOIN payments p ON p.order_id=o.id WHERE o.id=$1
  `, [ORDER_ID]);
  return result.rows[0];
}

const unchangedFinancialState = {
  order_status: "pending_payment", payment_status: "pending", record_status: "pending",
  captures: 0, outbox: 0, relational_lines: 0, reservation_status: "active",
};

describe("Wayl verification executes parameterized SQL on PostgreSQL", () => {
  it("commits the verified capture with typed JSON evidence and remains idempotent", async () => {
    const first = await verifyAndSyncWaylPayment(ORDER_ID, ORDER_ID);
    expect(first).toMatchObject({ paymentStatus: "paid", orderStatus: "pending", newlyFinalized: true });
    expect(await financialState()).toEqual({
      order_status: "pending", payment_status: "paid", record_status: "completed",
      captures: 1, outbox: 3, relational_lines: 1, reservation_status: "consumed",
    });
    const capture = await pg.query<{ evidence: Record<string, unknown>; metadata: Record<string, unknown> }>(
      "SELECT evidence,metadata FROM payment_events",
    );
    expect(capture.rows[0].evidence).toMatchObject({
      source: "verified_wayl_api", payment_record_id: PAYMENT_ID,
      reference_id: ORDER_ID, provider_status: "Complete",
    });
    expect(capture.rows[0].metadata).toEqual({ gross_collected: 60500, currency: "IQD", payment_method: "wayl" });
    expect(typeof capture.rows[0].metadata.gross_collected).toBe("number");
    const second = await verifyAndSyncWaylPayment(ORDER_ID, ORDER_ID);
    expect(second.newlyFinalized).toBe(false);
    expect((await financialState()).captures).toBe(1);
    expect((await financialState()).outbox).toBe(3);
    expect(state.drain).toHaveBeenCalledTimes(1);
  });

  it("does not create capture evidence while the authoritative provider is still Created", async () => {
    state.provider.mockResolvedValue({ referenceId: ORDER_ID, total: 60500, currency: "IQD", status: "Created" });
    expect((await verifyAndSyncWaylPayment(ORDER_ID, ORDER_ID)).paymentStatus).toBe("pending");
    expect(await financialState()).toEqual(unchangedFinancialState);
    expect(state.drain).not.toHaveBeenCalled();
  });

  it.each([
    { referenceId: "another-order", total: 60500, currency: "IQD" },
    { referenceId: ORDER_ID, total: 60000, currency: "IQD" },
    { referenceId: ORDER_ID, total: 60500, currency: "USD" },
  ])("rejects a Complete result whose reference, amount or currency does not match: %j", async (context) => {
    state.provider.mockResolvedValue({ ...context, status: "Complete" });
    await expect(verifyAndSyncWaylPayment(ORDER_ID, ORDER_ID)).rejects.toMatchObject({ status: 409 });
    expect(await financialState()).toEqual(unchangedFinancialState);
  });

  it("rolls back capture and order changes when the later payment write fails", async () => {
    await pg.exec("ALTER TABLE payments ADD CONSTRAINT synthetic_completion_failure CHECK(status<>'completed')");
    await expect(verifyAndSyncWaylPayment(ORDER_ID, ORDER_ID)).rejects.toThrow();
    expect(await financialState()).toEqual(unchangedFinancialState);
    expect(state.drain).not.toHaveBeenCalled();
  });

  it("persists a bounded diagnostic without changing financial state", async () => {
    await recordWaylVerificationDiagnostic(ORDER_ID, "customer_return", new Error("Synthetic error Bearer synthetic-secret"));
    const result = await pg.query<{ provider_response: Record<string, unknown> }>(
      "SELECT provider_response FROM payments WHERE id=$1", [PAYMENT_ID],
    );
    expect(result.rows[0].provider_response).toMatchObject({
      providerStatus: "Created", verifiedAt: INITIAL_VERIFIED_AT,
      attempts: [{ referenceId: ORDER_ID, status: "Created" }],
      lastVerificationFailure: {
        stage: "customer_return", kind: "Error", message: "Synthetic error [redacted]",
        occurredAt: expect.any(String),
      },
    });
    expect(await financialState()).toEqual(unchangedFinancialState);
  });

  it("records the scheduler diagnostic when a claimed Complete payment cannot commit", async () => {
    await pg.exec("ALTER TABLE payments ADD CONSTRAINT synthetic_completion_failure CHECK(status<>'completed')");
    const result = await reconcilePendingWaylPayments(1);
    expect(result).toEqual({ checked: 1, paid: 0, review: 0, pending: 0, errors: 1 });
    const metadata = await pg.query<{ provider_response: Record<string, unknown> }>(
      "SELECT provider_response FROM payments WHERE id=$1", [PAYMENT_ID],
    );
    expect(metadata.rows[0].provider_response).toMatchObject({
      providerStatus: "Created", verifiedAt: INITIAL_VERIFIED_AT,
      lastRecoveryAttemptAt: expect.any(String),
      lastVerificationFailure: { stage: "scheduler", kind: expect.any(String), occurredAt: expect.any(String) },
    });
    expect(await financialState()).toEqual(unchangedFinancialState);
  });
});
