import { describe, it, expect } from "vitest";
import { customerShippingFee, DEFAULT_CUSTOMER_SHIPPING_FEE_IQD, deliveryFeeForOrder, FREE_DELIVERY_OVER_IQD } from "../store-policy";

describe("merchant shipping fallback", () => {
  it("reads dynamic database values without forcing the historical default", () => {
    expect(customerShippingFee("7500")).toBe(7500);
    expect(customerShippingFee(6000)).toBe(6000);
  });
  it("shares one safe fallback only when a setting is invalid", () => {
    for (const value of [null, undefined, "", "bad", 0, -1, Infinity]) {
      expect(customerShippingFee(value)).toBe(DEFAULT_CUSTOMER_SHIPPING_FEE_IQD);
    }
  });
});

describe("deliveryFeeForOrder", () => {
  it("charges the configured fee up to and including the limit", () => {
    expect(deliveryFeeForOrder(0, 5000)).toBe(5000);
    expect(deliveryFeeForOrder(99_999, 5000)).toBe(5000);
    expect(deliveryFeeForOrder(FREE_DELIVERY_OVER_IQD, 6000)).toBe(6000);
    expect(deliveryFeeForOrder(Number.NaN, 5000)).toBe(5000);
  });
  it("is free above the limit", () => {
    expect(deliveryFeeForOrder(100_001, 5000)).toBe(0);
    expect(deliveryFeeForOrder(250_000, 7500)).toBe(0);
  });
});
