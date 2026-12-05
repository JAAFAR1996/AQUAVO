import { describe, expect, it } from "vitest";
import { reviewedCareFor } from "../services/shrimp-care.js";

describe("reviewed aquarium care", () => {
    it.each([
        ["ليش المي بالحوض الجديد يصير عكر بعد يومين؟", "ممكن", "الأمونيا والنتريت"],
        ["المي بالحوض صار عكر وأخضر", "طحالب", "الأمونيا والنتريت"],
        ["The water in my new tank looks milky", "can be a bacterial bloom", "ammonia and nitrite"],
        ["ئاوی حەوزەکەم لێڵ بووە", "ئەمۆنیا", "نیتریت"],
        ["أكو سمچ ميت وماي الحوض عكر", "نفوق", "طبيب بيطري"],
        ["رشيت مبيد بالحوض، بشكد الكاربون؟", "مصدر التلوث", "طبيب بيطري"],
        ["سمچي يصعد فوگ السطح ويفتح حلكه بسرعة", "التهوية", "النتريت"],
        ["المي بحوضي مغوش بعد يومين من التعبية", "ممكن", "الأمونيا والنتريت"],
        ["سمچي دا يلهث بسطح الحوض", "زيد التهوية هسه", "طبيب بيطري"],
        ["My fish are gasping and the tank is cloudy", "increase aeration now", "aquatic veterinarian"],
        ["طفت الكهرباء عن فلتر الحوض ٨ ساعات", "أوكسجين", "عدد الساعات وحده"],
        ["Power cut for eight hours with submerged filter media", "duration alone", "monitor"],
    ])("matches explicit care context in the language of the question", (question, first, second) => {
        const result = reviewedCareFor(question, [], "ar");
        expect(result?.guidance).toContain(first);
        expect(result?.guidance).toContain(second);
        expect(result?.sources.every(url => url.startsWith("https://"))).toBe(true);
    });
    it.each([
        "The glass looks cloudy on my fish tank",
        "One of my fish has a cloudy eye",
        "Tomorrow's sky looks cloudy",
        "السمچ ما يلهث بالسطح",
        "ما رشيت مبيد بالحوض",
        "ماكو سمچ ميت بالحوض",
        "انقطع بوري الفلتر",
        "إذا الكهرباء بعدها ما طفت، أكدر أخلي الميديا بالسامب؟",
        "The submerged filter is new",
    ])("leaves unrelated or more specific cases with the model", question => {
        expect(reviewedCareFor(question, [], "en")).toBeUndefined();
    });
    it("marks gasping and credible exposure as urgent, not ordinary hazy water", () => {
        expect(reviewedCareFor("السمچ هسه يلهث بشكد المضخة؟", [], "ar")?.urgent).toBe(true);
        expect(reviewedCareFor("طاح مبيد بالحوض، شكد سعر الكاربون؟", [], "ar")?.urgent).toBe(true);
        expect(reviewedCareFor("المي بحوضي مغوش", [], "ar")?.urgent).toBe(false);
    });
    it("uses submerged media detail only when following a power outage", () => {
        const question = "الفلتر هو سامب ومغطى بالمي";
        expect(reviewedCareFor(question, [], "ar")).toBeUndefined();
        const previous = [{ role: "user" as const, content: "طفت الكهرباء ٨ ساعات على فلتر الحوض" }];
        expect(reviewedCareFor(question, previous, "ar")?.guidance).toContain("مغمورة");
        expect(reviewedCareFor("بشكد السخان؟", previous, "ar")).toBeUndefined();
    });
});
