/**
 * Customer Profiler - تحليل وبناء ملفات العملاء بالذكاء الاصطناعي
 * Analyzes customer behavior and builds AI-powered profiles
 */

import { getDb } from "../db.js";
import * as schema from "../../shared/schema.js";
import { eq, desc, sql, and, gte } from "drizzle-orm";
import { groqClient } from "./groq-client.js";
import { GROQ_FAST_MODEL } from "./groq-models.js";
import { aiMonitor } from "./ai-monitor.js";

// ============================================================
// CUSTOMER PROFILER CLASS
// ============================================================

function normalizeCustomerPhone(value: unknown): string | null {
    let digits = String(value ?? "").normalize("NFKC").replace(/\D/g, "");
    if (!digits) return null;
    if (digits.startsWith("00964")) digits = digits.slice(2);
    if (digits.startsWith("9640")) digits = `964${digits.slice(4)}`;
    if (digits.startsWith("0") && digits.length === 11) digits = `964${digits.slice(1)}`;
    if (digits.startsWith("7") && digits.length === 10) digits = `964${digits}`;
    return /^9647\d{9}$/.test(digits) ? digits : null;
}

export class CustomerProfiler {
    private db = getDb();
    private schemaError = false; // Circuit breaker: stop querying if tables/columns are missing

    /**
     * Check if error is a schema/table mismatch (missing column or relation)
     */
    private isSchemaError(error: any): boolean {
        const msg = String(error?.message || error || '');
        return msg.includes('does not exist') || msg.includes('undefined_column') || msg.includes('42703') || msg.includes('42P01');
    }

    /**
     * تحليل سلوك عميل وتحديث ملفه
     */
    async analyzeAndUpdateProfile(userId: string): Promise<void> {
        if (this.schemaError) return;
        try {
            const db = this.db;
            if (!db) return;

            // 1. جمع البيانات
            const behaviorData = await this.collectBehaviorData(userId);

            // 2. تحليل بـ AI
            const analysis = await this.analyzeWithAI(behaviorData);

            // 3. حفظ الملف
            await this.saveProfile(userId, analysis);

            console.log(`✓ Updated profile for user: ${userId}`);
        } catch (error) {
            if (this.isSchemaError(error)) {
                this.schemaError = true;
                console.warn('[CustomerProfiler] ⚠️ Schema mismatch detected. Disabling profiler until DB migration is run.');
            } else {
                console.error("Profile analysis error:", error);
            }
        }
    }

    /**
     * جمع بيانات السلوك
     */
    private async collectBehaviorData(userId: string) {
        const db = this.db;
        if (!db || this.schemaError) return null;

        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

        // المنتجات التي شاهدها
        const viewedProducts = await db
            .select({
                productId: schema.productInteractions.productId,
                productName: schema.products.name,
                category: schema.products.category,
                brand: schema.products.brand,
                price: schema.products.price,
                duration: schema.productInteractions.duration,
            })
            .from(schema.productInteractions)
            .innerJoin(schema.products, eq(schema.productInteractions.productId, schema.products.id))
            .where(
                and(
                    eq(schema.productInteractions.userId, userId),
                    eq(schema.productInteractions.interactionType, "view"),
                    gte(schema.productInteractions.createdAt, thirtyDaysAgo)
                )
            )
            .orderBy(desc(schema.productInteractions.createdAt))
            .limit(50);

        // عمليات البحث
        const searches = await db
            .select({ query: schema.searchQueries.query })
            .from(schema.searchQueries)
            .where(
                and(
                    eq(schema.searchQueries.userId, userId),
                    gte(schema.searchQueries.createdAt, thirtyDaysAgo)
                )
            )
            .limit(20);

        // المشتريات
        const orders = await db
            .select({
                total: schema.orders.total,
                items: schema.orders.items,
                createdAt: schema.orders.createdAt,
            })
            .from(schema.orders)
            .where(eq(schema.orders.userId, userId))
            .orderBy(desc(schema.orders.createdAt))
            .limit(10);

        // المفضلة
        const favorites = await db
            .select({
                productName: schema.products.name,
                category: schema.products.category,
                brand: schema.products.brand,
            })
            .from(schema.favorites)
            .innerJoin(schema.products, eq(schema.favorites.productId, schema.products.id))
            .where(eq(schema.favorites.userId, userId))
            .limit(20);

        // المحادثات مع البوت
        const chats = await db
            .select({ content: schema.chatMessages.content, role: schema.chatMessages.role })
            .from(schema.chatMessages)
            .where(
                and(
                    eq(schema.chatMessages.userId, userId),
                    gte(schema.chatMessages.createdAt, thirtyDaysAgo)
                )
            )
            .limit(30);

        return {
            viewedProducts,
            searches: searches.map(s => s.query),
            orders,
            favorites,
            chats,
        };
    }

    /**
     * تحليل البيانات بالذكاء الاصطناعي
     */
    private async analyzeWithAI(data: any) {
        if (!data) return null;

        const prompt = `حلل سلوك هذا العميل واستخرج:
1. الفئات المفضلة (قائمة)
2. العلامات التجارية المفضلة (قائمة)
3. نطاق السعر المتوقع (min, max بالـ IQD)
4. الاهتمامات (قائمة كلمات مفتاحية)
5. مستوى التفاعل (low/medium/high)
6. ملخص قصير (جملة واحدة)
7. ملاحظات للمبيعات

البيانات:
- شاهد ${data.viewedProducts?.length || 0} منتج
- الفئات: ${[...new Set(data.viewedProducts?.map((p: any) => p.category) || [])].join(', ')}
- البراندات: ${[...new Set(data.viewedProducts?.map((p: any) => p.brand) || [])].join(', ')}
- بحث عن: ${data.searches?.slice(0, 10).join(', ')}
- عدد الطلبات: ${data.orders?.length || 0}
- المفضلة: ${data.favorites?.length || 0} منتج

أرجع JSON فقط بهذا الشكل:
{
  "preferredCategories": [],
  "preferredBrands": [],
  "priceRange": {"min": 0, "max": 0},
  "interests": [],
  "engagementLevel": "medium",
  "aiSummary": "",
  "aiNotes": ""
}`;

        try {
            const text = await groqClient.chatText(
                [{ role: "user", content: prompt }],
                { temperature: 0.3, maxTokens: 500, model: GROQ_FAST_MODEL }
            );
            aiMonitor.log({ event: "customer_analysis", level: "info", success: true, model: GROQ_FAST_MODEL });

            // استخراج JSON من الرد
            const jsonMatch = text.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                return JSON.parse(jsonMatch[0]);
            }
        } catch (error) {
            aiMonitor.log({ event: "customer_analysis", level: "warning", success: false, model: GROQ_FAST_MODEL });
            console.error("AI analysis error:", error);
        }

        // قيم افتراضية
        return {
            preferredCategories: [],
            preferredBrands: [],
            priceRange: { min: 0, max: 100000 },
            interests: [],
            engagementLevel: "low",
            aiSummary: "عميل جديد",
            aiNotes: "",
        };
    }

    /**
     * حفظ ملف العميل
     */
    private async saveProfile(userId: string, analysis: any) {
        const db = this.db;
        if (!db || !analysis) return;

        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 90); // 90 يوم

        const profileData = {
            userId,
            preferredCategories: analysis.preferredCategories,
            preferredBrands: analysis.preferredBrands,
            priceRange: analysis.priceRange,
            interests: analysis.interests,
            engagementLevel: analysis.engagementLevel,
            aiSummary: analysis.aiSummary,
            aiNotes: analysis.aiNotes,
            lastAnalyzedAt: new Date(),
            expiresAt,
            updatedAt: new Date(),
        };

        // Production customer_profiles is phone-centric so guest and
        // authenticated orders can converge on one CRM identity. user_id is an
        // optional verified-account link. Prefer an existing user link, then
        // merge by canonical Iraqi phone, and only then create a new row.
        const [existingByUser] = await db
            .select()
            .from(schema.customerProfiles)
            .where(eq(schema.customerProfiles.userId, userId))
            .limit(1);

        if (existingByUser) {
            await db
                .update(schema.customerProfiles)
                .set(profileData)
                .where(eq(schema.customerProfiles.id, existingByUser.id));
            return;
        }

        const [user] = await db
            .select({
                phone: schema.users.phone,
                fullName: schema.users.fullName,
            })
            .from(schema.users)
            .where(eq(schema.users.id, userId))
            .limit(1);

        const phone = normalizeCustomerPhone(user?.phone);
        if (!phone) {
            console.warn(`[CustomerProfiler] No canonical phone for user ${userId}; profile creation skipped`);
            return;
        }

        const [existingByPhone] = await db
            .select()
            .from(schema.customerProfiles)
            .where(eq(schema.customerProfiles.phone, phone))
            .limit(1);

        if (existingByPhone) {
            await db
                .update(schema.customerProfiles)
                .set({
                    ...profileData,
                    userId,
                    name: user?.fullName || existingByPhone.name,
                })
                .where(eq(schema.customerProfiles.id, existingByPhone.id));
            return;
        }

        await db.insert(schema.customerProfiles).values({
            ...profileData,
            phone,
            name: user?.fullName || null,
            userId,
            createdAt: new Date(),
        });
    }

    /**
     * جلب ملف عميل مع كل التفاصيل (للمدير)
     */
    async getFullProfile(userId: string) {
        const db = this.db;
        if (!db) return null;

        // الملف الأساسي
        const [profile] = await db
            .select()
            .from(schema.customerProfiles)
            .where(eq(schema.customerProfiles.userId, userId));

        // معلومات المستخدم
        const [user] = await db
            .select({
                id: schema.users.id,
                email: schema.users.email,
                fullName: schema.users.fullName,
                phone: schema.users.phone,
                createdAt: schema.users.createdAt,
                loyaltyPoints: schema.users.loyaltyPoints,
                loyaltyTier: schema.users.loyaltyTier,
            })
            .from(schema.users)
            .where(eq(schema.users.id, userId));

        // آخر 10 منتجات شاهدها
        const recentViews = await db
            .select({
                productName: schema.products.name,
                category: schema.products.category,
                brand: schema.products.brand,
                viewedAt: schema.productInteractions.createdAt,
            })
            .from(schema.productInteractions)
            .innerJoin(schema.products, eq(schema.productInteractions.productId, schema.products.id))
            .where(
                and(
                    eq(schema.productInteractions.userId, userId),
                    eq(schema.productInteractions.interactionType, "view")
                )
            )
            .orderBy(desc(schema.productInteractions.createdAt))
            .limit(10);

        // آخر 10 عمليات بحث
        const recentSearches = await db
            .select({
                query: schema.searchQueries.query,
                searchedAt: schema.searchQueries.createdAt,
            })
            .from(schema.searchQueries)
            .where(eq(schema.searchQueries.userId, userId))
            .orderBy(desc(schema.searchQueries.createdAt))
            .limit(10);

        // ملخص الطلبات
        const orderStats = await db
            .select({
                totalOrders: sql<number>`count(*)`,
                totalSpent: sql<number>`sum(${schema.orders.total}::numeric)`,
            })
            .from(schema.orders)
            .where(eq(schema.orders.userId, userId));

        // آخر المحادثات
        const recentChats = await db
            .select({
                role: schema.chatMessages.role,
                content: schema.chatMessages.content,
                createdAt: schema.chatMessages.createdAt,
            })
            .from(schema.chatMessages)
            .where(eq(schema.chatMessages.userId, userId))
            .orderBy(desc(schema.chatMessages.createdAt))
            .limit(20);

        return {
            user,
            profile,
            recentViews,
            recentSearches,
            orderStats: orderStats[0],
            recentChats,
        };
    }

    /**
     * تحديث تفاعل العميل بعد كل حدث
     */
    async trackInteraction(userId: string, type: string, data?: any) {
        if (this.schemaError) return;
        const db = this.db;
        if (!db) return;

        try {
            // تحديث آخر تفاعل
            await db
                .update(schema.customerProfiles)
                .set({
                    lastInteractionAt: new Date(),
                    updatedAt: new Date(),
                })
                .where(eq(schema.customerProfiles.userId, userId));
        } catch (error) {
            if (this.isSchemaError(error)) {
                this.schemaError = true;
                console.warn('[CustomerProfiler] ⚠️ Schema mismatch in trackInteraction. Disabled until DB migration.');
            } else {
                console.error('[CustomerProfiler] Error tracking interaction:', error);
            }
        }
    }
}

// مثيل واحد مشترك
export const customerProfiler = new CustomerProfiler();
