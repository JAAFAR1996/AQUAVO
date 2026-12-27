import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ db: null as unknown, telegram: vi.fn(async (_text: string) => true) }));
vi.mock("../db.js", () => ({ getDb: () => state.db, db: null, pool: null }));
vi.mock("../services/order-notifications.js", () => ({ sendTelegramMessage: state.telegram }));

import { readOrderUpdatesConfig, runDueOrderUpdates } from "../services/customer-order-updates.js";
import { renderOrderReceiptImage } from "../services/order-receipt-image.js";

const read = (name: string) => readFileSync(`migrations/${name}.sql`, "utf8");
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const phoneFunction = `
  CREATE FUNCTION public.aquavo_normalize_iraqi_phone(v text) RETURNS text LANGUAGE sql IMMUTABLE
  AS $$ SELECT '964' || right(regexp_replace(v,'[^0-9]','','g'),10) $$;`;

let pg: PGlite;
let fetchMock: ReturnType<typeof vi.fn>;

async function insertOrder(n: number, status = "pending", extra: Record<string, unknown> = {}) {
  const row = { name: "علي حسين", phone: "07701234567", test: false, pay: "pending", ...extra };
  await pg.query(
    `INSERT INTO orders(id,order_number,status,customer_name,customer_phone,carrier,total,rounded_total,payment_status,is_test)
     VALUES($1,$2,$3,$4,$5,'الطائر المميز للنقل',24800,25000,$6,$7)`,
    [id(n), `FH-261226-0000000${n}`, status, row.name, row.phone, row.pay, row.test]);
}
const sends = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/messages"));
const jobs = async () => (await pg.query<Record<string, any>>(
  "SELECT order_id,job_type,status,provider_status,last_error_code,attempt_count FROM customer_message_jobs ORDER BY order_id,job_type")).rows;
const makeDue = () => pg.exec("UPDATE customer_message_jobs SET due_at=now()-interval '1 second' WHERE status='pending'");
const setStatus = (n: number, status: string) => pg.query("UPDATE orders SET status=$2 WHERE id=$1", [id(n), status]);

beforeEach(async () => {
  pg = new PGlite();
  await pg.exec(`
    SET TIMEZONE='UTC';
    CREATE ROLE aquavo_runtime;
    CREATE TABLE orders(id text PRIMARY KEY,order_number text,status text,customer_name text,customer_phone text,
      carrier text,total numeric,rounded_total numeric,payment_status text,is_test boolean DEFAULT false,
      locale text,shipping_cost numeric DEFAULT 5000,discount_total numeric DEFAULT 0,points_discount numeric DEFAULT 0,
      cashback_used integer DEFAULT 0,items jsonb DEFAULT '[{"productId":"p","productName":"فلتر","quantity":2,"priceAtPurchase":9900,"lineTotal":19800}]',
      created_at timestamp DEFAULT now());
    CREATE TABLE customer_profiles(phone text PRIMARY KEY,whatsapp_marketing_opt_out_at timestamptz);
    CREATE TABLE customer_lifecycle_jobs(provider_message_id text,status text,provider_status text,
      provider_status_at timestamptz,last_error_code text,last_error_at timestamptz,updated_at timestamptz);
    CREATE TABLE schema_migrations(version text PRIMARY KEY,checksum text,notes text,
      applied_at timestamptz DEFAULT now(),rolled_back_at timestamptz);
    INSERT INTO schema_migrations(version) VALUES('0078_accounting_external_handoff_hardening');
    ${phoneFunction}`);
  await pg.exec(read("0079_customer_post_delivery_messaging"));
  await pg.exec(`SET aquavo.migration_checksum='${"a".repeat(64)}'`);
  await pg.exec(read("0106_customer_order_updates"));
  state.db = drizzle(pg);
  state.telegram.mockClear();
  vi.stubEnv("WHATSAPP_CLOUD_ENABLED", "true");
  vi.stubEnv("WHATSAPP_API_VERSION", "v25.0");
  vi.stubEnv("WHATSAPP_PHONE_NUMBER_ID", "123");
  vi.stubEnv("WHATSAPP_ACCESS_TOKEN", "test");
  vi.stubEnv("WHATSAPP_ORDER_INVOICE_TEMPLATE", "aquavo_order_invoice_v1");
  vi.stubEnv("WHATSAPP_ORDER_UPDATES_ACTIVATION_AT", "2026-01-01T00:00:00Z");
  let n = 0;
  fetchMock = vi.fn(async (url: string) => String(url).endsWith("/media")
    ? new Response(JSON.stringify({ id: "media-1" }), { status: 200 })
    : new Response(JSON.stringify({ messages: [{ id: `wamid.${++n}` }] }), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(async () => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); await pg.close(); });

describe("queue", () => {
  it("queues one message per order, however often its status changes", async () => {
    await insertOrder(1);
    await setStatus(1, "processing");
    await setStatus(1, "shipped");
    await setStatus(1, "processing");
    await setStatus(1, "shipped");
    expect((await jobs()).map((j) => j.job_type)).toEqual(["order_invoice"]);
  });

  it("waits for online payment and ignores test orders", async () => {
    await insertOrder(1, "pending_payment");
    await insertOrder(2, "pending", { test: true });
    expect(await jobs()).toEqual([]);
    await setStatus(1, "pending");
    expect(await jobs()).toHaveLength(1);
  });

  it("never blocks an order when the queue itself fails", async () => {
    await pg.exec("ALTER TABLE customer_message_jobs RENAME TO moved");
    await insertOrder(1);
    expect((await pg.query("SELECT 1 FROM orders")).rows).toHaveLength(1);
    await pg.exec("ALTER TABLE moved RENAME TO customer_message_jobs");
  });

  it("still queues the existing delivery-care message and rolls back cleanly", async () => {
    await insertOrder(1);
    await setStatus(1, "shipped");
    await setStatus(1, "delivered");
    expect((await jobs()).map((j) => j.job_type)).toContain("delivery_care");
    await pg.exec(read("0106_customer_order_updates_rollback"));
    await insertOrder(2);
    expect((await jobs()).filter((j) => j.order_id === id(2))).toEqual([]);
  });
});

describe("sending", () => {
  it("sends the receipt picture, tracking number and tracking button exactly once", async () => {
    await insertOrder(1);
    await makeDue();
    expect(await runDueOrderUpdates()).toMatchObject({ enabled: true, sent: 1, failed: 0 });
    await runDueOrderUpdates();
    expect(sends()).toHaveLength(1);
    const upload = fetchMock.mock.calls[0][1].body as FormData;
    expect((upload.get("file") as File).type).toBe("image/png");
    const body = JSON.parse(sends()[0][1].body);
    expect(body.to).toBe("9647701234567");
    expect(body.template.name).toBe("aquavo_order_invoice_v1");
    const [header, text, button] = body.template.components;
    expect(header).toEqual({ type: "header", parameters: [{ type: "image", image: { id: "media-1" } }] });
    expect(text.parameters.map((p: any) => p.text)).toEqual(["علي", "FH-261226-00000001", "25,000 دينار"]);
    expect(button).toMatchObject({ sub_type: "url", index: "0", parameters: [{ text: "FH-261226-00000001" }] });
    expect(JSON.stringify(body)).not.toContain("حسين");
  });

  it("prints the chosen option's picture, and sends even when no picture arrives", async () => {
    await pg.exec(`
      CREATE TABLE products(id text PRIMARY KEY,images jsonb,variants jsonb);
      INSERT INTO products VALUES
        ('a','["/images/a.png"]','[{"id":"v1","image":"/images/a-v1.png"},{"id":"v2"}]'),('b','["/images/b.png"]',NULL);`);
    const line = (productId: string, variantId?: string) =>
      ({ productId, variantId, productName: "فلتر", quantity: 1, priceAtPurchase: 1000, lineTotal: 1000 });
    await insertOrder(1);
    await pg.query("UPDATE orders SET items=$1", [JSON.stringify([line("a", "v1"), line("a", "v2"), line("b"), line("gone")])]);
    await makeDue();
    const answer = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url: string) =>
      String(url).includes("/images/") ? new Response("", { status: 404 }) : answer(url));
    expect(await runDueOrderUpdates()).toMatchObject({ sent: 1 });
    expect(fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.includes("/images/")).map((url) => new URL(url).pathname))
      .toEqual(["/images/a-v1.png", "/images/a.png", "/images/b.png"]);
  });

  it("tries again when the picture upload fails, and never sends without it", async () => {
    await insertOrder(1);
    await makeDue();
    fetchMock.mockRejectedValueOnce(new Error("socket closed"));
    expect(await runDueOrderUpdates()).toMatchObject({ retried: 1, sent: 0 });
    expect(sends()).toHaveLength(0);
    await makeDue();
    expect(await runDueOrderUpdates()).toMatchObject({ sent: 1 });
  });

  it("does not send for a cancelled order or after the customer said stop", async () => {
    await insertOrder(1);
    await setStatus(1, "cancelled");
    await insertOrder(2, "pending", { phone: "07701234568" });
    await pg.exec("INSERT INTO customer_profiles VALUES('9647701234568',now()+interval '1 minute')");
    await makeDue();
    expect(await runDueOrderUpdates()).toMatchObject({ cancelled: 2, sent: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("still sends to someone who stopped marketing and later ordered again", async () => {
    await pg.exec("INSERT INTO customer_profiles VALUES('9647701234567',now()-interval '30 days')");
    await insertOrder(1);
    await makeDue();
    expect(await runDueOrderUpdates()).toMatchObject({ sent: 1 });
  });

  it("retries a clear server error but never an unclear result", async () => {
    await insertOrder(1);
    await makeDue();
    const upload = () => new Response(JSON.stringify({ id: "m" }), { status: 200 });
    fetchMock.mockResolvedValueOnce(upload()).mockResolvedValueOnce(new Response("{}", { status: 503 }));
    expect(await runDueOrderUpdates()).toMatchObject({ retried: 1 });
    await makeDue();
    fetchMock.mockResolvedValueOnce(upload()).mockRejectedValueOnce(new Error("socket closed"));
    expect(await runDueOrderUpdates()).toMatchObject({ failed: 1 });
    await makeDue();
    await runDueOrderUpdates();
    expect(sends()).toHaveLength(2);
  });

  it("closes messages that are older than a day or than the activation", async () => {
    await insertOrder(1);
    await makeDue();
    await pg.exec("UPDATE customer_message_jobs SET created_at=now()-interval '25 hours'");
    await runDueOrderUpdates();
    expect((await jobs())[0]).toMatchObject({ status: "cancelled", last_error_code: "ORDER_UPDATE_TOO_LATE" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends nothing until every setting exists", async () => {
    await insertOrder(1);
    await makeDue();
    for (const key of ["WHATSAPP_ORDER_INVOICE_TEMPLATE", "WHATSAPP_ORDER_UPDATES_ACTIVATION_AT"]) {
      expect(readOrderUpdatesConfig({ ...process.env, [key]: "" })).toBeNull();
    }
    vi.stubEnv("WHATSAPP_ORDER_UPDATES_ACTIVATION_AT", "2999-01-01T00:00:00Z");
    expect(await runDueOrderUpdates()).toMatchObject({ enabled: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("tells the owner once when WhatsApp rejects a message for billing", async () => {
    await insertOrder(1);
    await pg.exec(`UPDATE customer_message_jobs SET status='completed',provider_status='failed',accepted_at=now(),
      last_error_at=now(),last_error_code='WHATSAPP_PROVIDER_FAILED_131042'`);
    expect(await runDueOrderUpdates()).toMatchObject({ alerted: 1 });
    expect(await runDueOrderUpdates()).toMatchObject({ alerted: 0 });
    expect(state.telegram).toHaveBeenCalledTimes(1);
    expect(state.telegram.mock.calls[0][0]).toContain("مشكلة دفع");
  });
});

describe("receipt picture", () => {
  it.each(["ar", "ckb", "en"] as const)("draws a PNG under the WhatsApp limit (%s)", async (locale) => {
    const image = await renderOrderReceiptImage({
      orderNumber: "FH-261226-13180F34", createdAt: new Date("2026-12-26T10:42:00Z"), locale,
      items: Array.from({ length: 40 }, () => ({ name: "رمل جداول طبيعي للأكواسكيب | 2–6 ملم <&>", quantity: 1, total: 1000 })),
      deliveryFee: 5000, discount: 0, total: 45000, isPaid: false,
    });
    expect(image.subarray(1, 4).toString()).toBe("PNG");
    expect(image.readUInt32BE(16)).toBe(1152);
    expect(image.length).toBeLessThan(5 * 1024 * 1024);
  });
});

it("accepts plain values inside jsonb_build_object in the messaging code", async () => {
  const db = drizzle(pg);
  await expect(db.execute(sql`SELECT jsonb_build_object('a',${"x"})`)).rejects.toThrow();
  await expect(db.execute(sql`SELECT jsonb_build_object('a',${"x"}::text)`)).resolves.toBeTruthy();
  // Every bound value must carry a type, or PostgreSQL refuses the statement.
  for (const file of ["whatsapp-lifecycle", "customer-messaging", "customer-order-updates", "whatsapp-delivery-care-replies", "whatsapp-delivery-care-button-inbox"]) {
    const source = readFileSync(`server/services/${file}.ts`, "utf8");
    for (const start of source.matchAll(/jsonb_build_object\(/g)) {
      let depth = 1;
      let end = start.index + start[0].length;
      while (depth > 0) { if (source[end] === "(") depth += 1; if (source[end] === ")") depth -= 1; end += 1; }
      expect(source.slice(start.index, end), file).not.toMatch(/'[a-zA-Z_]+'\s*,\s*\$\{[^{}]*\}\s*[,)]/);
    }
  }
});
