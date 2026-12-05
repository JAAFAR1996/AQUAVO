import { desc, max, sql } from "drizzle-orm";
import { z } from "zod";
import { aiLearnings } from "../../shared/schema.js";
import { getDb } from "../db.js";

export const learningRule = z.string().trim().min(1).max(300);
const normalizedRule = sql<string>`btrim(regexp_replace(${aiLearnings.rule}, '[[:space:]]+', ' ', 'g'))`;
export const hasLearningRule = sql<boolean>`coalesce(length(${normalizedRule}) between 1 and 300, false)`;

// Older high-severity feedback was automatically applied. Those rows cannot be
// distinguished from manual approvals until an admin reviews them again.
export const activeLearning = sql<boolean>`(
    coalesce(${aiLearnings.applied}, false) and ${hasLearningRule} and (
        ${aiLearnings.type} <> 'negative_feedback'
        or ${aiLearnings.severity} is distinct from 'high'
        or coalesce(${aiLearnings.metadata}->>'adminReviewed', 'false') = 'true'
    )
)`;

export async function getAppliedLearnings(): Promise<string> {
    const db = getDb();
    if (!db) return "";
    try {
        const rows = await db.select({ rule: normalizedRule })
            .from(aiLearnings)
            .where(activeLearning)
            .groupBy(normalizedRule)
            .orderBy(desc(sql`max(coalesce(${aiLearnings.appliedAt}, ${aiLearnings.createdAt}))`), desc(max(aiLearnings.id)))
            .limit(20);
        if (!rows.length) return "";
        return "\n\n[ملاحظات راجعتها الإدارة لتحسين أسلوب الرد. ارجع لبيانات المتجر الحالية للأسعار والتوفر والسياسات.]\n"
            + rows.map(({ rule }) => `- ${rule}`).join("\n");
    } catch {
        return "";
    }
}
