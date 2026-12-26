import { describe, expect, it } from "vitest";
import { reviewedCareFor } from "../services/shrimp-care.js";

describe("reviewed aquarium care", () => {
    it.each([
        ["ليش المي بالحوض الجديد يصير عكر بعد يومين؟", "ممكن", "الأمونيا والنتريت"],
        ["المي بالحوض صار عكر وأخضر", "طحالب", "الأمونيا والنتريت"],
        ["The water in my new tank looks milky", "can be a bacterial bloom", "ammonia and nitrite"],
        ["ئاوی حەوزەکەم لێڵ بووە", "ئەمۆنیا", "نایترایت"],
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
    const outageHistory = [{ role: "user" as const, content:
        "بحوضي العذب انطفت الكهربا ثمان ساعات. ميديا السامب ظلت مغمورة بس المضخة واقفة. أكدر أعرف من الوقت إذا راحت البكتيريا؟" }];

    it("does not use a time limit or one test result to declare loss of the biofilter", () => {
        const care = reviewedCareFor(outageHistory[0].content, [], "ar");
        expect(care?.guidance).toContain("قراءة وحدة ما تشخّص السبب");
        expect(care?.urgent).toBe(false);
    });

    it.each([
        ["رجعت الكهربا هسه، ماكو ريحة والسمچ ما دا يلهث. أبدّل الميديا لو شنو أراقب اليوم؟", "خلّي الميديا الناضجة", "الأمونيا والنتريت"],
        ["رجعت هسه، شنو أراقب اليوم؟", "خلّي الميديا الناضجة", "القراءة وحدها"],
        ["The power is back. No fish are gasping. Do I need to replace my filter media?", "Keep the established media", "test"],
    ])("retrieves after-outage evidence for the customer's current observation: %s", (question, keep, test) => {
        const care = reviewedCareFor(question, outageHistory, "en");
        expect(care?.urgent).toBe(false);
        expect(care?.guidance).toContain(keep);
        expect(care?.guidance.toLowerCase()).toContain(test);
    });

    it.each([
        ["بحوضي أغلب السمچ ما يلهث، بس وحدة من اليوم تلهث على سطح المي. شسوي؟", "من نفس الحوض", "مي الحنفية غير المعالج"],
        ["بحوضي سمچة تلهث بس البقية ما تلهث", "من نفس الحوض", "مي الحنفية غير المعالج"],
        ["هسه تغيّر الوضع: السمچ كله يصعد للسطح ويفتح حلگه بسرعة. شنو أول خطوة قبل لا يوصلني فحص المي؟", "من نفس الحوض", "مي الحنفية غير المعالج"],
        ["Most of my fish aren't gasping but one fish is gasping at the surface.", "from the same tank", "untreated tap water"],
        ["One fish is gasping this morning, although the others are not gasping.", "from the same tank", "untreated tap water"],
    ])("does not let another fish's normal breathing suppress a real symptom: %s", (question, aeration, tapWater) => {
        const care = reviewedCareFor(question, outageHistory, "ar");
        expect(care?.urgent).toBe(true);
        expect(care?.guidance).toContain(aeration);
        expect(care?.guidance).toContain(tapWater);
    });

    it.each([
        "ماكو سمچة تلهث، بس الماي عادي بحوضي",
        "كل السمچ بالحوض ما دا يلهث",
        "The fish aren’t gasping. The water in the aquarium is clear.",
        "No fish are gasping at the surface.",
        "None of my fish are gasping; I'm only asking about my filter.",
        "سمچتي كانت تلهث، هسه تتنفس طبيعي",
        "My fish was gasping earlier but is now breathing normally.",
        "The power is back on at my office.",
    ])("does not introduce an unreported emergency: %s", question => {
        expect(reviewedCareFor(question, [], "ar")).toBeUndefined();
    });

    it.each([
        ["عندي حوضين، الأول فلتره يشتغل والثاني فلتره طافي. شسوي للثاني هسه؟", "بالحوض اللي فلتره متوقف"],
        ["الفلتر ما دا يشتغل. شنو أول شي أسوي؟", "بالحوض اللي فلتره متوقف"],
        ["فلتەرەکە کار ناکات، چی بکەم؟", "فلتەرەکەی کار ناکات"],
        ["My second tank's filter is off. What do I check?", "In the tank whose filter has stopped"],
        ["My second tank's filter has stopped, but the other tank is running. What should I do?", "In the tank whose filter has stopped"],
    ])("targets the tank with a stopped filter without assuming a power cut: %s", (question, expected) => {
        const care = reviewedCareFor(question, [], "ar");
        expect(care?.guidance).toContain(expected);
        expect(care?.guidance).not.toMatch(/الكهرباء بعدها مقطوعة|during a power cut/u);
    });

    it.each([
        "فلتر الحوض طافي فوق سطح الماء بس يشتغل، شلون أثبته؟",
        "الفلتر يشتغل لكنه يطفو فوق المي",
        "My aquarium filter is running but floating at the surface.",
        "الفلتر طافي، شنو تقصد؟",
    ])("does not treat a floating or ambiguous filter as an outage: %s", question => {
        expect(reviewedCareFor(question, [], "ar")).toBeUndefined();
    });

});
