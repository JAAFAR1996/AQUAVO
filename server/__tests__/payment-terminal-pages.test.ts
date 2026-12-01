import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VerifiedOnlinePaymentState } from "../services/wayl-order-payment.js";

const state = vi.hoisted(() => ({ verify: vi.fn() }));
vi.mock("../services/wayl-order-payment.js", async (original) => ({
  ...await original<typeof import("../services/wayl-order-payment.js")>(),
  getVerifiedPaymentState: state.verify,
}));
import { createPaymentPageRouter } from "../routes/payment-pages.js";

const app = express();
app.use("/payment", createPaymentPageRouter());
const query = "?order_id=synthetic-order&payment_id=synthetic-order";
const baseState: VerifiedOnlinePaymentState = {
  orderId: "synthetic-order", orderNumber: "SYNTHETIC", amount: 10_000, currency: "IQD",
  paymentId: "synthetic-order", paymentStatus: "cancelled", providerStatus: "Cancelled",
  orderStatus: "pending_payment", inventoryReview: false, newlyFinalized: false,
};

beforeEach(() => { state.verify.mockReset(); });

describe("Payment result pages use verified terminal state", () => {
  it.each(["Cancelled", "Rejected"])("offers retry only for an open order with provider %s", async (providerStatus) => {
    state.verify.mockResolvedValue({ ...baseState, providerStatus, paymentStatus: providerStatus === "Cancelled" ? "cancelled" : "failed" });
    const response = await request(app).get(`/payment/failed${query}`).expect(200);
    expect(response.text).toContain('id="retry"');
    expect(response.text).toContain("إعادة محاولة الدفع الآمن");
    expect(response.headers["cache-control"]).toContain("no-store");
  });

  it.each(["cancelled", "returned", "delivered", "processing"])("does not offer a payable retry for order status %s", async (orderStatus) => {
    state.verify.mockResolvedValue({ ...baseState, orderStatus });
    const response = await request(app).get(`/payment/failed${query}`).expect(200);
    expect(response.text).not.toContain('id="retry"');
    expect(response.text).not.toContain('href="/checkout"');
    expect(response.text).toContain('href="/contact"');
  });

  it.each([
    ["refunded", "مبلغ الطلب مسترجع"],
    ["partially_refunded", "تم استرجاع جزء من المبلغ"],
  ] as const)("shows %s without claiming a new pending payment or offering a retry", async (paymentStatus, label) => {
    state.verify.mockResolvedValue({ ...baseState, paymentStatus, providerStatus: "Complete", orderStatus: "returned" });
    const redirect = await request(app).get(`/payment/pending${query}`).expect(303);
    expect(redirect.headers.location).toBe(`/payment/failed${query}`);
    const response = await request(app).get(redirect.headers.location).expect(200);
    expect(response.text).toContain(label);
    expect(response.text).toContain("مبلغ العملية الأصلية");
    expect(response.text).not.toContain('id="retry"');
    expect(response.text).not.toContain('href="/checkout"');
    expect(response.text).not.toContain('data-payment-auto="true"');
    expect(response.text).not.toContain("تم الدفع بنجاح");
  });

  it("does not offer a retry when an unknown terminal mapping lacks provider confirmation", async () => {
    state.verify.mockResolvedValue({ ...baseState, paymentStatus: "expired", providerStatus: "Expired" });
    const response = await request(app).get(`/payment/failed${query}`).expect(200);
    expect(response.text).not.toContain('id="retry"');
  });

  it("redirects a stale failure URL to the verified paid page", async () => {
    state.verify.mockResolvedValue({ ...baseState, paymentStatus: "paid", providerStatus: "Complete", orderStatus: "processing" });
    const response = await request(app).get(`/payment/failed${query}`).expect(303);
    expect(response.headers.location).toBe(`/payment/success${query}`);
  });
});

describe("Public payment polling handles stored refund states", () => {
  const script = readFileSync("client/public/payment-flow.js", "utf8");
  it.each(["refunded", "partially_refunded"])("leaves the pending page for %s without presenting a payment URL", async (paymentStatus) => {
    let poll: (() => void) | undefined;
    const replace = vi.fn();
    const root = { dataset: { paymentPage: "pending", paymentAuto: "true", orderId: "synthetic-order", paymentId: "synthetic-order" } };
    const fetch = vi.fn(async (_url: string) => ({ ok: true, json: async () => ({ ...baseState, paymentStatus }) }));
    runInNewContext(script, {
      document: {
        querySelector: (selector: string) => selector === "[data-payment-page]" ? root : null,
        getElementById: () => null,
      },
      window: {
        location: { replace },
        setTimeout: (callback: () => void) => { poll = callback; return 1; },
        clearTimeout: () => {},
      },
      fetch, URLSearchParams,
    });
    expect(poll).toBeTypeOf("function");
    poll?.();
    await vi.waitFor(() => { expect(replace).toHaveBeenCalledWith(`/payment/failed${query}`); });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0]).not.toContain("/retry");
  });
});
