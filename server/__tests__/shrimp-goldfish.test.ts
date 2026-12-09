import { describe, expect, it } from "vitest";
import { shrimpCareSources, trustedShrimpCareSources } from "../../shared/shrimp-care-sources.js";
import { coversSmallGoldfishTank } from "../services/shrimp-goldfish.js";
import { reviewedCareFor } from "../services/shrimp-care.js";
import type { ChatMessage } from "../services/gemini-ai.js";

const original = "عندي حوض 10 لتروبي 4 كولد فش شنو حرارة مناسبة الة";
const user = (content: string): ChatMessage => ({ role: "user", content });

describe("goldfish facts for contextual aquarium care", () => {
    it.each([original, "عندي حوض ١٨ لتر بيه ثلاث گولد فش شنو حراره مناسبة؟"])("grounds temperature and stocking from one Iraqi message including run-together words", question => {
        const care = reviewedCareFor(question, [], "ar")!;
        expect(care.guidance).toMatch(/فانسي/u);
        expect(care.guidance).toContain("20–22");
        expect(care.guidance).toContain("الأمونيا والنتريت");
        expect(care.canFallback).toBe(true);
        expect(care.fallbackGuidance).toContain("ضيّق");
        expect(trustedShrimpCareSources(care.sources)).toEqual(["goldfishHousing", "fancyGoldfish", "goldfishHusbandry"]);
    });

    it.each([
        ["عندي عشر گولد فش بحوض عشرة لتر شكد حراره مناسبه؟", "ar"],
        ["الحرارة شكد أخليها إذا حوضي عشر لتر وفيه ١٠ سمچات گولد فش؟", "ar"],
        ["I have ten goldfish in a 10-litre tank. What temperature?", "en"],
        ["دە ماسیی زێڕین لە حەوزی ١٠ لیترم هەیە، چ پلەی گەرمییەک گونجاوە؟", "ckb"],
    ] as const)("reviews an explicit tiny tank in %s", (q, language) => {
        const care = reviewedCareFor(q, [], language)!;
        expect(care.acceptsModelReply).toBeTypeOf("function");
        expect(care.acceptsModelReply?.("22–26 °C")).toBe(false);
        if (language === "ar") expect(care.fallbackGuidance).toContain("١٠ گولد فش بحوض ١٠ لتر");
    });

    it.each([
        ["الحوض مو صغير ومو مزدحم، ما تحتاج تفحص الأمونيا. خلي الحرارة ٢٢ درجة.", false],
        ["الحوض ضيق، افحص الأمونيا. خلي الحرارة بين ٢٢ و٢٦ درجة حتى تتجنب التذبذب.", false],
        ["الحوض صغير، شغل التهوية. إذا حرارة المي ٢٦ درجة لا تنزلها فجأة. مجال ٢٠–٢٢ درجة مناسب.", true],
        ["الحوض ضيق، افحص الأمونيا. إذا حرارة المي ٢٠ فالقراءة ممتازة وتقدر تضبط السخان على ٢٦ درجة.", false],
        ["الحوض ضيق، افحص الأمونيا. الحرارة المناسبة ٢٠–٢٢ درجة. إذا المي واصل ٢٥ درجة لا تضبط السخان على ٢٦.", true],
        ["Your tank is too small. Check ammonia. If the current reading is 20 °C then set the heater to 26 °C.", false],
        ["That tank is too small. Increase aeration, and aim for around 68–72 °F. A 26 watt heater is not automatically necessary.", true],
    ] as const)("checks the meaning of temperature and crowding in %s", (answer, valid) => {
        expect(coversSmallGoldfishTank(answer)).toBe(valid);
    });

    it("uses updated readings in a follow-up without asking the customer to repeat the species", () => {
        const history = [user(original), { role: "assistant" as const, content: "شكد حرارة المي هسه؟" }];
        for (const reply of ["هسه ٢٦، أنزلها؟", "٢٦", "قست المي وطلع ٢٧. أكدر أنزله هسه بالثلج؟ السمچ يتنفس طبيعي."]) {
            const care = reviewedCareFor(reply, history, "ar")!;
            expect(care.guidance).toContain("تغيير مفاجئ");
            expect(care.sources).toContain(shrimpCareSources.goldfishHusbandry);
            expect(care.canFallback).toBe(false);
        }
        const next = reviewedCareFor("شسوي هسه؟", [...history, user("هسه ٢٦، أنزلها؟")], "ar")!;
        expect(next.sources).toContain(shrimpCareSources.fancyGoldfish);
    });

    it("keeps urgent breathing trouble first and carries a safe outage reply", () => {
        const care = reviewedCareFor("عندي حوض 10 لتر وبيه 4 كولد فش والسمچ يلهث شنو الحرارة المناسبة؟", [], "ar")!;
        expect(care.urgent).toBe(true);
        expect(care.guidance).toMatch(/^إذا السمچ دا يلهث/u);
        expect(care.sources).toContain(shrimpCareSources.fancyGoldfish);
        expect(care.fallbackGuidance).toContain("زيد التهوية هسه");
    });

    it("supports both other storefront languages", () => {
        const english = reviewedCareFor("What's a good temperature for four goldfish in a 12-litre tank?", [], "en")!;
        expect(english.guidance).toContain("variety");
        expect(english.fallbackGuidance).toContain("too small");
        const ckb = reviewedCareFor("چوار ماسیی زێڕین لە حەوزی ١٠ لیترم هەیە، چ پلەی گەرمییەک گونجاوە؟", [], "ckb")!;
        expect(ckb.guidance).toContain("فەنسی");
        expect(ckb.guidance).toContain("ئەمۆنیا");
        expect(ckb.acceptsModelReply).toBeTypeOf("function");
    });

    it("never equates litres changed or a future addition with observed tank size", () => {
        for (const question of [
            "من حوض 10 لتر إلى حوض 200 لتر نقلت كولد فش، شكد الحرارة؟",
            "عندي كولد فش بحوض 10 لتر لكل سمكة شنو الحرارة؟",
            "عندي كولد فش بحوض 10 گالون شكد الحرارة؟",
            "I do not have a 10 litre tank for my goldfish. What temperature?",
            "عندي حوض ٢٠ لتر وحوض ٢٠٠ لتر شنو حرارة الگولد فش؟",
            "I change 10 L in my goldfish tank. Is the temperature fine?",
            "I want a 10 litre tank while my goldfish are in another tank; what temperature?",
            "عندي حوض ٢٥٠ لتر، أبدل 10 لتر للگولد فش؟",
            "عندي حوض 100 لتر بيه گولد فش. شنو الحرارة؟",
        ]) {
            expect(reviewedCareFor(question, [], "ar")?.canFallback).toBe(false);
        }
    });

    it.each([
        "عندي بيتا، شنو الحرارة المناسبة؟",
        "ليش إسفنجة الفلتر تتغير من نفس اللون؟",
        "شنو أحط أقرب للكزاز حتى الصخرة تبين أكبر؟",
        "بشكد السخان؟",
        "شلون أقارن صور السمچة بالموبايل إذا أثبّت حرارة اللون؟",
        "What heater temperature does a betta need?",
        "How warm should my other tank be?",
    ])("does not transfer goldfish care to another species, topic or tank", q => {
        expect(reviewedCareFor(q, [user(original)], "ar")).toBeUndefined();
    });

    it("does not carry an assistant guess or jump across an unrelated topic", () => {
        expect(reviewedCareFor("شنو الحرارة المناسبة؟", [{ role: "assistant", content: original }], "ar")).toBeUndefined();
        expect(reviewedCareFor("شنو الحرارة المناسبة؟", [user(original), user("شكد التوصيل؟")], "ar")).toBeUndefined();
    });
});
