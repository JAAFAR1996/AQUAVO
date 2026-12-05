import { describe, expect, it } from "vitest";
import { filterMediaFallback } from "../services/shrimp-replies.js";

describe("Arabic filter media fallback", () => {
    const question = "شنو وظيفة إسفنجة الفلتر وشنو وظيفة حلقات السيراميك بالحوض؟ اشرحلي الفرق بجملتين.";
    it.each([question, "شنو الفرق بين حلقات السيراميك والإسفنج؟", "ما الفرق بين الإسفنجة وحلقات السيراميك؟"])(
        "explains both roles in two sentences for %s", text => {
            const answer = filterMediaFallback(text, "ar");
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
        expect(filterMediaFallback(text, "ar")).toBeUndefined();
    });
    it("does not use the Arabic fallback for another locale", () => {
        expect(filterMediaFallback(question, "ckb")).toBeUndefined();
        expect(filterMediaFallback(question, "en")).toBeUndefined();
    });
});
