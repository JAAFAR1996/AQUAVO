import { describe, expect, it } from "vitest";
import { reviewedCareFor } from "../services/shrimp-care.js";

describe("fry nursery materials and low-energy planted tank shopping", () => {
    const box = "أكو صندوق داخل الحوض للولادات؟ شنو الفرق بين الشبك والبلاستك المثقب؟";
    const plants = [
        "أريد أحط أنوبيا وجافا فيرن. يحتاجن CO2؟",
        "مضخة هوا نفس جهاز CO2؟",
        "إذا أخذت الناشر وحده ينتج الغاز؟",
    ].map(content => ({ role: "user" as const, content }));
    const buying = "إذا أبقى على النباتين بدون أسطوانة، عندي ضوء بمؤقت. شنو فعلاً أحتاج أشتري هسه؟";

    it("lets the model explain a properly supported nursery comparison", () => {
        const facts = reviewedCareFor(box, [], "ar");
        expect(facts?.equipmentSafety).toBe("breederMaterials");
        expect(facts?.acceptsModelReply?.("الشبك نسيج والبلاستك صلب. قارن الفتحات بأصغر فرخ وحامل الصندوق بحافة الحوض.")).toBe(true);
        expect(facts?.acceptsModelReply?.("الشبك (كزاز) والثاني بوري، بس انتبه للفتحات والحامل.")).toBe(false);
        expect(facts?.acceptsModelReply?.("البلاستك فتحاته أصغر دائماً، قارن الحامل والفتحات.")).toBe(false);
        expect(facts?.acceptsModelReply?.("إذا أقل من ١ سم اختار البلاستك. قارن الفتحات والحامل.")).toBe(false);
    });
    it("uses only the buyer's known plant pair over related equipment follow-ups", () => {
        const facts = reviewedCareFor(buying, plants, "ar");
        expect(facts?.equipmentSafety).toBe("rhizomeEquipment");
        expect(facts?.acceptsModelReply?.("الضو اللي عندك يكفي إذا مناسب. ما تحتاج أسطوانة أو أقراص جذور، ثبت النباتات على خشبة.")).toBe(true);
        expect(facts?.acceptsModelReply?.("ما تحتاج أسطوانة. فلورش إكسيل يعطيك النيتروجين والحديد وأقراص الجذور لازم.")).toBe(false);
        expect(facts?.acceptsModelReply?.("ما تحتاج أسطوانة. فلورش إكسيل ما يوفر نيتروجين أو حديد.")).toBe(true);
        expect(facts?.acceptsModelReply?.("ما تحتاج أسطوانة. لازم تشتري أقراص جذور للنباتين.")).toBe(false);
        expect(reviewedCareFor(buying, [{role:"assistant",content:plants[0].content}], "ar")?.equipmentSafety).not.toBe("rhizomeEquipment");
        expect(reviewedCareFor(buying, [...plants,{role:"user",content:"غيّرت رأيي، أريد أسوي حوض مارين."}], "ar")?.equipmentSafety).not.toBe("rhizomeEquipment");
    });
    it("keeps named product prices and unrelated mesh on their normal paths", () => {
        for (const q of ["شكد سعر صندوق بلاستك مثقب للولادات مقارنة بالشبك؟", "What is the price of Flourish Excel for my Anubias and Java fern?", "عندي بوري بلاستك وشبك صيد للفلتر، شنو الفرق؟"]) {
            expect(reviewedCareFor(q, plants, "ar")?.equipmentSafety).toBeUndefined();
        }
    });
});

describe("cleaning equipment choices", () => {
    const q = "أريد شي يشيل الخضار اللاصق على جدار الحوض وشي يسحب الوسخ من القاع. نفس القطعة تسوي الاثنين لو أحتاج قطعتين؟";
    it("retains a valid two-function answer and rejects substituting a current pump for a siphon", () => {
        const rule = reviewedCareFor(q, [], "ar");
        expect(rule?.equipmentSafety).toBe("wallAndSubstrateCleaning");
        expect(rule?.acceptsModelReply?.("للجدار ليفة تناسب المادة. للقاع صوندة تسحب الفضلات لدلو.")).toBe(true);
        expect(rule?.acceptsModelReply?.("Use an algae pad on the glass, then a gravel vacuum for the substrate; a circulation pump alone cannot remove debris.")).toBe(true);
        expect(rule?.acceptsModelReply?.("مكشطة للزجاج، وسيفون أو باور هيد يسحب الوسخ من القاع.")).toBe(false);
        expect(rule?.acceptsModelReply?.("مكشطة للطحالب وباور هيد يشفط الفضلات.")).toBe(false);
    });
    it("leaves named product availability and single-tool shopping on their existing path", () => {
        expect(reviewedCareFor("شكد سعر سيفون تنظيف الحصى 1.7 متر؟", [], "ar")?.equipmentSafety).toBeUndefined();
        expect(reviewedCareFor("Which brush removes algae from acrylic aquarium walls?", [], "en")?.equipmentSafety).toBeUndefined();
    });
});
