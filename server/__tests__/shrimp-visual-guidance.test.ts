import { describe, expect, it } from "vitest";
import { reviewedVisualReply } from "../services/shrimp-visual-guidance.js";
import { shrimpCareSources } from "../../shared/shrimp-care-sources.js";

const rocks = "عندي بحوضي صخرتين، وحدة كبيرة ووحدة صغيرة. وين أحط كل وحدة حتى منظر الحوض يبين أعمق من قدّام؟";
const lighting = "عندي سمچة لونها برتقالي. من أبدّل ضو الحوض من الأبيض للأزرق تبين غامقة.";
const follow = "إذا أصوّر السمچة نفسها بالموبايل تحت هذني اللونين، شنو أثبّت بإعدادات الكاميرا حتى أقارن الصورتين بعدل؟";

describe("reviewed visual guidance", () => {
    it("answers the depth goal from the viewer's side and labels its reference", () => {
        const reply = reviewedVisualReply(rocks, [], "ar");
        expect(reply?.text).toContain("الكبيرة أقرب إلك");
        expect(reply?.text).toContain("والصغيرة وراها");
        expect(reply?.sources).toEqual([shrimpCareSources.depthPerspective]);
    });
    it("uses the preceding customer lighting question for the phone comparison", () => {
        const reply = reviewedVisualReply(follow, [
            { role: "user", content: lighting }, { role: "assistant", content: "تختلف الألوان تحت الضوءين." },
        ], "ar");
        expect(reply?.text).toContain("توازن الأبيض");
        expect(reply?.text).toContain("التعريض بنفس القيم");
        expect(reply?.sources).toEqual([shrimpCareSources.phoneCamera]);
    });
    it("supports standalone settings questions that name the fish and both lights", () => {
        expect(reviewedVisualReply("What settings should I lock on my phone camera to compare photos of my fish under white and blue lights?", [], "en")?.text)
            .toContain("white balance and exposure");
    });
    it.each([
        rocks.replace("من قدّام", "من فوك"),
        rocks + " وشنو الأحسن للمنظر من الجنب؟",
        rocks + " وبشكد الصغيرة؟",
        "شلون أنظف الصخور الكبيرة والصغيرة؟",
        "أريد حوض أعمق من قدام، شكد قياس الكزاز؟",
        follow,
        "أريد أقارن أسعار الموبايلات للتصوير تحت ضو الحوض.",
    ])("leaves unrelated or underspecified prompts to the usual conversation", q => {
        expect(reviewedVisualReply(q, [], "ar")).toBeUndefined();
    });
    it("does not carry lighting across an intervening question or adopt it from an assistant claim", () => {
        expect(reviewedVisualReply(follow, [{ role: "user", content: lighting },
            { role: "user", content: "شنو أفضل أكل؟" }, { role: "assistant", content: lighting }], "ar")).toBeUndefined();
    });
});
