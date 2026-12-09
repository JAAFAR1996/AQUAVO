/**
 * اختبارات الجات بوت (شريمب 🦐)
 * ====================================
 * يغطي:
 * 1. ChatMarkdown — عرض النصوص المنسقة
 * 2. streamChatMessage — تحليل أحداث SSE
 * 3. AIChatBot Component — سلوك الواجهة كاملاً
 */

import { StrictMode } from "react";
import { useAuth } from "@/contexts/auth-context";
import { useCart } from "@/contexts/cart-context";
import { useLocation } from "wouter";
import { AIChatBot } from "../ai-chat-bot";
import { shrimpCareSources } from "@shared/shrimp-care-sources";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

// ─────────────────────────────────────────────────────────────
// MOCKS
// ─────────────────────────────────────────────────────────────

vi.mock("@/contexts/auth-context", () => ({
    useAuth: vi.fn().mockReturnValue({ user: null }),
}));

vi.mock("@/contexts/cart-context", () => ({
    useCart: vi.fn().mockReturnValue({ addItem: vi.fn() }),
}));

vi.mock("@/hooks/use-toast", () => ({
    useToast: vi.fn().mockReturnValue({ toast: vi.fn() }),
}));

vi.mock("wouter", () => ({
    useLocation: vi.fn().mockReturnValue(["/", vi.fn()]),
}));

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

// ─────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────

/**
 * بناء ReadableStream يحاكي SSE من الخادم
 */
function buildSSEStream(
    events: Array<{ type: string; [key: string]: unknown }>,
): Response {
    const parts: string[] = events.map((e) => `data: ${JSON.stringify(e)}\n\n`);
    parts.push("data: [DONE]\n\n");

    const encoded = new TextEncoder().encode(parts.join(""));
    const stream = new ReadableStream<Uint8Array>({
        start(controller) {
            controller.enqueue(encoded);
            controller.close();
        },
    });

    return { ok: true, body: stream } as unknown as Response;
}

describe("AIChatBot Component — واجهة الجات بوت", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.stubGlobal("fetch", mockFetch);
        // A completed assistant turn for the component tests.
        mockFetch.mockResolvedValue(
            buildSSEStream([{ type: "chunk", text: "جواب تجريبي" }, { type: "done", products: [] }])
        );
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("يعرض زر الفتح العائم", () => {
        render(<AIChatBot />);
        const btn = screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i });
        expect(btn).toBeInTheDocument();
    });

    it("يفتح نافذة المحادثة عند الضغط على الزر العائم", async () => {
        const user = userEvent.setup();
        render(<AIChatBot />);

        const floatBtn = screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i });
        await user.click(floatBtn);

        // Should show the chat header and close button
        expect(screen.getByRole("button", { name: /إغلاق المحادثة/i })).toBeInTheDocument();
        expect(screen.getByText("شريمب 🦐")).toBeInTheDocument();
        expect(screen.getByText("مساعد AQUAVO الذكي")).toBeInTheDocument();
    });

    it("يعرض رسالة الترحيب عند الفتح", async () => {
        const user = userEvent.setup();
        render(<AIChatBot />);

        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i }));

        expect(screen.getByText(/هلا!/i)).toBeInTheDocument();
    });

    it("يظهر الأسئلة السريعة في البداية", async () => {
        const user = userEvent.setup();
        render(<AIChatBot />);

        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i }));

        expect(screen.getByText(/أسئلة سريعة/i)).toBeInTheDocument();
        expect(screen.getByText(/شلون أنظف الحوض/i)).toBeInTheDocument();
    });

    it("يرسل السؤال السريع مرة وحدة وبدون إرسال الترحيب", async () => {
        const user = userEvent.setup();
        render(<AIChatBot />);

        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i }));

        const quickBtn = screen.getByText(/شلون أنظف الحوض/i);
        await user.click(quickBtn);

        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toEqual({
            message: "شلون أنظف الحوض؟", history: [],
        });
    });

    it("يعرض مراجع العناية المعتمدة بعد الجواب الكامل فقط وبدون تكرار", async () => {
        const known = shrimpCareSources.waterQuality;
        mockFetch.mockResolvedValue(buildSSEStream([
            { type: "chunk", text: "افحص جودة المي", sources: [shrimpCareSources.powerOutages] },
            { type: "done", products: [], sources: [known, known, "https://example.com", known + "?tracking=1", "javascript:alert(1)", shrimpCareSources.waterClarity] },
        ]));
        const user = userEvent.setup();
        render(<AIChatBot />);
        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i }));
        await user.click(screen.getByText(/شلون أنظف الحوض/i));
        const summary = await screen.findByText("مراجع العناية");
        await user.click(summary);
        expect(screen.getAllByRole("link").map(link => link.getAttribute("href"))).toEqual([known, shrimpCareSources.waterClarity]);
        expect(screen.getByRole("link", { name: /RSPCA/ })).toHaveAttribute("rel", "noopener noreferrer");
    });

    it("يخفي قسم المراجع عند غياب مصادر موثوقة", async () => {
        mockFetch.mockResolvedValue(buildSSEStream([
            { type: "chunk", text: "افحص المي" },
            { type: "done", products: [], sources: ["https://example.com", null, { url: shrimpCareSources.waterQuality }] },
        ]));
        const user = userEvent.setup();
        render(<AIChatBot />);
        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i }));
        await user.click(screen.getByText(/شلون أنظف الحوض/i));
        expect(await screen.findByText("افحص المي")).toBeInTheDocument();
        expect(screen.queryByText("مراجع العناية")).not.toBeInTheDocument();
    });

    it("يغلق النافذة عند الضغط على X", async () => {
        const user = userEvent.setup();
        render(<AIChatBot />);

        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i }));
        await user.click(screen.getByRole("button", { name: /إغلاق المحادثة/i }));

        // Float button should reappear
        await waitFor(() => {
            expect(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i })).toBeInTheDocument();
        });
    });

    it("يُعطّل الإدخال أثناء الـ streaming", async () => {
        // Build a stream that "hangs" — never finishes
        let resolveStream!: () => void;
        const pendingStream = new Promise<void>((r) => (resolveStream = r));

        mockFetch.mockResolvedValue({
            ok: true,
            body: new ReadableStream({
                start(controller) {
                    // Emit one chunk then stall
                    controller.enqueue(new TextEncoder().encode("data: " + JSON.stringify({ type: "chunk", text: "شريمب يكتب..." }) + "\n\n"));
                    // Don't close yet
                    pendingStream.then(() => controller.close());
                },
            }),
        } as unknown as Response);

        const user = userEvent.setup();
        render(<AIChatBot />);

        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i }));

        const input = screen.getByPlaceholderText(/اكتب سؤالك/i);
        await user.type(input, "ما هو أحسن فلتر؟");

        const sendBtn = screen.getByRole("button", { name: /إرسال الرسالة/i });
        await user.click(sendBtn);

        // Input should be disabled while streaming
        await waitFor(() => {
            expect(input).toBeDisabled();
        });

        // Cleanup
        resolveStream();
    });

    it("يُرسل رسالة المستخدم لـ /api/ai/chat/stream", async () => {
        const user = userEvent.setup();

        mockFetch.mockResolvedValue(
            buildSSEStream([
                { type: "chunk", text: "للحوض 50 لتر، " },
                { type: "chunk", text: "احسن فلتر هو YEE." },
                { type: "done", products: [] },
            ])
        );

        render(<AIChatBot />);
        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i }));

        const input = screen.getByPlaceholderText(/اكتب سؤالك/i);
        await user.type(input, "شنو احسن فلتر للحوض؟");
        await user.keyboard("{Enter}");

        await waitFor(() => {
            expect(mockFetch).toHaveBeenCalledWith(
                "/api/ai/chat/stream",
                expect.objectContaining({
                    method: "POST",
                    headers: expect.objectContaining({ "Content-Type": "application/json", "x-locale": "ar" }),
                    credentials: "include",
                    body: expect.stringContaining("شنو احسن فلتر للحوض؟"),
                })
            );
        });
    });

    it("يعرض رد البوت بعد انتهاء الـ streaming", async () => {
        const user = userEvent.setup();

        mockFetch.mockResolvedValue(
            buildSSEStream([
                { type: "chunk", text: "للحوض 50 لتر، احسن فلتر هو YEE 🦐" },
                { type: "done", products: [] },
            ])
        );

        render(<AIChatBot />);
        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i }));

        const input = screen.getByPlaceholderText(/اكتب سؤالك/i);
        await user.type(input, "شنو احسن فلتر؟");
        await user.keyboard("{Enter}");

        await waitFor(() => {
            expect(screen.getByText(/للحوض 50 لتر/i)).toBeInTheDocument();
        });
    });

    it("يطبق النص المصحح (normalizedText) عند انتهاء الـ streaming", async () => {
        const user = userEvent.setup();

        // Stream sends fusha text, then corrects it in normalizedText
        const encoder = new TextEncoder();
        const raw = encoder.encode(
            `data: ${JSON.stringify({ type: "chunk", text: "يمكنني مساعدتك..." })}\n\n` +
            `data: ${JSON.stringify({ type: "done", products: [], normalizedText: "اكدر اساعدك في الحوض" })}\n\n` +
            `data: [DONE]\n\n`
        );

        mockFetch.mockResolvedValue({
            ok: true,
            body: new ReadableStream({ start: (c) => { c.enqueue(raw); c.close(); } }),
        } as unknown as Response);

        const { container } = render(<AIChatBot />);
        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i }));

        const input = screen.getByPlaceholderText(/اكتب سؤالك/i);
        await user.type(input, "سؤال");
        await user.keyboard("{Enter}");

        // Wait for the normalized text to replace the fusha chunk
        await waitFor(() => {
            // Use container.textContent to search across all DOM nodes
            expect(container.textContent).toContain("اكدر اساعدك في الحوض");
        });

        // Fusha text should no longer be present (was replaced)
        expect(container.textContent).not.toContain("يمكنني مساعدتك");
    });

    it.each([true, false])("يراجع بيانات المنتج الحالية قبل الإضافة، خيارات متعددة %s", async hasVariants => {
        const card = { id: "item-1", slug: "test-filter", name: "فلتر تجريبي", price: 10000,
            priceDisplay: "10,000–15,000 د.ع", image: "/photo", rating: null };
        const current = { id: card.id, slug: card.slug, name: card.name, hasVariants, price: 11000, stock: 2 };
        mockFetch.mockResolvedValueOnce(buildSSEStream([{ type: "chunk", text: "الفلتر" }, { type: "done", products: [card] }]));
        mockFetch.mockResolvedValueOnce(new Response(JSON.stringify(current), { status: 200 }));
        const user = userEvent.setup();
        const { addItem } = vi.mocked(useCart)();
        const [, navigate] = vi.mocked(useLocation)();
        render(<AIChatBot />);
        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/ }));
        await user.click(screen.getByText("شلون أنظف الحوض؟"));
        expect(await screen.findByText(card.priceDisplay)).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: /أضف فلتر تجريبي للسلة/ }));
        if (hasVariants) {
            expect(navigate).toHaveBeenCalledWith("/products/test-filter");
            expect(addItem).not.toHaveBeenCalled();
        } else {
            expect(addItem).toHaveBeenCalledWith(current);
        }
    });

    it("يعرض رسالة خطأ عند فشل الـ fetch", async () => {
        const user = userEvent.setup();
        mockFetch.mockResolvedValue({ ok: false, body: null } as unknown as Response);

        render(<AIChatBot />);
        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i }));

        const input = screen.getByPlaceholderText(/اكتب سؤالك/i);
        await user.type(input, "سؤال");
        await user.keyboard("{Enter}");

        await waitFor(() => {
            expect(screen.getByText(/انقطع الاتصال/)).toBeInTheDocument();
            expect(input).toBeEnabled();
        });
    });

    it("يعرض مهلة المزوّد ويحفظ السؤال ويمنع الإرسال المكرر لحد ما تنتهي", async () => {
        mockFetch.mockResolvedValueOnce(buildSSEStream([
            { type: "error", code: "provider_rate_limited", retryAfterSeconds: 1, message: "raw provider text" },
        ]));
        const user = userEvent.setup();
        render(<AIChatBot />);
        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/ }));
        await user.click(screen.getByText("شلون أنظف الحوض؟"));
        expect(await screen.findByText(/خدمة الذكاء الاصطناعي وصلت لحد الاستخدام/)).toBeInTheDocument();
        const input = screen.getByPlaceholderText(/اكتب سؤالك/);
        expect(input).toHaveValue("شلون أنظف الحوض؟");
        const send = screen.getByRole("button", { name: /إرسال الرسالة/ });
        expect(send).toBeDisabled();
        await user.click(input);
        await user.keyboard("{Enter}");
        expect(mockFetch).toHaveBeenCalledTimes(1);
        await waitFor(() => expect(send).toBeEnabled(), { timeout: 2500 });
        expect(mockFetch).toHaveBeenCalledTimes(1);
        expect(screen.queryByText("raw provider text")).toBeNull();
    });

    it("يسمح بسؤال متجر مختلف أثناء مهلة المزوّد ويحفظ مهلة السؤال الأول", async () => {
        const question = "عندي صوندة ١٫٧ متر وحوض ١٥ لتر";
        mockFetch.mockResolvedValueOnce(buildSSEStream([{ type: "error", code: "provider_rate_limited", retryAfterSeconds: 600 }]))
            .mockResolvedValueOnce(buildSSEStream([{ type: "chunk", text: "أجرة التوصيل بالموقع." }, { type: "done", products: [] }]));
        const user = userEvent.setup();
        render(<AIChatBot />);
        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/ }));
        await user.type(screen.getByPlaceholderText(/اكتب سؤالك/), question + "{Enter}");
        await screen.findByText(/خدمة الذكاء الاصطناعي وصلت/);
        const input = screen.getByPlaceholderText(/اكتب سؤالك/);
        const send = screen.getByRole("button", { name: /إرسال الرسالة/ });
        expect(send).toBeDisabled();
        await user.clear(input);
        await user.type(input, "شكد التوصيل؟");
        expect(send).toBeEnabled();
        await user.click(send);
        await screen.findByText("أجرة التوصيل بالموقع.");
        expect(JSON.parse(mockFetch.mock.calls[1][1].body).history).toEqual([{ role: "user", content: question }]);
        await user.type(input, question);
        expect(send).toBeDisabled();
        expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it("يبقي حد الطلبات المحلي ساري حتى إذا تغيّر السؤال", async () => {
        mockFetch.mockResolvedValueOnce(Response.json({ code: "chat_rate_limited" }, { status: 429, headers: { "Retry-After": "30" } }));
        const user = userEvent.setup();
        render(<AIChatBot />);
        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/ }));
        await user.click(screen.getByText("شلون أنظف الحوض؟"));
        await screen.findByText(/أرسلت أسئلة هواية/);
        const input = screen.getByPlaceholderText(/اكتب سؤالك/);
        await user.clear(input);
        await user.type(input, "شكد التوصيل؟{Enter}");
        expect(screen.getByRole("button", { name: /إرسال الرسالة/ })).toBeDisabled();
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("يميز حد الزبون عن ضغط المزوّد حتى إذا ماكو موعد للمحاولة الجاية", async () => {
        mockFetch.mockResolvedValueOnce(Response.json({ code: "chat_rate_limited" }, { status: 429 }));
        const user = userEvent.setup();
        render(<AIChatBot />);
        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/ }));
        await user.click(screen.getByText("شلون أنظف الحوض؟"));
        expect(await screen.findByText(/أرسلت أسئلة هواية.*ما تحدد وقت/)).toBeInTheDocument();
        expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it("يستعيد السؤال بعد انقطاع الشبكة ويستثني الرد الفاشل من السياق", async () => {
        mockFetch.mockRejectedValueOnce(new TypeError("Network failed"));
        const user = userEvent.setup();
        render(<AIChatBot />);
        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/ }));
        await user.click(screen.getByText("شلون أنظف الحوض؟"));
        const input = screen.getByPlaceholderText(/اكتب سؤالك/);
        await waitFor(() => expect(input).toBeEnabled());
        expect(input).toHaveValue("شلون أنظف الحوض؟");
        expect(screen.queryByRole("button", { name: "رد غير مفيد" })).toBeNull();
        await user.click(screen.getByRole("button", { name: /إرسال الرسالة/ }));
        expect(JSON.parse(mockFetch.mock.calls[1][1].body).history).toEqual([]);
    });

    it("يرسل تقييم واحد ويتأكد من وصوله ويسمح بالمحاولة بعد الفشل", async () => {
        const product = { id: "1", name: "فلتر تجريبي", price: "54900", image: "/photo", rating: null };
        mockFetch.mockResolvedValueOnce(buildSSEStream([{ type: "chunk", text: "هذا فلتر مناسب." }, { type: "done", products: [product] }]));
        mockFetch.mockResolvedValueOnce({ ok: false });
        mockFetch.mockResolvedValueOnce({ ok: true });
        const user = userEvent.setup();
        render(<StrictMode><AIChatBot /></StrictMode>);
        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/ }));
        await user.click(screen.getByText("شلون أنظف الحوض؟"));
        expect(await screen.findByText(/54,900/)).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "رد غير مفيد" }));
        expect(screen.queryByText("وصلت ملاحظتك")).toBeNull();
        await user.click(screen.getByRole("button", { name: "رد غير مفيد" }));
        expect(await screen.findByText("وصلت ملاحظتك")).toBeInTheDocument();
        const requests = mockFetch.mock.calls.filter(([url]) => url === "/api/ai/feedback");
        expect(requests).toHaveLength(2);
        expect(JSON.parse(requests[1][1].body)).toMatchObject({ userMessage: "شلون أنظف الحوض؟", aiResponse: "هذا فلتر مناسب." });
    });

    it("يلغي الرد القديم عند تبديل الحساب حتى لو نفس الاسم", async () => {
        const auth = vi.mocked(useAuth);
        const base = auth();
        const named = { id: "first", fullName: "Jaafar", email: "demo@example.com", role: "user" };
        auth.mockReturnValue({ ...base, user: named });
        try {
            mockFetch.mockImplementationOnce(() => new Promise(() => {}));
            const user = userEvent.setup();
            const { rerender } = render(<AIChatBot />);
            await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/ }));
            await user.click(screen.getByText("شلون أنظف الحوض؟"));
            const signal = mockFetch.mock.calls[0][1].signal as AbortSignal;
            auth.mockReturnValue({ ...base, user: { ...named, id: "second" } });
            rerender(<AIChatBot />);
            expect(signal.aborted).toBe(true);
            await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/ }));
            expect(screen.getByText("أسئلة سريعة")).toBeInTheDocument();
            expect(screen.getByPlaceholderText(/اكتب سؤالك/)).toBeEnabled();
        } finally {
            auth.mockReturnValue(base);
        }
    });

    it("يحافظ على السياق وعلى أسماء المنتجات والأرقام ونصوص اللغات مثل ما وصلت", async () => {
        const answer = "1. **YEE Filter**\n- بێدەنگ\nالسعر 54,900 د.ع";
        mockFetch.mockResolvedValueOnce(buildSSEStream([{ type: "chunk", text: answer }, { type: "done", products: [] }]));
        const user = userEvent.setup();
        render(<AIChatBot />);
        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/ }));
        await user.click(screen.getByText("شلون أنظف الحوض؟"));
        expect((await screen.findByText("YEE Filter")).tagName).toBe("STRONG");
        expect(screen.getByText("بێدەنگ")).toBeInTheDocument();
        expect(screen.getByText("السعر 54,900 د.ع")).toBeInTheDocument();
        const input = screen.getByPlaceholderText(/اكتب سؤالك/);
        await user.type(input, "ومقاسه؟{Enter}");
        expect(JSON.parse(mockFetch.mock.calls[1][1].body).history).toEqual([
            { role: "user", content: "شلون أنظف الحوض؟" },
            { role: "assistant", content: answer },
        ]);
    });

    it("يجمع البث المقسوم على أكثر من دفعة ويتجاوز الحدث التالف", async () => {
        const bytes = new TextEncoder().encode(
            'data: broken\n\ndata: {"type":"chunk","text":"نظف "}\n\n' +
            'data: {"type":"chunk","text":"الكزاز"}\n\ndata: {"type":"done","products":[]}'
        );
        mockFetch.mockResolvedValueOnce({ ok: true, body: new ReadableStream({
            start(controller) {
                for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
                controller.close();
            },
        }) });
        const user = userEvent.setup();
        render(<AIChatBot />);
        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/ }));
        await user.click(screen.getByText("شلون أنظف الحوض؟"));
        expect(await screen.findByText("نظف الكزاز")).toBeInTheDocument();
    });

    it("يُفرغ حقل الإدخال بعد الإرسال", async () => {
        const user = userEvent.setup();
        render(<AIChatBot />);

        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i }));

        const input = screen.getByPlaceholderText(/اكتب سؤالك/i) as HTMLInputElement;
        await user.type(input, "سؤالي");
        await user.keyboard("{Enter}");

        await waitFor(() => {
            expect(input.value).toBe("");
        });
    });

    it("لا يرسل رسالة فارغة", async () => {
        const user = userEvent.setup();
        render(<AIChatBot />);

        await user.click(screen.getByRole("button", { name: /فتح مساعد AQUAVO الذكي/i }));

        const sendBtn = screen.getByRole("button", { name: /إرسال الرسالة/i });
        expect(sendBtn).toBeDisabled();

        // fetch should NOT have been called
        expect(mockFetch).not.toHaveBeenCalled();
    });
});
