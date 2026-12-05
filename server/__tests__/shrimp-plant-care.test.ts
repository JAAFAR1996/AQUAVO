import { describe, expect, it } from "vitest";
import type { ChatMessage } from "../services/gemini-ai.js";
import { reviewedPlantCare } from "../services/shrimp-plant-care.js";
import { shrimpCareSources } from "../../shared/shrimp-care-sources.js";

const user = (content: string): ChatMessage => ({ role: "user", content });
const original = "عندي أنوبياس نانا مثبّتة بخشبة. نموها بطيء وطلع طحلب على الورق القديم. أخلي الضو أقوى؟";
const correction = "أصحح لك: مو مثبتة بخشبة، دفنت الساق الخضرا الأفقية كلها بالرمل وبقيت الأوراق طالعة. أطلع الساق لو بس أقص الورق؟";
const followup = "هسه طلّعت الساق وربطتها بالخشبة. الخيوط البيض الرفيعة الطالعة منها نازلة بين الحصى. هذي هم لازم أسحبها لو أخليها؟";

describe("Anubias light and planting references", () => {
    it("keeps the references across both corrections and ignores a previous assistant's planting claim", () => {
        const history: ChatMessage[] = [];
        for (const content of [original, correction, followup]) {
            const evidence = reviewedPlantCare(content, history, "ar");
            expect(evidence?.sources).toEqual([shrimpCareSources.anubiasNana, shrimpCareSources.rhizomePlanting]);
            expect(evidence?.guidance).toContain("إضاءة قليلة");
            expect(evidence?.guidance).toContain("فوق الرمل");
            expect(evidence?.guidance).toContain("الجذور الرفيعة ممكن تبقى داخل الحصى");
            expect(evidence?.canFallback).toBe(false);
            history.push(user(content), { role: "assistant", content: "ادفن الساق الأفقية" });
        }
    });

    it("uses the language of the actual question", () => {
        expect(reviewedPlantCare("Which part of my Anubias can go under gravel?", [], "ar")?.guidance).toContain("thin roots");
        expect(reviewedPlantCare("ئەنوبیاس نانا چ ڕووناکییەکی دەوێت؟", [], "ar")?.guidance).toContain("ڕووناکیی کەم");
    });

    it("does not carry a plant across a topic break, a sale or an unconfirmed assistant guess", () => {
        const question = "أخلي الجذور بالحصى؟";
        expect(reviewedPlantCare(question, [user(original), user("شكد التوصيل؟")], "ar")).toBeUndefined();
        expect(reviewedPlantCare("نبتة ثانية عندي، أغطي الساق؟", [user(original)], "ar")).toBeUndefined();
        expect(reviewedPlantCare(question, [{ role: "assistant", content: original }], "ar")).toBeUndefined();
        expect(reviewedPlantCare("شكد سعر أنوبياس مثبّتة بخشبة؟", [], "ar")).toBeUndefined();
    });
});
