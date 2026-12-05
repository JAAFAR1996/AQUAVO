import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { aiLearnings } from "../../shared/schema.js";
import aiRouter from "../routes/ai.js";
import learningRouter from "../routes/ai-learnings.js";
import { getAppliedLearnings } from "../services/ai-learning-rules.js";

const fixture = vi.hoisted(() => ({ db: null as PgliteDatabase | null, analyze: vi.fn() }));
vi.mock("../db.js", () => ({ getDb: () => fixture.db }));
vi.mock("../storage/index.js", () => ({ storage: { getUser: async (id: string) => ({ id, role: "admin" }) } }));
vi.mock("../services/gemini-ai.js", () => ({
    sendMessage: vi.fn(), sendMessageStream: vi.fn(), recommendProductsForJourney: vi.fn(),
}));
vi.mock("../services/groq-client.js", () => ({
    groqClient: { hasKeys: () => true, chatText: fixture.analyze },
}));

const pg = new PGlite();
const app = express();
app.use(express.json());
app.use((req, _res, next) => {
    if (req.header("X-Test-Admin")) Object.assign(req, { session: { userId: "test-admin" } });
    next();
});
app.use("/ai", aiRouter);
app.use("/admin", learningRouter);
const pair = { userMessage: "نص سؤال خاص", aiResponse: "نص جواب قديم" };
const patch = (id: number, body: object) => request(app).patch(`/admin/${id}`).set("X-Test-Admin", "1").send(body);
const list = (status: string) => request(app).get(`/admin?applied=${status}`).set("X-Test-Admin", "1");

beforeAll(async () => {
    fixture.db = drizzle(pg);
    const migration = readFileSync("migrations/0004_slim_red_shift.sql", "utf8").split("--> statement-breakpoint");
    for (const name of ["ai_learnings", "ai_monitoring_logs"]) {
        await pg.exec(migration.find(part => part.includes(`CREATE TABLE "${name}"`))!);
    }
});
beforeEach(async () => {
    await pg.exec("TRUNCATE ai_learnings, ai_monitoring_logs RESTART IDENTITY");
    fixture.analyze.mockReset();
});
afterAll(() => pg.close());

describe("مراجعة دروس شريمب", () => {
    it("keeps new high-severity feedback pending and shares only the approved rule", async () => {
        const rule = "جاوب بخطوات واضحة.";
        fixture.analyze.mockResolvedValue(JSON.stringify({ correctedBehavior: "وصف الخطأ", rule, severity: "high" }));
        await request(app).post("/ai/feedback").send({ type: "down", messageIndex: 2, ...pair }).expect(200);
        expect(await getAppliedLearnings()).toBe("");
        const pending = (await list("false").expect(200)).body.data;
        expect(pending).toHaveLength(1);
        expect(pending[0]).toMatchObject({ ...pair, applied: false, severity: "high", rule });
        const id = pending[0].id;
        await request(app).patch(`/admin/${id}`).send({ applied: true }).expect(401);
        const reviewed = (await patch(id, { applied: true }).expect(200)).body.data;
        expect(reviewed).toMatchObject({ applied: true, metadata: { messageIndex: 2, adminReviewed: true } });
        const prompt = await getAppliedLearnings();
        expect(prompt).toContain(rule);
        for (const privateText of [...Object.values(pair), "وصف الخطأ"]) expect(prompt).not.toContain(privateText);
        await patch(id, { applied: false }).expect(200);
        expect(await getAppliedLearnings()).toBe("");
    });

    it("puts ambiguous older auto-applied high lessons in the review queue, preserving manually enabled medium lessons", async () => {
        const common = { ...pair, type: "negative_feedback", applied: true };
        await fixture.db!.insert(aiLearnings).values([
            { ...common, rule: "قديم عالي", severity: "high" },
            { ...common, rule: "قديم متوسط", severity: "medium" },
        ]);
        expect((await list("false").expect(200)).body.data.map((row: { rule: string }) => row.rule)).toEqual(["قديم عالي"]);
        const stats = (await request(app).get("/admin/stats").set("X-Test-Admin", "1").expect(200)).body.data;
        expect(stats).toMatchObject({ total: 2, pending: 1, applied: 1 });
        await patch(1, { rule: "مقترح معدل" }).expect(200);
        expect(await getAppliedLearnings()).not.toContain("مقترح معدل");
        expect(await getAppliedLearnings()).toContain("قديم متوسط");
        await patch(1, { applied: true }).expect(200);
        expect(await getAppliedLearnings()).toContain("مقترح معدل");
    });

    it("saves failed analysis for review and requires a non-empty rule for approval", async () => {
        fixture.analyze.mockResolvedValue("invalid");
        await request(app).post("/ai/feedback").send({ type: "down", ...pair }).expect(200);
        await patch(1, { applied: true }).expect(400);
        await patch(1, { rule: "   ", applied: true }).expect(400);
        await patch(1, { rule: "اسأل عن حجم الحوض عند الحاجة.", applied: true }).expect(200);
        expect(await getAppliedLearnings()).toContain("حجم الحوض");
        await patch(100, { applied: true }).expect(404);
    });

    it("uses the newest rules within the prompt budget and omits duplicate rules", async () => {
        const common = { ...pair, type: "negative_feedback", applied: true, severity: "low" };
        await fixture.db!.insert(aiLearnings).values(Array.from({ length: 23 }, (_, i) => ({
            ...common, rule: i > 20 ? "نفس القاعدة" : `قاعدة رقم [${i}]`, appliedAt: new Date(2026, 0, i + 1),
        })));
        const prompt = await getAppliedLearnings();
        expect(prompt).not.toContain("[0]");
        expect(prompt).toContain("[20]");
        expect(prompt.split("نفس القاعدة")).toHaveLength(2);
        expect(prompt.split("\n- ").length - 1).toBe(20);
    });
});
