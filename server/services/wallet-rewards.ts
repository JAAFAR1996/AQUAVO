import { and, eq, sql } from "drizzle-orm";
import { getDb } from "../db.js";
import { coupons, loyaltyTransactions, referrals, settings, users } from "../../shared/schema.js";
import { parseWalletRewards, phoneKey, WALLET_REWARDS_SETTING, type WalletRewards } from "../../shared/wallet-rewards.js";

const db = () => {
  const connection = getDb();
  if (!connection) throw new Error("Database not connected.");
  return connection as any;
};
const rowsOf = (result: any): any[] => (Array.isArray(result) ? result : result?.rows ?? []);
const iqd = (amount: number) => `${amount.toLocaleString("en-US")} د.ع`;

export async function getWalletRewards(executor: any = db()): Promise<WalletRewards> {
  const [row] = await executor.select({ value: settings.value }).from(settings)
    .where(eq(settings.key, WALLET_REWARDS_SETTING)).limit(1);
  return parseWalletRewards(row?.value);
}

/** Locks the customer, moves the balance and writes the ledger row. The balance never goes below zero. */
async function moveBalance(tx: any, userId: string, change: {
  type: string; amount: number; description: string; orderId?: string; metadata?: Record<string, unknown>;
}): Promise<number> {
  const [user] = await tx.select({ balance: users.cashbackBalance }).from(users).where(eq(users.id, userId)).limit(1).for("update");
  if (!user) return 0;
  const before = user.balance ?? 0;
  const after = Math.max(0, before + change.amount);
  await tx.update(users).set({ cashbackBalance: after, updatedAt: new Date() }).where(eq(users.id, userId));
  await tx.insert(loyaltyTransactions).values({
    userId, type: change.type, pointsType: "cashback", status: "approved", amount: after - before,
    balanceAfter: after, orderId: change.orderId, description: change.description, metadata: change.metadata,
  });
  return after - before;
}

async function paidThisMonth(tx: any, userId: string, type: string): Promise<number> {
  const [row] = rowsOf(await tx.execute(sql`
    SELECT count(*)::int AS n FROM loyalty_transactions
    WHERE user_id=${userId} AND type=${type} AND created_at > now() - interval '30 days'`));
  return Number(row?.n ?? 0);
}

/**
 * Pays for a written review of a received product: any star count, once per product, a few each month.
 * Deleting and rewriting a review never pays twice, because the ledger row stays.
 */
export async function rewardReview(userId: string, review: {
  id: string; productId: string; comment: string; hasPhoto: boolean; verifiedPurchase: boolean;
}): Promise<number> {
  if (!review.verifiedPurchase) return 0;
  return db().transaction(async (tx: any) => {
    const rules = await getWalletRewards(tx);
    if (rules.review <= 0 || review.comment.trim().length < rules.reviewMinLength) return 0;
    // The lock comes first so two reviews sent together cannot both pass the checks below.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1).for("update");
    const already = rowsOf(await tx.execute(sql`
      SELECT 1 FROM loyalty_transactions
      WHERE user_id=${userId} AND type='review_reward' AND metadata->>'productId'=${review.productId} LIMIT 1`));
    if (already.length > 0 || await paidThisMonth(tx, userId, "review_reward") >= rules.reviewsPerMonth) return 0;
    const amount = rules.review + (review.hasPhoto ? rules.reviewPhoto : 0);
    return moveBalance(tx, userId, {
      type: "review_reward", amount,
      description: `مكافأة تقييم${review.hasPhoto ? " مع صورة" : ""}: ${iqd(amount)}`,
      metadata: { reviewId: review.id, productId: review.productId, hasPhoto: review.hasPhoto },
    });
  });
}

/** A deleted review gives its reward back. */
export async function reverseReviewReward(reviewId: string): Promise<void> {
  await db().transaction(async (tx: any) => {
    const [paid] = rowsOf(await tx.execute(sql`
      SELECT user_id, amount FROM loyalty_transactions
      WHERE type='review_reward' AND metadata->>'reviewId'=${reviewId}
        AND NOT EXISTS (SELECT 1 FROM loyalty_transactions r
          WHERE r.type='review_reward_reversal' AND r.metadata->>'reviewId'=${reviewId}) LIMIT 1`));
    if (!paid) return;
    await moveBalance(tx, String(paid.user_id), {
      type: "review_reward_reversal", amount: -Number(paid.amount),
      description: "انشالت مكافأة التقييم لأن التقييم انمسح", metadata: { reviewId },
    });
  });
}

/** The invited friend's real, account-bound discount for the first order. */
export async function createFriendCoupon(friendUserId: string): Promise<string | null> {
  const rules = await getWalletRewards();
  if (rules.friend <= 0) return null;
  // A second account on a phone the shop already knows is not a new friend.
  const [known] = rowsOf(await db().execute(sql`
    WITH friend AS (SELECT right(regexp_replace(coalesce(phone,''),'\\D','','g'),10) AS phone FROM users WHERE id=${friendUserId})
    SELECT 1 FROM friend WHERE phone='' 
      OR EXISTS (SELECT 1 FROM users u WHERE u.id<>${friendUserId} AND right(regexp_replace(coalesce(u.phone,''),'\\D','','g'),10)=friend.phone)
      OR EXISTS (SELECT 1 FROM orders o WHERE o.status='delivered' AND right(regexp_replace(coalesce(o.customer_phone,''),'\\D','','g'),10)=friend.phone)`));
  if (known) return null;
  const code = `FRIEND_${friendUserId.replace(/-/g, "").slice(0, 10).toUpperCase()}`;
  await db().insert(coupons).values({
    code, type: "fixed", value: String(rules.friend), minOrderAmount: String(rules.referralMinOrder),
    maxUses: 1, maxUsesPerUser: 1, isActive: true, startDate: new Date(), userId: friendUserId,
    description: `خصم ${iqd(rules.friend)} لأول طلب عن طريق دعوة صديق`,
  });
  await db().update(referrals).set({ referredDiscountAwarded: true, referredCouponCode: code, updatedAt: new Date() })
    .where(eq(referrals.referredUserId, friendUserId));
  return code;
}

/**
 * Pays the inviter when the friend RECEIVES a first qualifying order, never at sign-up.
 * Refused when the friend shares the inviter's phone or already bought from the shop before.
 */
export async function rewardReferralOnDelivery(friendUserId: string, orderId: string): Promise<number> {
  return db().transaction(async (tx: any) => {
    const [referral] = await tx.select().from(referrals).where(and(
      eq(referrals.referredUserId, friendUserId),
      sql`${referrals.status} <> 'rewarded'`,
    )).limit(1).for("update");
    if (!referral || referral.referrerUserId === friendUserId) return 0;
    const rules = await getWalletRewards(tx);
    const [facts] = rowsOf(await tx.execute(sql`
      SELECT o.customer_phone AS order_phone, f.phone AS friend_phone, i.phone AS inviter_phone, o.created_at,
        coalesce(o.total,0)::numeric - coalesce(o.shipping_cost,0)::numeric AS products
      FROM orders o JOIN users f ON f.id=${friendUserId} JOIN users i ON i.id=${referral.referrerUserId}
      WHERE o.id=${orderId} AND o.user_id=${friendUserId} AND coalesce(o.is_test,false)=false`));
    if (!facts || rules.referrer <= 0 || Number(facts.products) < rules.referralMinOrder) return 0;
    const friendPhones = [phoneKey(facts.order_phone), phoneKey(facts.friend_phone)].filter(Boolean);
    if (friendPhones.includes(phoneKey(facts.inviter_phone))) return 0;
    const [earlier] = rowsOf(await tx.execute(sql`
      SELECT count(*)::int AS n FROM orders
      WHERE id<>${orderId} AND status='delivered' AND coalesce(is_test,false)=false AND created_at < (SELECT referral_date FROM referrals WHERE id=${referral.id})
        AND right(regexp_replace(coalesce(customer_phone,''),'\\D','','g'),10) IN (${sql.join(friendPhones.map((phone) => sql`${phone}`), sql`,`)})`));
    if (Number(earlier?.n ?? 0) > 0) return 0;
    if (await paidThisMonth(tx, referral.referrerUserId, "referral_reward") >= rules.referralsPerMonth) return 0;
    const paid = await moveBalance(tx, referral.referrerUserId, {
      type: "referral_reward", amount: rules.referrer, orderId,
      description: `مكافأة دعوة: صديقك استلم أول طلب، ${iqd(rules.referrer)} انضافت لمحفظتك`,
      metadata: { referralId: referral.id },
    });
    await tx.update(referrals).set({ status: "rewarded", firstOrderId: orderId, firstOrderDate: facts.created_at ? new Date(facts.created_at) : new Date(), updatedAt: new Date() })
      .where(eq(referrals.id, referral.id));
    return paid;
  });
}

/** The friend returned that order: the inviter's reward goes back and the invitation can count again later. */
export async function reverseReferralReward(orderId: string): Promise<void> {
  await db().transaction(async (tx: any) => {
    const [referral] = await tx.select().from(referrals).where(and(
      eq(referrals.firstOrderId, orderId), eq(referrals.status, "rewarded"),
    )).limit(1).for("update");
    if (!referral) return;
    const [paid] = rowsOf(await tx.execute(sql`
      SELECT coalesce(sum(amount),0)::int AS amount FROM loyalty_transactions
      WHERE user_id=${referral.referrerUserId} AND order_id=${orderId} AND type='referral_reward'`));
    if (Number(paid?.amount ?? 0) > 0) {
      await moveBalance(tx, referral.referrerUserId, {
        type: "referral_reward_reversal", amount: -Number(paid.amount), orderId,
        description: "انشالت مكافأة الدعوة لأن طلب صديقك رجع", metadata: { referralId: referral.id },
      });
    }
    await tx.update(referrals).set({ status: "registered", updatedAt: new Date() }).where(eq(referrals.id, referral.id));
  });
}

/** Dinars this customer's invitations brought, after any returns. */
export async function referralWalletTotal(userId: string): Promise<number> {
  const [row] = rowsOf(await db().execute(sql`
    SELECT coalesce(sum(amount),0)::int AS amount FROM loyalty_transactions
    WHERE user_id=${userId} AND type IN ('referral_reward','referral_reward_reversal')`));
  return Number(row?.amount ?? 0);
}

export interface EarnOptions {
  rewards: WalletRewards;
  reviewsLeft: number;
  /** Received products this customer can still review for money. */
  products: Array<{ id: string; slug: string; name: string; image: string | null }>;
}

export async function getEarnOptions(userId: string): Promise<EarnOptions> {
  const rewards = await getWalletRewards();
  const reviewsLeft = Math.max(0, rewards.reviewsPerMonth - await paidThisMonth(db(), userId, "review_reward"));
  const products = rowsOf(await db().execute(sql`
    SELECT p.id, p.slug, p.name, coalesce(p.thumbnail, p.images->>0) AS image, max(o.created_at) AS bought
    FROM orders o
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(o.items)='array' THEN o.items ELSE '[]'::jsonb END) line
    JOIN products p ON p.id = line->>'productId' AND p.deleted_at IS NULL
    WHERE o.user_id=${userId} AND o.status='delivered' AND coalesce(o.is_test,false)=false
      AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.user_id=${userId} AND r.product_id=p.id)
      AND NOT EXISTS (SELECT 1 FROM loyalty_transactions t WHERE t.user_id=${userId} AND t.type='review_reward' AND t.metadata->>'productId'=p.id)
    GROUP BY p.id, p.slug, p.name, p.thumbnail, p.images ORDER BY bought DESC LIMIT 6`));
  return { rewards, reviewsLeft, products: products.map(({ id, slug, name, image }) => ({ id, slug, name, image: image || null })) };
}
