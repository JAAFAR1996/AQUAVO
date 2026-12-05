// Exercise the two public HTTP transports and their real conversation policy.
// Fixtures substitute only external services, without a live account or a paid model.
import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { localeMiddleware } from "../middleware/locale.js";
import chatRouter from "../routes/ai.js";
import { sendMessage, type ChatMessage } from "../services/gemini-ai.js";
import { routineCleaningReply } from "../services/shrimp-replies.js";

const deps = vi.hoisted(() => ({
    provider: vi.fn(), chat: vi.fn(), stream: vi.fn(), search: vi.fn(), add: vi.fn(), monitor: vi.fn(),
}));
vi.mock("../db.js", () => ({ getDb: () => null }));
vi.mock("../services/groq-client.js", () => ({
    groqClient: { hasKeys: deps.provider, chat: deps.chat, chatStream: deps.stream },
}));
vi.mock("../services/ai-monitor.js", () => ({ aiMonitor: { log: deps.monitor, logError: vi.fn() } }));
vi.mock("../services/ai-tools.js", () => ({ aiToolsExecutor: { searchProducts: deps.search } }));
vi.mock("../storage/index.js", () => ({ storage: { addToCart: deps.add } }));
const app = express().use(express.json()).use(localeMiddleware).use("/api/ai", chatRouter);

const product = {
    id: "p1", name: "فلتر YEE", stock: 1, hasVariants: false, slug: "yee-filter", price: "54900",
    maxPrice: 54900, priceDisplay: "54,900 د.ع", options: [], thumbnail: "/filters/yee.webp", link: "/products/yee-filter",
};
const pair: ChatMessage[] = [{ role: "user", content: "شلون أنظف الحوض؟" }, { role: "assistant", content: routineCleaningReply }];
beforeEach(() => {
    vi.resetAllMocks();
    deps.search.mockResolvedValue({ success: true, data: [] });
    deps.chat.mockResolvedValue({ choices: [{ message: { content: "رد من النموذج" } }] });
});

describe("شريمب على مساري المحادثة", () => {
    for (const path of ["/chat", "/chat/stream"]) {
        it(`يجيب سؤال التنظيف في ${path} بدون نموذج أو اقتراح شراء`, async () => {
            const res = await request(app).post("/api/ai" + path).send({ message: pair[0].content }).expect(200);
            if (path.endsWith("stream")) {
                expect(res.text).toContain(JSON.stringify({ type: "chunk", text: routineCleaningReply }));
                expect(res.text).toContain('{"type":"done","products":[]}');
            } else {
                expect(res.body.data).toMatchObject({ response: routineCleaningReply, products: [] });
            }
            expect(deps.chat).not.toHaveBeenCalled();
            expect(deps.stream).not.toHaveBeenCalled();
            expect(deps.search).not.toHaveBeenCalled();
        });
        it(`يرفض سجل أدوار غير صالح عبر ${path}`, async () => {
            await request(app).post("/api/ai" + path)
                .send({ message: "سؤال", history: [{ role: "other", content: "x" }] }).expect(400);
        });
    }
    it("يحسب خُمس حجم المي من متابعة الزبون", async () => {
        const res = await sendMessage("حوضي ٦٠ لتر، شكد أبدل؟", pair);
        expect(res.text).toContain("12 لتر");
        expect(deps.search).not.toHaveBeenCalled();
    });
    it("يسأل عن حجم الحوض عند اختيار الفلتر ويفهم نطاق المتجر", async () => {
        expect((await sendMessage("شلون أختار فلتر لحوضي؟")).text).toContain("شكد حجم حوضك");
        expect((await sendMessage("عدكم فايتر؟")).text).toContain("ما نبيعه");
        expect(deps.search).not.toHaveBeenCalled();
    });
    it("يحافظ على وصف الحوض البحري من الدور السابق", async () => {
        deps.provider.mockReturnValue(true);
        const history: ChatMessage[] = [{ role: "user", content: "عندي حوض بحري" }, { role: "assistant", content: "شنو تحب تعرف؟" }];
        const res = await sendMessage("شلون أنظف الحوض؟", history);
        expect(res.text).toBe("رد من النموذج");
        expect(deps.chat.mock.calls[0][0].slice(-3)).toEqual([...history, { role: "user", content: "شلون أنظف الحوض؟" }]);
        expect(deps.search).not.toHaveBeenCalled();
    });
    it("يوصل الكتالوج للنموذج بصورة مستقلة عن نص الزبون", async () => {
        deps.provider.mockReturnValue(true);
        deps.search.mockResolvedValue({ success: true, data: [product] });
        const res = await request(app).post("/api/ai/chat").send({ message: "بشكد فلتر YEE وشلون أختاره؟" }).expect(200);
        const messages = deps.chat.mock.calls[0][0];
        expect(messages.at(-1)).toEqual({ role: "user", content: "بشكد فلتر YEE وشلون أختاره؟" });
        expect(messages[1].content).toContain("54,900");
        expect(res.body.data.products[0]).toMatchObject({ slug: "yee-filter", price: "54900", priceDisplay: "54,900 د.ع", image: "/filters/yee.webp" });
    });
    it("يعرض نتائج الكتالوج الفعلية حتى عند تعذّر النموذج", async () => {
        deps.search.mockResolvedValue({ success: true, data: [product] });
        const res = await sendMessage("عدكم فلتر؟");
        expect(res.products[0]).toMatchObject({ id: "p1" });
        expect(res.text).toContain("54,900");
        expect(deps.chat).not.toHaveBeenCalled();
    });
    it("يميّز انقطاع البث عن نهاية الجواب الطبيعية", async () => {
        deps.provider.mockReturnValue(true);
        deps.stream.mockImplementation(async function* () { yield "جواب جزئي"; throw new Error("interrupted"); });
        const res = await request(app).post("/api/ai/chat/stream").send({ message: "Why is my aquarium cloudy?" }).expect(200);
        expect(res.text).toContain('"type":"error"');
        expect(res.text).not.toContain('"type":"done"');
    });
    it("يستعمل لغة الواجهة بالرد التقني", async () => {
        const res = await request(app).post("/api/ai/chat").set("X-Locale", "en").send({ message: "Could you help?" });
        expect(res.body.data.response).toContain("reply");
    });
    it("لا يغير السلة عند الاستفسار أو النفي أو الإشارة الغامضة", async () => {
        const history: ChatMessage[] = [{ role: "assistant", content: "**فلتر YEE** و **فلتر آخر**" }];
        for (const message of ["لا تضيفها للسلة", "شلون أضيفها للسلة؟", "ضيفها للسلة"]) {
            await sendMessage(message, history, { userId: "customer" });
        }
        expect(deps.add).not.toHaveBeenCalled();
    });
    it("يؤكد الإضافة فقط بعد مطابقة قطعة واحدة والكتابة بمسار السلة", async () => {
        deps.search.mockResolvedValue({ success: true, data: [product] });
        const res = await sendMessage("ضيف فلتر YEE للسلة", [], { userId: "customer" });
        expect(deps.add).toHaveBeenCalledWith("customer", "p1", 1);
        expect(res.cartAction).toMatchObject({ productId: "p1", added: true });
    });
});
