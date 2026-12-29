import { isCancelledStatus, isRealizedStatus, toMoney, toMoneyOrNull } from "./order-financials.js";

/**
 * The profit shown beside each order in the admin orders list.
 *
 *   recorded  delivered, taken from the accounting ledger (v_order_accounting)
 *   estimated delivered, but the ledger has no entry (orders before the cutover)
 *   expected  not delivered yet: what it will earn if the customer accepts it
 *   none      cancelled / refused / returned: there is no sale, so no profit
 *   unknown   at least one product has no purchase cost, so no honest number
 */
export type OrderListProfitKind = "recorded" | "estimated" | "expected" | "none" | "unknown";

export interface OrderListProfit {
  kind: OrderListProfitKind;
  amount: number | null;
  /** False while no carton/sticker cost has been recorded for this order. */
  packagingIncluded: boolean;
}

export interface OrderListProfitInput {
  status: string | null | undefined;
  total: unknown;
  shippingCost: unknown;
  carrierFee: unknown;
  cogs: number;
  costMissing: boolean;
  fulfillmentCost: number | null | undefined;
  boxCost: unknown;
  recordedProfit: unknown;
}

export function orderListProfit(input: OrderListProfitInput): OrderListProfit {
  if (isCancelledStatus(input.status)) return { kind: "none", amount: null, packagingIncluded: false };

  const delivered = isRealizedStatus(input.status);
  const recorded = toMoneyOrNull(input.recordedProfit);
  if (delivered && recorded != null) return { kind: "recorded", amount: recorded, packagingIncluded: true };
  if (input.costMissing) return { kind: "unknown", amount: null, packagingIncluded: false };

  const boxCost = toMoney(input.boxCost);
  const packaging = input.fulfillmentCost ?? (boxCost > 0 ? boxCost : null);
  const shipping = toMoney(input.shippingCost);
  // Free or discounted delivery: the carrier is still paid, so the shop covers the gap.
  const deliveryPaidByShop = Math.max(0, toMoney(input.carrierFee) - shipping);
  return {
    kind: delivered ? "estimated" : "expected",
    // `total`, not the rounded amount: the ledger keeps the rounding difference apart.
    amount: toMoney(input.total) - shipping - input.cogs - deliveryPaidByShop - (packaging ?? 0),
    packagingIncluded: packaging != null,
  };
}
