import { describe, expect, it } from "vitest";
import { catalogDirectReply, getCatalogIntent, toAssistantOffer } from "../services/assistant-catalog.js";

const product: Parameters<typeof toAssistantOffer>[0] = {
    id: "s", name: "سخان YEE", brand: "YEE", slug: "yee-heater", category: "سخانات", currency: "IQD",
    price: "1000", originalPrice: "2000", stock: 90, rating: "4", thumbnail: "", images: ["/heater.jpg"],
    description: "", deletedAt: null, specifications: {}, hasVariants: true,
    variants: [
        { id: "old", label: "50 واط", price: 1000, stock: 50, isArchived: true },
        { id: "out", label: "75 واط", price: 2000, stock: 0 },
        { id: "pending", label: "80 واط", price: 3000, stock: 5, priceStatus: "pending" },
        { id: "soon", label: "85 واط", price: 4000, stock: 4, availabilityStatus: "coming_soon" },
        { id: "100W", label: "100 واط", price: 14900, stock: 2, originalPrice: 16000,
            specifications: { "حجم الحوض المناسب": "50–100 لتر" } },
        { id: "200W", label: "200 واط", price: 21900, stock: 3 },
    ],
};

describe("شريمب grounds offers in the purchasable catalog", () => {
    it.each(["شلون أنظف الحوض؟", "أريد أعرف شلون أنظف الفلتر", "سمكتي مريضة", "عدكم سمك حي؟",
        "شنو سعر التوصيل؟", "أحسن سمكة للمبتدئ؟", "How do I clean the tank?"])("keeps products out of %s", text => {
        expect(getCatalogIntent(text).kind).toBe("none");
    });

    it.each(["اشرح دور فلتر الحوض بجملة", "اكتب وظيفة السيراميك بكلمتين", "شنو وظيفة إسفنجة الفلتر وشنو وظيفة حلقات السيراميك بالحوض؟ اشرحلي الفرق بجملتين."])(
        "never interprets a requested answer length as a price question: %s", text => {
            expect(getCatalogIntent(text).kind).toBe("none");
            expect(catalogDirectReply(text, "ar", "complete")).toBeUndefined();
        },
    );

    it.each(["بجم", "بشكد", "بكم", "وبجم"])("still verifies real prices for %s", word => {
        const text = `${word} السخان؟`;
        expect(getCatalogIntent(text)).toMatchObject({ kind: "search", request: { query: "سخان", qualifiers: [] } });
        expect(catalogDirectReply(text, "ar", "complete")).toContain("ما لكيت بالكتالوج");
    });

    it("resolves an attached pronoun after a price follow-up and preserves compound questions", () => {
        const history = [{ role: "assistant" as const, content: "متوفر **سخان YEE**" }];
        expect(getCatalogIntent("وبجمها؟", history)).toMatchObject({ kind: "search", request: { query: "سخان YEE" } });
        expect(getCatalogIntent("وبجمهم؟").kind).toBe("clarify");
        expect(catalogDirectReply("وبجمهم؟", "ar", "clarify")).toContain("أي منتج");
        const compound = "شنو الفرق بين فلتر داخلي وفلتر خارجي، وبجم الأول؟";
        expect(getCatalogIntent(compound)).toMatchObject({ kind: "search", request: { query: "فلتر" } });
        expect(catalogDirectReply(compound, "ar", "complete")).toBeUndefined();
    });

    it("looks up the actual stock starters in each storefront language", () => {
        for (const text of ["عدكم سخانات متوفرة؟", "Which heaters are in stock?", "کام گەرمکەرەوەتان بەردەستە؟"]) {
            expect(getCatalogIntent(text)).toMatchObject({ kind: "search", request: { query: "سخان", qualifiers: [] } });
        }
        expect(getCatalogIntent("شنو عدكم؟")).toMatchObject({ kind: "search", request: { query: "", qualifiers: [] } });
        expect(getCatalogIntent("عدكم عروض؟")).toMatchObject({ kind: "search", request: { query: "", dealsOnly: true } });
    });

    it("distinguishes a model request from a care question and a generic tank", () => {
        const intent = getCatalogIntent("عندكم هيتر YEE ١٠٠ واط لحوضي؟");
        expect(intent).toMatchObject({ kind: "search", request: { query: "سخان", qualifiers: ["yee", "100w"] } });
    });

    it("resolves a price follow-up only from the immediately referenced product", () => {
        const history = [{ role: "assistant" as const, content: "**سخان YEE** أو **سخان آخر**" }];
        expect(getCatalogIntent("بشكد؟", history).kind).toBe("clarify");
        expect(getCatalogIntent("بشكد الثاني؟", history)).toMatchObject({ request: { query: "سخان آخر" } });
        expect(getCatalogIntent("كم سعره؟", [{ role: "assistant", content: "شوف **سخان YEE**." }]))
            .toMatchObject({ request: { query: "سخان YEE" } });
    });

    it("keeps a tank-size answer linked to the previous equipment question", () => {
        expect(getCatalogIntent("حوضي ٦٠ لتر", [
            { role: "user", content: "شنو أنسب هيتر؟" },
            { role: "assistant", content: "شكد حجم الحوض؟" },
        ])).toMatchObject({ kind: "search", request: { query: "سخان", litres: 60 } });
        expect(getCatalogIntent("حوضي ٦٠ لتر", [
            { role: "user", content: "سمكتي مريضة" }, { role: "assistant", content: "شكد حجم الحوض؟" },
        ]).kind).toBe("none");
    });

    it("shows only purchasable options, their real range, and the storefront route", () => {
        const offered = toAssistantOffer(product, { query: "سخان" });
        expect(offered).toMatchObject({
            stock: 5, price: "14900", priceDisplay: "14,900–21,900 د.ع (حسب الخيار)",
            originalPrice: null, link: "/products/yee-heater", thumbnail: "/heater.jpg",
        });
        expect(offered?.options.map(o => o.label)).toEqual(["100 واط", "200 واط"]);
    });

    it("limits a model, discounted price, or tank fit to the particular eligible option", () => {
        const bySize = toAssistantOffer(product, { query: "سخان", litres: 60 });
        expect(bySize?.options.map(o => o.label)).toEqual(["100 واط"]);
        expect(toAssistantOffer(product, { query: "سخان", litres: 150 })).toBeNull();
        expect(toAssistantOffer(product, { query: "", dealsOnly: true })).toMatchObject({ stock: 2, originalPrice: 16000 });
        expect(toAssistantOffer(product, { query: "سخان", qualifiers: ["yee", "200w"] })?.price).toBe("21900");
        expect(toAssistantOffer({ ...product, name: "YEE 100W / 200W" }, { query: "سخان", qualifiers: ["100w"] })?.stock).toBe(2);
    });

    it("verifies an Arabic model or attribute instead of quoting a different heater", () => {
        const intent = getCatalogIntent("كم سعر سخان يي اسود؟");
        expect(intent).toMatchObject({ kind: "search", request: { qualifiers: ["yee", "اسود"] } });
        if (intent.kind === "search") expect(toAssistantOffer(product, intent.request)).toBeNull();
    });

    it("answers simple availability directly from one verified price or variant range in each locale", () => {
        const offer = toAssistantOffer(product, { query: "سخان" })!;
        expect(catalogDirectReply("عدكم سخانات متوفرة؟", "ar", "complete", [offer])).toContain("14,900–21,900 د.ع");
        expect(catalogDirectReply("Which heaters are in stock?", "en", "complete", [offer])).toContain("14,900–21,900 IQD");
        expect(catalogDirectReply("کام گەرمکەرەوەتان بەردەستە؟", "ckb", "complete", [offer])).toContain("14,900–21,900 دینار");
        const exact = toAssistantOffer(product, { query: "سخان", qualifiers: ["100w"] })!;
        expect(catalogDirectReply("كم سعر سخان 100 واط؟", "ar", "complete", [exact])).toContain("(100 واط) — 14,900 د.ع");
    });

    it("distinguishes no verified offer, failed query, and an unresolved reference", () => {
        const prompt = "كم سعره؟";
        expect(catalogDirectReply(prompt, "ar", "clarify")).toContain("أي منتج");
        expect(catalogDirectReply(prompt, "ar", "failed")).toContain("ما كدرت أتحقق");
        expect(catalogDirectReply(prompt, "ar", "complete")).toContain("ما لكيت بالكتالوج");
    });

    it.each(["شنو الفرق بين سعر سخانين؟", "كم سعر السخان وهل يناسب حوضي؟", "كم سعره؟ ويشمل التوصيل؟",
        "Is it available and suitable for my tank?", "أريد فلتر يناسب حوضي"])("preserves a conversational answer for %s", message => {
        expect(catalogDirectReply(message, "ar", "complete", [])).toBeUndefined();
    });

    it("ignores old variant JSON on simple products, and rejects unpublished prices", () => {
        const base = { ...product, hasVariants: false, price: "54900", stock: 1 };
        expect(toAssistantOffer(base, { query: "سخان" })).toMatchObject({ price: "54900", stock: 1 });
        for (const patch of [{ price: "0" }, { stock: 0 }, { deletedAt: new Date() }, { currency: "USD" }]) {
            expect(toAssistantOffer({ ...base, ...patch }, { query: "سخان" })).toBeNull();
        }
    });
});
