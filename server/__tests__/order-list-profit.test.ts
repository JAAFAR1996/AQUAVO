import { describe, expect, it } from "vitest";
import { orderListProfit, type OrderListProfitInput } from "../../shared/order-list-profit.js";

const base: OrderListProfitInput = {
  status: "pending", total: "25000", shippingCost: "5000", carrierFee: "5000",
  cogs: 8000, costMissing: false, fulfillmentCost: null, boxCost: "0", recordedProfit: null,
};

describe("orderListProfit", () => {
  it("uses the ledger profit once the order is delivered", () => {
    expect(orderListProfit({ ...base, status: "delivered", recordedProfit: "7000.5" }))
      .toEqual({ kind: "recorded", amount: 7000.5, packagingIncluded: true });
  });

  it("subtracts the delivery the shop pays when the customer got it free", () => {
    const result = orderListProfit({ ...base, total: "60000", shippingCost: "0", cogs: 20000, fulfillmentCost: 1000 });
    expect(result).toEqual({ kind: "expected", amount: 60000 - 20000 - 5000 - 1000, packagingIncluded: true });
  });

  it("marks an open order as expected and says packaging is not in it yet", () => {
    expect(orderListProfit(base)).toEqual({ kind: "expected", amount: 12000, packagingIncluded: false });
  });

  it("does not count a delivery overcharge as product profit", () => {
    expect(orderListProfit({ ...base, shippingCost: "6000" }).amount).toBe(25000 - 6000 - 8000);
  });

  it.each(["cancelled", "returned", "rejected", "rejected_carrier", "rejected_returned"])(
    "shows no profit for %s, even if an old ledger row exists", (status) => {
      expect(orderListProfit({ ...base, status, recordedProfit: "7000" })).toMatchObject({ kind: "none", amount: null });
    });

  it("falls back to an estimate for delivered orders that predate the ledger", () => {
    expect(orderListProfit({ ...base, status: "delivered", boxCost: "500" }))
      .toEqual({ kind: "estimated", amount: 12000 - 500, packagingIncluded: true });
  });

  it("never invents a profit when a product cost is missing", () => {
    expect(orderListProfit({ ...base, costMissing: true })).toMatchObject({ kind: "unknown", amount: null });
  });
});
