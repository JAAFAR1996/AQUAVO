import { describe, expect, it, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_WALLET_REWARDS, parseWalletRewards, phoneKey, walletAllowance } from "../../shared/wallet-rewards.js";
import { LoyaltyStorage, walletCancellation, walletRewardFor } from "../storage/loyalty-storage.js";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

function fakeTx(user: Record<string, unknown>) {
  const updates: Record<string, unknown>[] = [];
  const inserted: Record<string, unknown>[] = [];
  let executes = 0;
  return {
    updates, inserted,
    execute: vi.fn(async () => (executes++ === 0 ? [] : [user])),
    update: () => ({ set: (values: Record<string, unknown>) => { updates.push(values); return { where: async () => undefined }; } }),
    insert: () => ({ values: (values: Record<string, unknown>) => { inserted.push(values); return { returning: async () => [{ id: "t" }] }; } }),
  };
}

describe("pay from the wallet", () => {
  let storage: LoyaltyStorage;
  beforeEach(() => { storage = new LoyaltyStorage(); });
  const order = { userId: "u", orderId: "o", orderTotal: 24_850, useCashback: true, walletLimit: 19_850 };

  it("takes the balance off the price and leaves the rest to the customer", async () => {
    const tx = fakeTx({ cashbackBalance: 2_000 });
    const result = await storage.processOrderPointsInTransaction(tx, { ...order, cashbackToUse: 2_000 });
    expect(result.actualCashbackUsed).toBe(2_000);
    expect(result.roundedTotal).toBe(23_000);
    expect(result.roundingPoints).toBe(150);
    expect(result.newCashbackBalance).toBe(0);
    expect(tx.inserted.find((row) => row.type === "redeem")?.amount).toBe(-2_000);
  });

  it("never lets the wallet pay for delivery", async () => {
    const tx = fakeTx({ cashbackBalance: 50_000 });
    const result = await storage.processOrderPointsInTransaction(tx, { ...order, cashbackToUse: 19_850 });
    expect(result.roundedTotal).toBe(5_000);
    await expect(storage.processOrderPointsInTransaction(fakeTx({ cashbackBalance: 50_000 }), { ...order, cashbackToUse: 24_850 }))
      .rejects.toMatchObject({ status: 409, code: "WALLET_CHANGED" });
  });

  it("stops the order instead of charging more when the balance shrank", async () => {
    const tx = fakeTx({ cashbackBalance: 500 });
    await expect(storage.processOrderPointsInTransaction(tx, { ...order, cashbackToUse: 2_000 }))
      .rejects.toMatchObject({ status: 409, code: "WALLET_CHANGED" });
    expect(tx.updates).toHaveLength(0);
    expect(tx.inserted).toHaveLength(0);
  });
});

describe("reward amounts", () => {
  it("keeps the defaults when the stored override is missing or broken", () => {
    for (const stored of [null, undefined, "", "{", "5", "null", '{"review":"900"}', '{"review":-1}']) {
      expect(parseWalletRewards(stored)).toEqual(DEFAULT_WALLET_REWARDS);
    }
  });
  it("takes the owner's numbers, zero included, and stops a typo from giving the shop away", () => {
    expect(parseWalletRewards('{"review":0,"referrer":5000}')).toMatchObject({ review: 0, referrer: 5_000, friend: 2_000 });
    expect(parseWalletRewards('{"orderPercent":300}').orderPercent).toBe(10);
  });
  it("spends the wallet only on orders big enough to stay profitable, and never more than the cap", () => {
    expect(walletAllowance(DEFAULT_WALLET_REWARDS, 29_999)).toBe(0);
    expect(walletAllowance(DEFAULT_WALLET_REWARDS, 30_000)).toBe(5_000);
    expect(walletAllowance(DEFAULT_WALLET_REWARDS, 500_000)).toBe(5_000);
    expect(walletAllowance({ walletMinOrder: 0, walletMaxPerOrder: 5_000 }, 2_000)).toBe(2_000);
    expect(walletAllowance(DEFAULT_WALLET_REWARDS, NaN)).toBe(0);
  });
  it("applies that rule when the order is created, not only on the page", () => {
    expect(read("server/storage/order-storage.ts")).toMatch(/walletAllowance\(await getWalletRewards\(tx\), finalTotal - deliveryFee\)/);
  });
  it("pays nothing for just receiving an order", () => {
    expect(DEFAULT_WALLET_REWARDS.orderPercent).toBe(0);
    expect(walletRewardFor({ total: "24850", shippingCost: "5000", cashbackUsed: 0 }, DEFAULT_WALLET_REWARDS.orderPercent)).toBe(0);
  });
  it("sees one phone behind different spellings", () => {
    expect(phoneKey("+964 770 123 4567")).toBe(phoneKey("٠٧٧٠١٢٣٤٥٦٧"));
    expect(phoneKey(null)).toBe("");
  });
});

describe("wallet reward", () => {
  const delivered = { total: "24850", shippingCost: "5000", cashbackUsed: 2_000 };
  it("is off without a percent and counts only what was paid for products", () => {
    expect(walletRewardFor(delivered, 0)).toBe(0);
    expect(walletRewardFor(delivered, 5)).toBe(892);
    expect(walletRewardFor({ total: "5000", shippingCost: "5000", cashbackUsed: 0 }, 5)).toBe(0);
    expect(walletRewardFor(undefined, 5)).toBe(0);
  });
});

describe("cancelled or returned order", () => {
  it("returns the wallet payment once and removes the reward once", () => {
    const redeem = { type: "redeem", amount: -2_000 };
    const reward = { type: "wallet_reward", amount: 892 };
    expect(walletCancellation([redeem, reward])).toEqual({ refund: 2_000, reward: 892 });
    expect(walletCancellation([redeem, reward, { type: "redeem_refund", amount: 2_000 },
      { type: "wallet_reward_reversal", amount: -300, metadata: { reversed: 892 } }])).toEqual({ refund: 0, reward: 0 });
    expect(walletCancellation([{ type: "rounding_earn", amount: 150 }])).toEqual({ refund: 0, reward: 0 });
  });
});

describe("wallet wiring", () => {
  it("shows the wallet once on the receipt", () => {
    expect(read("server/services/customer-order-updates.ts")).not.toMatch(/points_discount \?\? 0\) \+ Number\(row\.cashback_used/);
  });
  it("offers the wallet beside the payment methods in every language", () => {
    expect(read("client/src/components/cart/checkout/confirmation-view.tsx")).toContain("<WalletPayment");
    for (const locale of ["ar", "en", "ckb"]) {
      const wallet = JSON.parse(read(`client/src/locales/${locale}/checkout.json`)).wallet;
      for (const key of ["title", "balance", "empty", "fromWallet", "youPay", "guest", "login"]) expect(wallet[key]).toBeTruthy();
    }
  });
});
