import { describe, expect, it } from "vitest";
import { catalogDirectReply, catalogFallbackReply, getCatalogIntent, readBudget, toAssistantOffer } from "../services/assistant-catalog.js";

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

    it("uses ordinals as product references only in an offer conversation", () => {
        const offerHistory = [
            { role: "user" as const, content: "عدكم فلاتر؟" },
            { role: "assistant" as const, content: "**فلتر A** أو **فلتر B**" },
        ];
        for (const query of ["الثاني", "أريد الثاني", "شنو مواصفات الثاني؟"]) {
            expect(getCatalogIntent(query, offerHistory)).toMatchObject({ kind: "search", request: { query: "فلتر B" } });
        }
        const ownTanks = [
            "عندي حوضين، الأول فلتره يشتغل والثاني فلتره طافي. شسوي؟",
            "عدي حوضين، الأول ٤٠ لتر والثاني ٨٠ لتر. شنو رأيك بالتوزيع؟",
            "الأول حوض سمچ، والثاني حوض روبيان",
        ];
        for (const query of ownTanks) {
            expect(getCatalogIntent(query, offerHistory).kind).toBe("none");
            expect(getCatalogIntent(query).kind).toBe("none");
        }
        expect(getCatalogIntent("الثاني").kind).toBe("none");
        expect(getCatalogIntent("الثاني", [
            { role: "user", content: ownTanks[0] }, { role: "assistant", content: "افحص **الحوض الأول** ثم **الحوض الثاني**." },
        ]).kind).toBe("none");
        expect(getCatalogIntent("الثالث", offerHistory).kind).toBe("clarify");
    });

    it("keeps treatment decisions with the care model and preserves independent buying questions", () => {
        for (const question of [
            "عندي مضخة هوا شغالة وما عندي فحص هسه. أشتري دوا وأحطه لكل السمچ؟",
            "عندي مضخة هوا، هل أشتري علاج لكل الحوض؟",
            "عندي مضخة هوا شغالة بهالحالة أشتري مضاد لكل السمچ؟",
            "I already have a pump; should I buy medication for all my fish?",
        ]) expect(getCatalogIntent(question).kind).toBe("none");
        expect(getCatalogIntent("عندي مضخة هوا شغالة. أشتري فحص منين؟")).toMatchObject({ kind: "search", request: { query: "اختبار" } });
        expect(getCatalogIntent("اشتري دوا منين؟")).toMatchObject({ kind: "search", request: { query: "دوا" } });
        expect(getCatalogIntent("أشتري علاج لكل السمچ؟ عدكم فحص؟")).toMatchObject({ kind: "search", request: { query: "اختبار" } });
    });

    it("scopes a declined purchase to its item while preserving the requested one's constraints", () => {
        for (const query of [
            "أريد فلتر، بس ما أريد أشتري سخان. شنو عدكم؟",
            "أريد فلتر وما أريد أشتري سخان",
            "ما أريد أشتري سخان بس أريد فلتر",
            "I want a filter but I do not want a heater",
        ]) expect(getCatalogIntent(query)).toMatchObject({ kind: "search", request: { query: "فلتر", qualifiers: [] } });
        expect(getCatalogIntent("أريد فلتر بميزانية ٢٠ ألف، ما أريد سخان")).toMatchObject({
            kind: "search", request: { query: "فلتر", budget: { iqd: 20000 } },
        });
        for (const query of ["ما أريد فلتر، شنو عدكم؟", "أريد فلتر، بس ما أريد فلتر", "أريد فلتر، بس بدون منتجات"]) {
            expect(getCatalogIntent(query).kind).toBe("none");
        }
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

    it("checks the requested thermometer type on the exact priced and stocked option", () => {
        const both = { ...product, name: "ميزان حرارة زجاجي أو رقمي", slug: "tank-thermometer", variants: [
            { id: "g", label: "زجاجي", price: 2000, stock: 9 },
            { id: "d", label: "رقمي", price: 6985, stock: 0 },
        ] };
        const digital = getCatalogIntent("عدكم ميزان حرارة رقمي للأحواض؟ أريد أعرف سعر الرقمي وحده.");
        if (digital.kind !== "search") throw new Error("Missing thermometer intent");
        expect(toAssistantOffer(both, digital.request)).toBeNull();
        const stocked = { ...both, variants: both.variants.map(v => ({ ...v, stock: 5 })) };
        expect(toAssistantOffer(stocked, digital.request)).toMatchObject({
            price: "6985", stock: 5, options: [{ label: "رقمي", price: 6985 }],
        });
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

describe("catalog regressions from Iraqi, Sorani and English conversations", () => {
    it.each(["أريد أعرف وظيفة إسفنجة الفلتر", "ليش المي موجود خارج الفلتر؟",
        "How much water should I change in my tank?", "I want to understand the purpose of a filter",
        "عدكم فايتر حي للحوض؟", "عدكم نباتات حية للحوض؟"])("keeps a care or livestock question out of shopping: %s", text => {
        expect(getCatalogIntent(text).kind).toBe("none");
    });

    it.each([["Do you have heaters?", "en"], ["نرخی گەرمکەرەوەکە چەندە؟", "ckb"]] as const)(
        "answers the price/stock question directly: %s", (text, locale) => {
            const offer = toAssistantOffer(product, { query: "سخان" })!;
            expect(getCatalogIntent(text)).toMatchObject({ kind: "search", request: {query: "سخان", qualifiers: []} });
            expect(catalogDirectReply(text, locale, "complete", [offer])).toContain("14,900–21,900");
        },
    );

    it("verifies the product independently of the delivery clause", () => {
        for (const text of ["كم سعر السخان وشكد التوصيل؟", "How much is the C4-1103 heater, including delivery?"]) {
            expect(getCatalogIntent(text)).toMatchObject({ kind: "search", request: { query: "سخان" } });
            expect(catalogDirectReply(text, "ar", "complete")).toBeUndefined();
        }
        expect(getCatalogIntent("How much is delivery?").kind).toBe("none");
    });

    it("quotes the specified stone grade only when that exact option is purchasable", () => {
        const stone = { ...product, name: "حجر بركاني أحمر 3–5 / 5–8 سم", variants: [
            { id: "3-5cm", label: "متوسط — 3–5 سم", stock: 5, price: 3851 },
            { id: "5-8cm", label: "كبير — 5–8 سم", stock: 0, price: 7000 },
        ] };
        const lookup = (size: string) => {
            const intent = getCatalogIntent("بشكد حجر بركاني أحمر " + size + "؟");
            if (intent.kind !== "search") throw new Error("Expected a catalog search");
            return toAssistantOffer(stone, intent.request);
        };
        expect(lookup("٥–٨ سم")).toBeNull();
        expect(lookup("٣-٥ سم")).toMatchObject({ price: "3851", options: [{ label: "متوسط — 3–5 سم" }] });
    });

    it("matches an exact model and never offers a sibling model even when its code is in the parent name", () => {
        const variants = [{ id: "xy-180", label: "صغير", stock: 3, price: 3000 }, { id: "xy-2835", label: "كبير", stock: 0, price: 5000 }];
        const item = { ...product, name: "فلتر XY-180 / XY-2835", variants };
        expect(toAssistantOffer(item, {query: "فلتر", qualifiers: ["xy-18"]})).toBeNull();
        expect(toAssistantOffer(item, {query: "فلتر", qualifiers: ["xy-2835"]})).toBeNull();
        expect(toAssistantOffer(item, {query: "فلتر", qualifiers: ["xy-180"]})?.options.map(v => v.label)).toEqual(["صغير"]);
    });

    it.each([["أريد سخان بحدود ١٤٬٩٠٠ دينار", "14900"], ["I want a heater under 14,900 IQD", undefined],
        ["أريد سخان بميزانية ٢٠ ألف", "14900"]] as const)("enforces the requested ceiling on the available option: %s", (message, price) => {
        const intent = getCatalogIntent(message);
        if (intent.kind !== "search") throw new Error("Expected a catalog search");
        const found = toAssistantOffer(product, intent.request);
        expect(found?.price).toBe(price);
        if (found) expect(found.options).toHaveLength(1);
    });

    it("preserves exact prices and acknowledges the unanswered part on provider failure", () => {
        const exact = toAssistantOffer(product, { query: "سخان", qualifiers: ["100w"] })!;
        const reply = catalogFallbackReply("كم سعر السخان وهل يناسب حوضي؟", "ar", [exact]);
        expect(reply).toContain("(100 واط) — 14,900 د.ع");
        expect(reply).toContain("ما كدرت أكمّل باقي الجواب");
        expect(catalogFallbackReply("كم سعر السخان؟", "ar", [])).toBeUndefined();
    });
});

describe("care conversations do not become product requests", () => {
    const priorCare = [
        { role: "user" as const, content: "شلون أنظف الحوض؟" },
        { role: "assistant" as const, content: "اسحب الوسخ بصوندة وبدّل جزء من المي." },
    ];
    it.each([
        "عندي حوض 10 لتروبي 4 كولد فش شنو حرارة مناسبة الة",
        "عندي حوض ١٠ لتر وبيه أربع گولد فش، شنو أنسب حرارة إلهم؟",
        "أفضل حرارة لحوض گولد فش صغير؟",
        "عندي فلتر وسخان، أريد درجة حرارة مناسبة للحوض",
        "تنصحني بكم درجة للحوض؟",
        "What is the best temperature for a tank with four goldfish?",
        "Please recommend a temperature for my aquarium",
        "Do I need a heater for goldfish?",
        "ما أريد أشتري سخان، بس شنو الحرارة الزينة؟",
        "هل أحتاج سخان لحوضي؟",
        "لا تعرضلي موازين حرارة، بس جاوب على سؤالي",
    ])("leaves %s to the model without offers", question => {
        expect(getCatalogIntent(question, priorCare).kind).toBe("none");
    });
    it("asks what a price follow-up refers to when the last reply emphasized care instructions", () => {
        expect(getCatalogIntent("بشكد؟", [
            { role: "user", content: "شنو حرارة الحوض المناسبة؟" },
            { role: "assistant", content: "أهم شي **راقب المي**." },
        ]).kind).toBe("clarify");
    });
    it("continues a care discussion about a filter without converting the volume into a shopping request", () => {
        expect(getCatalogIntent("حوضي ١٠ لتر", [
            { role: "user", content: "ليش الفلتر يطلع فقاعات؟" },
            { role: "assistant", content: "شكد حجم الحوض؟" },
        ]).kind).toBe("none");
    });
    it.each(["زين أريد أشتري ميزان حرارة", "بشكد ميزان الحرارة؟", "عندي فلتر بحوضي، بشكد ميزان حرارة؟", "رشحلي ميزان حرارة", "ممكن تعرضلي موازين حرارة؟", "Recommend a thermometer"])("retains the requested device in %s", question => {
        expect(getCatalogIntent(question, priorCare)).toMatchObject({ kind: "search", request: { query: "ميزان حرارة", qualifiers: [] } });
    });
    it("preserves tank size and budget when the customer describes a setup before asking to buy", () => {
        expect(getCatalogIntent("عندي حوض ٦٠ لتر، أريد سخان، بميزانية ٢٠ ألف")).toMatchObject({
            kind: "search", request: { query: "سخان", litres: 60, budget: { iqd: 20000 } },
        });
        expect(getCatalogIntent("ما أريد أشتري سخان، أريد فلتر")).toMatchObject({ kind: "search", request: { query: "فلتر" } });
    });
    it.each([["شنو أنسب هيتر؟", "سخان"], ["أريد حوض أكبر", "حوض"], ["I want a new filter", "فلتر"], ["فلتەرێکم دەوێت", "فلتر"]])("keeps deliberate product recommendations for %s", (question, query) => {
        expect(getCatalogIntent(question, priorCare)).toMatchObject({ kind: "search", request: { query } });
    });
});


it("reads an explicitly stated shopping ceiling independently of a tank size or a product quantity", () => {
    expect(readBudget("أول حوض، عندي ٤٠ ألف وحوض ٤٠ لتر")).toMatchObject({ budget: { iqd: 40000, exclusive: false } });
    expect(readBudget("عندي ٤٠ لتر بميزانية ١٢ ألف")).toMatchObject({ budget: { iqd: 12000, exclusive: false } });
    expect(readBudget("تحت الـ٤٠ ألف")).toMatchObject({ budget: { iqd: 40000, exclusive: true } });
    expect(readBudget("عندي ٢٠ سمچة")).toBeUndefined();
});
