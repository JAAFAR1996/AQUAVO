/** Runtime merchant values originate in public.settings, not a frontend build. */
export const DEFAULT_CUSTOMER_SHIPPING_FEE_IQD = 5000;

/** Used only when the database setting is unavailable or invalid. */
export function customerShippingFee(value: unknown): number {
  if (value === null || value === undefined || value === "") return DEFAULT_CUSTOMER_SHIPPING_FEE_IQD;
  const fee = Number(value);
  return Number.isFinite(fee) && fee > 0 ? fee : DEFAULT_CUSTOMER_SHIPPING_FEE_IQD;
}

/** Owner policy: delivery is free when the goods, after any coupon discount, cost more than this. */
export const FREE_DELIVERY_OVER_IQD = 100_000;

/**
 * The one rule for what a customer pays for delivery. Pass the goods total after the coupon discount and
 * without delivery itself. Wallet credit is a way of paying, not a discount, so it is not subtracted.
 */
export function deliveryFeeForOrder(goodsAfterDiscount: number, configuredFee: number): number {
  return Number.isFinite(goodsAfterDiscount) && goodsAfterDiscount > FREE_DELIVERY_OVER_IQD ? 0 : configuredFee;
}
