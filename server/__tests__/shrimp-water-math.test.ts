import { describe, expect, it } from "vitest";
import { calculateWaterChange as calc, waterChangeMathReply } from "../services/shrimp-water-math.js";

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
