import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  select: vi.fn(),
  from: vi.fn(),
  where: vi.fn(),
  getOrders: vi.fn(),
}));
vi.mock("../db.js", () => ({ getDb: () => ({ execute: mocks.execute, select: mocks.select }) }));
vi.mock("../storage/index.js", () => ({ storage: { getOrders: mocks.getOrders } }));
vi.mock("../middleware/auth.js", () => ({
  requireAdmin: (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.get("x-test-admin") !== "1") { res.sendStatus(401); return; }
    next();
  },
}));
vi.mock("../services/accounting-engine.js", () => ({
  buildCostResolver: async () => ({ getEffective: () => undefined }),
  buildFulfillmentResolver: async () => new Map(),
  calcOrderProfit: () => ({ cogs: 1000, missingProductLines: 0, fulfillmentCost: null, items: [{ unitCostPrice: 1000 }] }),
  collectProductIds: () => new Set(),
}));

import { createAdminOrderArchiveRouter } from "../routes/admin-order-archive.js";

const app = () => {
  const server = express();
  server.use("/api/admin", createAdminOrderArchiveRouter());
  return server;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.select.mockReturnValue({ from: mocks.from });
  mocks.from.mockReturnValue({ where: mocks.where });
  mocks.execute.mockResolvedValue({ rows: [] });
  mocks.getOrders.mockResolvedValue([]);
  mocks.where.mockResolvedValue([]);
});

describe("admin order payment presentation projection", () => {
  it("adds payment method/status without exposing provider or transaction details", async () => {
    mocks.getOrders.mockResolvedValue([
      { id: "online", status: "pending_payment", paymentStatus: "pending", total: "60500", items: [] },
      { id: "legacy", status: "delivered", paymentStatus: "pending", items: null },
      { id: "missing", status: "payment_review", paymentStatus: "pending", items: [] },
    ]);
    mocks.where.mockResolvedValue([{
      orderId: "online", method: "wayl", status: "pending",
      transactionId: "secret-transaction", providerResponse: { sessionId: "secret-session" },
    }]);

    const response = await request(app()).get("/api/admin/orders").set("x-test-admin", "1");

    expect(response.status).toBe(200);
    expect(response.body[0]).toMatchObject({
      id: "online", paymentMethod: "wayl", paymentRecordStatus: "pending", paymentStatus: "pending", total: "60500",
    });
    expect(response.body[1]).toMatchObject({ id: "legacy", paymentMethod: "cash_on_delivery", paymentRecordStatus: null });
    expect(response.body[2]).toMatchObject({ id: "missing", paymentMethod: null, paymentRecordStatus: null });
    expect(Object.keys(mocks.select.mock.calls[0][0]).sort()).toEqual(["method", "orderId", "status"]);
    expect(JSON.stringify(response.body)).not.toMatch(/secret-|transactionId|providerResponse|sessionId/);
  });

  it("retains archive filtering and skips the payment query for an empty list", async () => {
    mocks.execute.mockResolvedValue({ rows: [{ id: "archived", archived_at: "2026-12-01" }] });
    mocks.getOrders.mockResolvedValue([{ id: "archived", items: [] }]);
    const response = await request(app()).get("/api/admin/orders").set("x-test-admin", "1");
    expect(response.status).toBe(200);
    expect(response.body).toEqual([]);
    expect(mocks.select).not.toHaveBeenCalled();
  });

  it("sends the ledger profit, and still opens the list when the ledger cannot be read", async () => {
    mocks.getOrders.mockResolvedValue([{ id: "o1", status: "delivered", total: "20000", shippingCost: "5000", items: [] }]);
    mocks.execute.mockResolvedValue({ rows: [{ id: "o1", archived_at: null, carrier_fee: "5000", contribution_profit: "9000" }] });
    const ok = await request(app()).get("/api/admin/orders").set("x-test-admin", "1");
    expect(ok.body[0].listProfit).toEqual({ kind: "recorded", amount: 9000, packagingIncluded: true });

    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.execute.mockReset();
    mocks.execute.mockResolvedValueOnce({ rows: [{ id: "o1", archived_at: null }] }).mockRejectedValueOnce(new Error("ledger down"));
    const degraded = await request(app()).get("/api/admin/orders").set("x-test-admin", "1");
    expect(degraded.status).toBe(200);
    expect(degraded.body[0].listProfit).toEqual({ kind: "estimated", amount: 14000, packagingIncluded: false });
  });

  it("keeps payment metadata behind the existing admin authorization", async () => {
    const response = await request(app()).get("/api/admin/orders");
    expect(response.status).toBe(401);
    expect(mocks.getOrders).not.toHaveBeenCalled();
    expect(mocks.select).not.toHaveBeenCalled();
  });
});
