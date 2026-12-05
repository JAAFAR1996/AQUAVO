import { describe, expect, it } from "vitest";
import { filterMediaDefinition } from "../services/shrimp-replies.js";

describe("Arabic filter media definition", () => {
    const question = "شنو وظيفة إسفنجة الفلتر وشنو وظيفة حلقات السيراميك بالحوض؟ اشرحلي الفرق بجملتين.";
    it.each([question, "شنو الفرق بين حلقات السيراميك والإسفنج؟", "ما الفرق بين الإسفنجة وحلقات السيراميك؟"])(
        "explains both roles in two sentences for %s", text => {
            const answer = filterMediaDefinition(text, "ar");
            expect(answer?.split(".").filter(sentence => sentence.trim())).toHaveLength(2);
            expect(answer).toContain("الوسخ العالق");
            expect(answer).toContain("بكتيريا نافعة");
            expect(answer).toContain("الأمونيا إلى نتريت وبعدين إلى نترات");
        },
    );
    it.each([
        "شنو الفرق بالسعر بين الإسفنج وحلقات السيراميك؟",
        "شنو الفرق بين الإسفنج وحلقات السيراميك؟ عدكم متوفر؟",
        "شلون أنظف إسفنجة الفلتر وحلقات السيراميك؟",
        "شنو الفرق بين الإسفنجة وحلقات السيراميك؟ سمچتي تلهث",
        "شنو الفرق بين الإسفنجة والإسفنجة؟",
    ])("leaves other intents and mixed questions untouched: %s", text => {
        expect(filterMediaDefinition(text, "ar")).toBeUndefined();
    });
    it("does not use the Arabic definition for another locale", () => {
        expect(filterMediaDefinition(question, "ckb")).toBeUndefined();
        expect(filterMediaDefinition(question, "en")).toBeUndefined();
    });
});
