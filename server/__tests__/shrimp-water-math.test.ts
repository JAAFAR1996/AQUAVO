import { describe, expect, it } from "vitest";
import { calculateWaterChange as calc, conditionerLabelMath, waterChangeMathReply } from "../services/shrimp-water-math.js";

const user = (content: string) => ({ role: "user", content });
const en = "My tank holds 90 litres of water. I plan to replace one fifth. How much water is that?";
const ckb = "حەوزەکەم ٨٠ لیتری ئاو دەگرێت. ئەگەر چارەکێکی بگۆڕم، چەند لیتر دەبێت؟";
describe("explicit water-change arithmetic", () => {
    it("calculates a requested portion even when the guess in the correction is wrong", () => {
        expect(calc(en)?.changeLitres).toBe(18);
        expect(calc("Correction: the actual water volume is 72 litres. One fifth of that is 18 litres, right? Give me the amount in one sentence.", [user(en)]))
            .toMatchObject({ waterLitres: 72, numerator: 1, denominator: 5, changeLitres: 14.4 });
    });
    it("uses both Sorani quantities, answering the requested proportion", () => {
        expect(calc(ckb)?.changeLitres).toBe(20);
        const result = calc("ببورە، هەڵەم کرد. بڕی ڕاستەقینەی ئاوەکە ٦٠ لیترە. ئێستا چارەکەکەی چەندە؟ بە یەک ڕستە وەڵام بدەوە.", [user(ckb)]);
        expect(result?.changeLitres).toBe(15);
        expect(waterChangeMathReply(result!, "ckb")).toBe("60 × (1/4) = 15 لیتر.");
    });
    it.each([
        ["حوضي بيه ٨٠ لتر مي. أغير ثلثين المي، شكد أسحب؟", 53.333],
        ["My tank holds 80 litres. How much is a three-quarter water change?", 60],
        ["My tank holds 75 litres. I plan to replace two thirds of the water. How many litres?", 50],
        ["حەوزەکەم ٨٠ لیتری ئاو دەگرێت. ئەگەر سێ چارەک بگۆڕم، چەند لیتر دەبێت؟", 60],
        ["حوضي بيه ٧٥ لتر مي. إذا أبدل خُمس المي شكد أسحب؟", 15],
        ["حجم المي الفعلي ٤٣٫٥ لتر. إذا أغير ٢٠٪ شكد يطلع؟", 8.7],
        ["My aquarium contains 62 liters. How much water do I remove for a 15 percent change?", 9.3],
        ["My tank holds 81 L. I will replace 2/9. How many litres is that?", 18],
        ["My tank holds 60 litres. How much do I change for ¼?", 15],
        ["My tank holds 60 litres. I will replace 1.5/10. How much water is that?", 9],
    ])("uses the actual input in %s", (q, expected) => expect(calc(String(q))?.changeLitres).toBe(expected));
    it("preserves an explicitly unchanged percentage only from the latest relevant user question", () => {
        expect(calc("Correction: actual water volume is 60 litres. Same fraction, how much?", [user(en)])?.changeLitres).toBe(12);
        expect(calc("Same fraction, how much?", [user(en), user("What filter do you sell?")])).toBeUndefined();
    });
    it.each([
        "حوضي بيه ٨٠ لتر مي، البارحة بدلت ٢٠٪، اليوم شكد أبدل؟",
        "حوضي بيه ٨٠ لتر مي، ما أريد أبدل ربع المي. شكد أسحب حتى أسوي صيانة؟",
        "My tank holds 80 litres. How much water do I change to lower pH by 10%?",
        "My tank holds 80 litres. My filter display reads 20%. How much water should I change?",
        "My tank holds 80 litres. My friend can replace 20%. How much should I change today?",
        "My tank holds 80 litres. I usually replace a quarter. How much should I change today?",
        "حوضي بيه ٨٠ لتر مي. جنت أغير ربع المي. هسه شكد أبدل؟",
        "My tank holds 80 litres. Yesterday I did a three-quarter water change. How much water do I change today?",
        "My tank holds 80 litres. I don't want to replace a quarter. How much water should I change?",
        "حەوزەکەم ٨٠ لیتری ئاو دەگرێت. دوێنێ چارەکێکی گۆڕیم، ئەمڕۆ چەند بگۆڕم؟",
        "حەوزەکەم ٨٠ لیتری ئاو دەگرێت. نامەوێت چارەک بگۆڕم. چەند لیتر دەبێت؟",
        "My tank holds 80 litres. How much medicine should I use if I change one quarter?",
        "My tank holds 80 litres. How much water should I change for a sick fish?",
        "My tank holds 80 litres. How much water for a change?",
        "حجم المي ٨٠ لتر. إذا أبدل ٢٠٪ لو ٣٠٪، شكد أسحب؟",
        "My tank holds 80 litres. How much do I remove to replace 120%?",
        "My tank holds 80 litres. How much is a -10% change?",
        "My tank holds 80 litres. Maybe 60. I want a 20% change; how much?",
        "My tank holds 80 litres. How much is left after I replace a quarter?",
        "My tank holds 80 litres. How much must I remove for a quarter of a litre change?",
        "My tank holds 80 litres. How much do I change if I replace 20% twice?",
        "My tank holds 80 litres. Is a half change safe? How much water do I need?",
        "My tank holds 80 litres. How much water to replace for 2,5%?",
        "My tank holds 80 litres. How much is a half percent water change?",
        "My tank holds 80 litres. What amount do I change for the other tank if I want a quarter?",
        "My tank holds 80 litres without gravel. With the gravel fitted how much do I remove for 20%?",
        "I bought an 80 L aquarium. How many litres do I change to replace 20%?",
        "My tank holds 80 litres or 60 litres. How much do I change for 20%?",
        "My tank holds 80 litres, but now it contains 60 litres. How much do I change for 20%?",
        "My tank holds 18 gallons. How much water should I change for 20%?",
        "My tank holds 80 litres. How much to change for 1/0?",
        "حوضي فيه سمچ وحصى. أبدل الربع؟",
        "My tank holds 80 litres. How much does water conditioner cost when changing one quarter?",
    ])("leaves unclear or non-arithmetic requests to the model: %s", q => expect(calc(q)).toBeUndefined());
});

describe("conditioner label arithmetic", () => {
    const label = "عندي عبوة بعد ما منتهية، مكتوب عليها تزيل الكلور والكلورامين، ٥ مل لكل ٤٠ لتر مي جديد. شكد أستعمل للتبديلة؟ وبعد أحتاج أشتري غيرها؟";
    const history = (content: string) => [{ role: "user", content }, { role: "assistant", content: "أقترح ٢٥ لتر مي جديد" }];
    it("uses the replacement water from the customer across an unanswered turn and credits a suitable owned bottle", () => {
        const result = conditionerLabelMath(label, history("حوضي ٦٠ لتر بس كل تبديلة أضيف ١٥ لتر مي جديد. ميزانيتي ١٥ ألف."));
        expect(result).toMatchObject({ ml: 1.875, newLitres: 15 });
        expect(result?.answer).toContain("العبوة اللي عندك تكفي");
    });
    it("reads an unambiguous corrected volume and a different dilution including decimals", () => {
        expect(conditionerLabelMath(label.replace("٥ مل", "٢٫٥ مل") + " هالمرة ٨ لتر مي جديد.", history("كان ١٥ لتر مي جديد."))?.ml).toBe(0.5);
    });
    it.each(["حوضي ٦٠ لتر", "يمكن أضيف ١٥ لتر مي جديد", "أبدل بين ١٠ و٢٠ لتر مي جديد", "عندي حوضين واحد أضيفله ١٠ لتر مي جديد والثاني ١٥ لتر مي جديد"])("requires a definite amount of new water from the owner: %s", previous => {
        expect(conditionerLabelMath(label, history(previous))).toBeUndefined();
    });
    it("declines medicine, competing directions and tank-volume labels", () => {
        for (const q of [label + " ودواء؟", label + " أو ٦ مل لكل ٤٠ لتر مي جديد؟", label.replace("مي جديد", "من حجم الحوض الكامل")]) {
            expect(conditionerLabelMath(q, history("أضيف ١٠ لتر مي جديد"))).toBeUndefined();
        }
    });
});
