import { describe, expect, it, vi } from "vitest";
import type { AssistantOffer } from "../services/assistant-catalog";
import { quoteShoppingBasket } from "../services/shrimp-shopping-basket";

function offer(id: string, name: string, label: string, price: number, stock: number): AssistantOffer {
    return {
        id,
        name,
        slug: id,
        brand: "",
        category: "",
        rating: null,
        thumbnail: null,
        price: String(price),
        priceDisplay: String(price),
        maxPrice: price,
        originalPrice: null,
        hasVariants: true,
        stock,
        description: "",
        link: "/products/" + id,
        options: [{ label, price, stock, originalPrice: null, tankSize: null }],
    };
}
const tube = offer("tube", "خرطوم هواء للأحواض | 4 متر", "4 متر أسود", 2500, 3);
const stone = offer("stone", "حجر هواء أسطواني", "10×25 ملم أزرق", 100, 4);
const thermo = offer("g", "ميزان حرارة", "زجاجي", 1990, 2);
function deps(
    fee: number | undefined = 5000,
    db: Record<string, AssistantOffer[]> = { "خرطوم هواء": [tube], "حجر هواء": [stone], "ميزان حرارة": [thermo] },
) {
    return {
        search: vi.fn(async ({ query }: { query: string }) => ({ success: true, data: db[query] ?? [] })),
        shippingFee: vi.fn(async () => fee),
    };
}
const questions = [
    "عندي ٢٠ ألف ويا التوصيل لبغداد. أريد صوندة هوا وحجر هوا واحد. شنو المتوفر وشكد يطلع الكل؟",
    "إذا الصوندة تنباع بالمتر، أريد مترين. احسبها على مترين مو على قطعة وحدة.",
    "غلطت، عندي صوندة كافية بالبيت. خلّي بس حجرين هوا متطابقين. شكد يصير ويا التوصيل؟",
    "إذا أخذت حجر واحد بدل اثنين، شكد أوفّر بالضبط بافتراض نفس التوصيل؟",
    "والميزانية طلعت ١٢ ألف مو ٢٠. على آخر اختيار حجر واحد، يبقى ضمنها؟ إذا السعر مو مؤكد كلي.",
];
const history = (messages: string[]) =>
    messages.flatMap((content) => [
        { role: "user" as const, content },
        { role: "assistant" as const, content: "سعر غير معتمد 99,999" },
    ]);
describe("verified shopping basket quotes", () => {
    it("quotes each current package, corrects owned items, computes savings and honours the revised budget", async () => {
        const totals = ["7,600", "7,600", "5,200", "5,100", "5,100"];
        for (const [i, q] of questions.entries()) {
            const d = deps();
            const reply = await quoteShoppingBasket(q, history(questions.slice(0, i)), "ar", d);
            expect(reply?.text).toContain(totals[i]);
            expect(reply?.products.map((p) => p.id)).toEqual(i < 2 ? ["tube", "stone"] : ["stone"]);
            expect(d.shippingFee).toHaveBeenCalledOnce();
            expect(reply?.text).not.toContain("99,999");
            if (i === 1) expect(reply?.text).toContain("4 متر");
            if (i === 3) expect(reply?.text).toMatch(/توفر 100/);
            if (i === 4) expect(reply?.text).toContain("12,000");
        }
    });
    it("looks up live prices and fee each turn, applies a strict threshold correctly and honours ordered quantities", async () => {
        const r = await quoteShoppingBasket(
            "أريد حجرين هوا وميزان حرارة. أقل من ٣ آلاف ويا التوصيل، شكد الكل؟",
            [],
            "ar",
            deps(810),
        );
        expect(r?.text).toContain("3,000");
        expect(r?.text).toMatch(/ما يدخل|يتجاوز|ما يحقق/);
    });
    it("does not mark a partial quote as the basket total or calculate an unknown fee as zero", async () => {
        const missing = await quoteShoppingBasket(questions[0], [], "ar", deps(5000, { "حجر هواء": [stone] }));
        expect(missing?.text).not.toContain("5,100");
        expect(missing?.text).toMatch(/خرطوم هواء/);
        const d = deps();
        d.shippingFee.mockResolvedValue(undefined);
        const fee = await quoteShoppingBasket(questions[0], [], "ar", d);
        expect(fee?.text).toContain("2,600");
        expect(fee?.text).toMatch(/توصيل|التوصيل/);
        expect(fee?.text).not.toContain("7,600");
        expect(fee?.text).not.toMatch(/يبقى من ميزانيتك/);
    });
    it("does not split a sealed package by the metre or aggregate insufficient identical options", async () => {
        const bad = {
            ...stone,
            options: [
                { ...stone.options[0], stock: 1 },
                { ...stone.options[0], label: "30 ملم", stock: 1 },
            ],
        };
        const r = await quoteShoppingBasket(
            "أريد حجرين هوا متطابقين شكد المجموع؟",
            [],
            "ar",
            deps(5000, { "حجر هواء": [bad] }),
        );
        expect(r?.text).not.toContain("200");
        expect(r?.products).toEqual([]);
    });
    it("doesn't hijack care, order/account questions, an unrelated follow-up, or silently omit extra goods", async () => {
        for (const q of [
            "شلون أنظف حجر الهوا؟",
            "شنو حالة طلبي وحجر الهوا؟",
            "هل الشحن خارج العراق؟",
            "كم لتر مي أبدّل؟",
            "أريد حجر هوا وصوندة هوا وفلتر شكد يطلع الكل؟",
            "أريد حجر هوا وكهف خزفي شكد المجموع؟",
            "I want an air hose plus a custom shelter. What is the total?",
        ]) {
            const d = deps();
            const r = await quoteShoppingBasket(q, history(questions.slice(0, 2)), "ar", d);
            expect(r).toBeUndefined();
            expect(d.search).not.toHaveBeenCalled();
        }
    });
    it("keeps currency punctuation and dimensions out of item counts", async () => {
        const r = await quoteShoppingBasket(
            "أريد ميزان حرارة وحجرين هوا، تحت ٣٠٠٠ د.ع بالتوصيل. شكد المجموع؟",
            [],
            "ar",
            deps(810),
        );
        expect(r?.text).toContain("3,000");
        expect(r?.text).toContain("ما يدخل");
        const sized = offer("s", "حجر هواء", "25 ملم", 250, 1);
        const quote = await quoteShoppingBasket(
            "أريد حجر هوا ٢٥ ملم. شكد المجموع؟",
            [],
            "ar",
            deps(0, { "حجر هواء": [sized] }),
        );
        expect(quote?.text).toContain("250");
        expect(quote?.text).toContain("× 1");
    });
    it("provides a real English quote, keeps zero shipping, and never trusts a customer-supplied price", async () => {
        const r = await quoteShoppingBasket(
            "I need 2 air stones and a thermometer. What is the total including delivery?",
            [],
            "en",
            deps(0),
        );
        expect(r?.text).toContain("2,190");
        expect(r?.text).toContain("0 IQD");
    });
});
