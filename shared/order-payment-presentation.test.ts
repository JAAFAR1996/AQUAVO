import { describe, expect, it } from "vitest";
import { getCustomerPaymentState, getOrderPaymentPresentation, recordedPaymentMethod, type OrderPaymentEvidence, type OrderPaymentState } from "./order-payment-presentation.js";

describe("order payment presentation evidence", () => {
  it.each<[string, OrderPaymentEvidence, OrderPaymentState]>([
    ["created Wayl link", { status: "pending_payment", paymentMethod: "wayl", paymentStatus: "pending", paymentRecordStatus: "pending" }, "online_pending"],
    ["pending checkout with missing method", { status: "pending_payment", paymentStatus: "pending" }, "online_pending"],
    ["payment checkout conflicting with legacy COD fallback", { status: "pending_payment", paymentMethod: "cash_on_delivery", paymentStatus: "pending" }, "review"],
    ["verified Wayl capture", { status: "pending", paymentMethod: "wayl", paymentStatus: "paid", paymentRecordStatus: "completed" }, "online_confirmed"],
    ["historical verified gateway", { paymentMethod: "alqaseh", paymentStatus: "paid" }, "online_confirmed"],
    ["gateway selection without evidence", { paymentMethod: "wayl" }, "online_pending"],
    ["COD before receipt", { paymentMethod: "cash_on_delivery", status: "pending", paymentStatus: "pending", codReceived: false }, "cash_due"],
    ["COD handed to the courier", { paymentMethod: "cash_on_delivery", status: "shipped", paymentStatus: "pending" }, "cash_due"],
    ["delivery does not prove cash remittance", { paymentMethod: "cod", status: "delivered", paymentStatus: "paid", codReceived: false }, "cash_unconfirmed"],
    ["documented cash receipt", { paymentMethod: "cod", codReceived: true }, "cash_received"],
    ["unknown legacy record", { status: "delivered" }, "unconfirmed"],
    ["unknown provider", { paymentMethod: "new_gateway", paymentStatus: "pending" }, "unconfirmed"],
    ["failed payment", { paymentMethod: "wayl", paymentStatus: "failed" }, "failed"],
    ["expired payment", { paymentMethod: "wayl", paymentStatus: "expired" }, "expired"],
    ["cancelled payment", { paymentMethod: "wayl", paymentStatus: "cancelled" }, "cancelled"],
    ["refunded capture", { paymentMethod: "wayl", paymentStatus: "paid", paymentRecordStatus: "refunded" }, "refunded"],
    ["partial refund", { paymentMethod: "wayl", paymentStatus: "partially_refunded", paymentRecordStatus: "completed" }, "partially_refunded"],
    ["chargeback after capture", { paymentMethod: "wayl", paymentStatus: "paid", paymentRecordStatus: "chargeback" }, "disputed"],
    ["paid order with pending record", { paymentMethod: "wayl", paymentStatus: "paid", paymentRecordStatus: "pending" }, "review"],
    ["capture with unconfirmed order", { paymentMethod: "wayl", paymentStatus: "pending", paymentRecordStatus: "completed" }, "review"],
    ["paid flag on waiting order", { status: "pending_payment", paymentMethod: "wayl", paymentStatus: "paid" }, "review"],
    ["cash receipt conflicting with gateway", { paymentMethod: "wayl", paymentStatus: "paid", codReceived: true }, "review"],
    ["failed record conflicting with capture", { paymentMethod: "wayl", paymentStatus: "paid", paymentRecordStatus: "failed" }, "review"],
  ])("handles %s without inferring payment from order value or fulfillment", (_name, evidence, expectedState) => {
    const before = { ...evidence };
    expect(getOrderPaymentPresentation(evidence).state).toBe(expectedState);
    expect(evidence).toEqual(before);
  });

  it("does not invent cash on delivery for missing payment information", () => {
    expect(getOrderPaymentPresentation({})).toEqual({ method: "unknown", state: "unconfirmed" });
    expect(getOrderPaymentPresentation({ status: "pending_payment" })).toEqual({ method: "online", state: "online_pending" });
    expect(getOrderPaymentPresentation({ status: "pending_payment", paymentMethod: "cod" })).toEqual({ method: "unknown", state: "review" });
  });

  it("reads an ordinary order without a payment row as cash on delivery, never a payment-managed one", () => {
    expect(recordedPaymentMethod("pending", null)).toBe("cash_on_delivery");
    expect(recordedPaymentMethod("delivered", undefined)).toBe("cash_on_delivery");
    expect(recordedPaymentMethod("pending_payment", null)).toBeNull();
    expect(recordedPaymentMethod("payment_review", null)).toBeNull();
    expect(recordedPaymentMethod("cancelled", "wayl")).toBe("wayl");
  });

  it("keeps the courier-cash bookkeeping off the customer's copy", () => {
    expect(getCustomerPaymentState("cash_unconfirmed")).toBe("cash_to_courier");
    expect(getCustomerPaymentState("cash_due")).toBe("cash_due");
    expect(getCustomerPaymentState("refunded")).toBe("refunded");
  });
});
