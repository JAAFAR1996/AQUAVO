import { describe, expect, it } from "vitest";
import { toAssistantOffer } from "../services/assistant-catalog.js";
import { exactOptionQuote, renderShoppingReply } from "../services/shrimp-shopping-reply.js";

const product = { id:"p", name:"ميزان حرارة رقمي", slug:"thermo", currency:"IQD", stock:3, price:"7000", hasVariants:false } as Parameters<typeof toAssistantOffer>[0];
const offer = toAssistantOffer(product, {query:"ميزان حرارة"})!;
describe("storefront quote rendering", () => {
    it("renders only the product/option the model actually recommends, in the order mentioned", () => {
        const other = { ...offer, id:"other", name:"ميزان حرارة آخر" };
        const result = renderShoppingReply("أرشح [[item:2/1]] لأنك تريد تقيس بس.", [offer, other], "ar")!;
        expect(result.products.map(p=>p.id)).toEqual(["other"]);
        expect(result.text).toContain("7,000"); expect(result.text).not.toContain("[[");
        expect(renderShoppingReply("اللي عندك يكفي.", [offer],"ar")?.products).toEqual([]);
    });
    it.each(["هذي متوفرة بـ٥٬٨٠٠ د.ع", "| الصنف | السعر (د.ع) |\n| ضوء 12w | 5800 |",
        "The total is 40,000 IQD", "إجمالي السعر: ١٢ ألف", "[[item:2]]", "[[item:1/14]]"])("rejects an unverified quote or unresolved SKU: %s", draft=>{
        expect(renderShoppingReply(draft,[offer],"ar")).toBeUndefined();
    });
    it("preserves general advice with non-monetary quantities",()=>{
        expect(renderShoppingReply("لحوض ٤٠ لتر خلّي السخان حسب نوع السمچ.", [], "ar")?.text).toContain("٤٠ لتر");
    });
});

describe("verified size selection", () => {
    const size = { query: "سيفون", measurements: ["1.5m"] };
    const selected = {
        ...offer,
        name: "سيفون",
        hasVariants: true,
        price: "6250",
        maxPrice: 6250,
        options: [{ ...offer.options[0], label: "1.5 متر (مقوى)", price: 6250 }],
    };

    it("quotes the selected size from its published option after a correction", () => {
        const text = exactOptionQuote("أني أريد طول متر ونص تحديداً، إذا سعره ما مبين لا تعطيني سعر الأطول. تگدر تتأكد من توفره؟", "ar", size, [selected]);
        expect(text).toContain("1.5 متر (مقوى)");
        expect(text).toContain("6,250");
        expect(text).toContain("متوفر");
        expect(exactOptionQuote("Can you verify the price of the 1.5m option?", "en", size, [selected])).toContain("6,250");
    });
    it("does not infer that a longer option must cost more", () => {
        const text = exactOptionQuote("الأطول هو الأغلى؟ شكد سعر ١٫٥ وحده؟", "ar", size, [selected]);
        expect(text).toContain("كل واحد");
        expect(text).toContain("6,250");
    });
    it("requires a unique available variant with size evidence on the variant itself", () => {
        const q = "سعر 1.5 متر؟";
        expect(exactOptionQuote(q, "ar", size, [])).toBeUndefined();
        expect(exactOptionQuote(q, "ar", size, [selected, selected])).toBeUndefined();
        expect(exactOptionQuote(q, "ar", size, [{ ...selected, options: [...selected.options, ...selected.options] }])).toBeUndefined();
        expect(exactOptionQuote(q, "ar", size, [{ ...selected, name: "سيفون 1.5 متر", options: [{ ...selected.options[0], label: "ازرق" }] }])).toBeUndefined();
        expect(exactOptionQuote(q, "ar", size, [{ ...selected, options: [{ ...selected.options[0], stock: 0 }] }])).toBeUndefined();
        expect(exactOptionQuote(q, "ar", { ...size, measurements: ["5m"] }, [selected])).toBeUndefined();
    });
    it.each([
        "شكد سعر ٣ قطع من قياس 1.5 متر؟",
        "أريد قطعتين من السيفون 1.5 متر، شكد سعرهن؟",
        "أريد الصوندة 1.5 متر وفلتر، شكد؟",
        "أريد 1.5 متر شكد سعره ويا التوصيل؟",
        "شلون استخدم صوندة 1.5 متر؟",
        "نظفلي الحوض، لا تعرض سعر 1.5 متر",
        "What is the price of the 1.5m one and a pump?",
        "Please check the price including shipping for 1.5m",
    ])("leaves another action or quantity for the conversation: %s", q => {
        expect(exactOptionQuote(q, "ar", size, [selected])).toBeUndefined();
    });
});
