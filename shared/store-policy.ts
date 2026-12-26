/** Runtime merchant values originate in public.settings, not a frontend build. */
export const DEFAULT_CUSTOMER_SHIPPING_FEE_IQD = 5000;

/** Used only when the database setting is unavailable or invalid. */
export function customerShippingFee(value: unknown): number {
  if (value === null || value === undefined || value === "") return DEFAULT_CUSTOMER_SHIPPING_FEE_IQD;
  const fee = Number(value);
  return Number.isFinite(fee) && fee > 0 ? fee : DEFAULT_CUSTOMER_SHIPPING_FEE_IQD;
}

/** Owner policy: delivery is free when the goods in the order cost more than this. */
export const FREE_DELIVERY_OVER_IQD = 100_000;

/** The one rule for what a customer pays for delivery. Goods only, before coupons and without delivery itself. */
export function deliveryFeeForOrder(goodsSubtotal: number, configuredFee: number): number {
  return Number.isFinite(goodsSubtotal) && goodsSubtotal > FREE_DELIVERY_OVER_IQD ? 0 : configuredFee;
}
