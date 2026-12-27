/**
 * Wallet reward amounts in dinars. One source for the server that pays them and the pages that promise them.
 * The owner can override any number with a JSON object in settings, key `wallet_rewards`.
 */
export const WALLET_REWARDS_SETTING = "wallet_rewards";

export const DEFAULT_WALLET_REWARDS = {
  /** Percent of the products' paid price, after delivery. Off by the owner's choice: receiving an order alone pays nothing. */
  orderPercent: 0,
  /** A written review of a product the customer received. */
  review: 500,
  /** Added when the review has a photo. */
  reviewPhoto: 500,
  reviewMinLength: 20,
  /** Paid reviews per customer in any 30 days. */
  reviewsPerMonth: 3,
  /** The inviter's reward once the friend receives a first order. */
  referrer: 3_000,
  /** The friend's discount on the first order. */
  friend: 2_000,
  /** Smallest products total that counts, for both sides of an invitation. */
  referralMinOrder: 30_000,
  referralsPerMonth: 10,
  /** The wallet can be spent once the products, after any coupon, reach this. */
  walletMinOrder: 30_000,
  /** The most the wallet pays in one order, however much it holds. */
  walletMaxPerOrder: 5_000,
} as const;

export type WalletRewards = { -readonly [Key in keyof typeof DEFAULT_WALLET_REWARDS]: number };

/** A typo in settings must not give the shop away. */
const LIMITS: WalletRewards = {
  orderPercent: 10, review: 5_000, reviewPhoto: 5_000, reviewMinLength: 500, reviewsPerMonth: 30,
  referrer: 20_000, friend: 20_000, referralMinOrder: 1_000_000, referralsPerMonth: 100,
  walletMinOrder: 1_000_000, walletMaxPerOrder: 100_000,
};

/** Defaults, with every valid number from the stored override. Zero turns a reward off. */
export function parseWalletRewards(stored: string | null | undefined): WalletRewards {
  const rewards: WalletRewards = { ...DEFAULT_WALLET_REWARDS };
  let override: Record<string, unknown> = {};
  try {
    const parsed = stored ? JSON.parse(stored) as unknown : {};
    if (parsed && typeof parsed === "object") override = parsed as Record<string, unknown>;
  } catch { /* keep the defaults */ }
  for (const key of Object.keys(rewards) as (keyof WalletRewards)[]) {
    const value = override[key];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) rewards[key] = Math.min(value, LIMITS[key]);
  }
  return rewards;
}

/** What the wallet may pay towards these products. The checkout page and the server both ask here. */
export function walletAllowance(rules: Pick<WalletRewards, "walletMinOrder" | "walletMaxPerOrder">, productsTotal: number): number {
  const products = Math.max(0, Math.floor(productsTotal) || 0);
  return products < rules.walletMinOrder ? 0 : Math.min(products, rules.walletMaxPerOrder);
}

/** Iraqi mobile numbers compare by their last ten digits, however they were typed. */
export function phoneKey(phone: unknown): string {
  return String(phone ?? "").replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))).replace(/\D/g, "").slice(-10);
}
