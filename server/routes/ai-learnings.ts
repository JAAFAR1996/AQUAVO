import { Router, Request, Response } from "express";
import { z } from "zod";
import { getDb } from "../db.js";
import * as schema from "../../shared/schema.js";
import { eq, desc, count, and, sql, not, getTableColumns, type SQL } from "drizzle-orm";
import { requireAdmin } from "../middleware/auth.js";
import { activeLearning, hasLearningRule, learningRule } from "../services/ai-learning-rules.js";

const router = Router();
const learningFields = { ...getTableColumns(schema.aiLearnings), applied: activeLearning.as("applied") };
const learningUpdate = z.object({
    applied: z.boolean().optional(),
    rule: learningRule.optional(),
    correctedBehavior: z.string().trim().max(1000).optional(),
}).strict().refine(value => Object.keys(value).length > 0);

// GET /api/admin/ai-learnings - List all learnings (paginated)
router.get("/", requireAdmin, async (req: Request, res: Response) => {
    try {
        const db = getDb();
        if (!db) return res.status(500).json({ success: false, error: "Database not available" });

        const page = parseInt(req.query.page as string) || 1;
        const limit = Math.min(parseInt(req.query.limit as string) || 20, 50);
        const offset = (page - 1) * limit;
        const typeFilter = req.query.type as string;
        const appliedFilter = req.query.applied as string;

        const conditions: SQL[] = [];
        if (typeFilter) conditions.push(eq(schema.aiLearnings.type, typeFilter));
        if (appliedFilter === "true") conditions.push(activeLearning);
        if (appliedFilter === "false") conditions.push(not(activeLearning));

        const where = conditions.length > 0 ? and(...conditions) : undefined;

        const [learnings, [totalResult]] = await Promise.all([
            db.select(learningFields)
                .from(schema.aiLearnings)
                .where(where)
                .orderBy(desc(schema.aiLearnings.createdAt))
                .limit(limit)
                .offset(offset),
            db.select({ count: count() })
                .from(schema.aiLearnings)
                .where(where),
        ]);

        res.json({
            success: true,
            data: learnings,
            pagination: {
                page,
                limit,
                total: totalResult?.count ?? 0,
                pages: Math.ceil((totalResult?.count ?? 0) / limit),
            },
        });
    } catch (error) {
        console.error("Error fetching AI learnings:", error);
        res.status(500).json({ success: false, error: "Failed to fetch learnings" });
    }
});

// GET /api/admin/ai-learnings/stats - Stats summary
router.get("/stats", requireAdmin, async (_req: Request, res: Response) => {
    try {
        const db = getDb();
        if (!db) return res.status(500).json({ success: false, error: "Database not available" });

        const [stats] = await db.select({
            total: count(),
            applied: sql<number>`count(*) filter (where ${activeLearning})`.mapWith(Number),
            negativeFeedback: sql<number>`count(*) filter (where ${eq(schema.aiLearnings.type, "negative_feedback")})`.mapWith(Number),
        }).from(schema.aiLearnings);
        res.json({ success: true, data: { ...stats, pending: stats.total - stats.applied } });
    } catch (error) {
        console.error("Error fetching AI learnings stats:", error);
        res.status(500).json({ success: false, error: "Failed to fetch stats" });
    }
});

// PATCH /api/admin/ai-learnings/:id - Toggle applied, edit rule
router.patch("/:id", requireAdmin, async (req: Request, res: Response) => {
    try {
        const db = getDb();
        if (!db) return res.status(500).json({ success: false, error: "Database not available" });

        const id = Number(req.params.id);
        if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ success: false, error: "Invalid ID" });
        const parsed = learningUpdate.safeParse(req.body);
        if (!parsed.success) return res.status(400).json({ success: false, error: "Invalid learning update" });
        const { applied, rule, correctedBehavior } = parsed.data;

        const [updated] = await db.update(schema.aiLearnings)
            .set({
                // Saving a draft alone must never activate an unreviewed legacy row.
                applied: applied ?? activeLearning,
                appliedAt: applied === undefined ? undefined : applied ? new Date() : null,
                metadata: applied === true
                    ? sql`coalesce(${schema.aiLearnings.metadata}, '{}'::jsonb) || '{"adminReviewed":true}'::jsonb`
                    : undefined,
                rule,
                correctedBehavior,
            })
            .where(and(eq(schema.aiLearnings.id, id), applied && !rule ? hasLearningRule : undefined))
            .returning(learningFields);

        if (!updated) {
            const [exists] = await db.select({ id: schema.aiLearnings.id }).from(schema.aiLearnings)
                .where(eq(schema.aiLearnings.id, id));
            return res.status(exists ? 400 : 404).json({ success: false,
                error: exists ? "اكتب قاعدة قصيرة قبل تفعيلها." : "الدرس مو موجود." });
        }
        res.json({ success: true, data: updated });
    } catch (error) {
        console.error("Error updating AI learning:", error);
        res.status(500).json({ success: false, error: "Failed to update learning" });
    }
});

// DELETE /api/admin/ai-learnings/:id - Delete a learning
router.delete("/:id", requireAdmin, async (req: Request, res: Response) => {
    try {
        const db = getDb();
        if (!db) return res.status(500).json({ success: false, error: "Database not available" });

        const id = parseInt(req.params.id);
        if (isNaN(id)) return res.status(400).json({ success: false, error: "Invalid ID" });

        await db.delete(schema.aiLearnings).where(eq(schema.aiLearnings.id, id));

        res.json({ success: true });
    } catch (error) {
        console.error("Error deleting AI learning:", error);
        res.status(500).json({ success: false, error: "Failed to delete learning" });
    }
});

export default router;
