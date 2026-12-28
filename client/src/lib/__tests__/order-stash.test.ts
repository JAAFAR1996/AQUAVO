import { beforeEach, describe, expect, it } from "vitest";
import { getOrderPaymentPresentation } from "@shared/order-payment-presentation";
import { readStashedOrder, stashOrder } from "../order-stash";

beforeEach(() => sessionStorage.clear());

describe("order kept for the confirmation page", () => {
  it("shows a guest's new order as cash on delivery, including one saved before the method was", () => {
    stashOrder({ id: "old", total: 29000, status: "pending" });
    stashOrder({ id: "new", total: 29000, status: "pending", paymentMethod: "cash_on_delivery" });
    for (const id of ["old", "new"]) {
      expect(getOrderPaymentPresentation(readStashedOrder(id)!)).toEqual({ method: "cod", state: "cash_due" });
    }
    expect(readStashedOrder("absent")).toBeUndefined();
  });
});
