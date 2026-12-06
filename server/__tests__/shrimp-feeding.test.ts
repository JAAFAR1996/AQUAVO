import { describe, expect, it } from "vitest";
import { reviewedCareFor } from "../services/shrimp-care.js";
import { reviewedFeeding } from "../services/shrimp-feeding.js";
import { shrimpCareSources, trustedShrimpCareSources } from "../../shared/shrimp-care-sources.js";

describe("verified fish feeding decisions", () => {
    const first = "الأكل يطوف ويفوت بفتحة الفلتر، ذيج الحلقة اللي تعوم تنفع؟";
    it("distinguishes floating food from a correction to rapidly sinking pellets", () => {
        const ring = reviewedCareFor(first, [], "ar");
        expect(ring?.sources).toEqual([shrimpCareSources.feedingRing]);
        expect(ring?.acceptsModelReply?.("تجمع الحلقة الأكل الطافي. ثبّتها بمكان هادئ بعيد عن الفلتر.")).toBe(true);
        expect(ring?.acceptsModelReply?.("ثبت الحلقة حول الفلتر، وجرب مكان هادئ إذا ما نفعت.")).toBe(false);
        expect(ring?.acceptsModelReply?.("اختار حجم يناسب فتحة الفلتر وتثبتها حوالين الفلتر حتى الأكل ما يطوف بعيد.")).toBe(false);
        const sinking = reviewedCareFor("طلع أكلي حبيبات تغطس بسرعة. بعد تفيدني الحلقة؟", [{role: "user", content: first}], "ar");
        expect(sinking?.equipmentSafety).toBe("sinkingRing");
        expect(sinking?.acceptsModelReply?.("الحلقة ما تمسك الحبيبات بعد ما تغطس. جرّب مكان هادئ بعيد عن السحب.")).toBe(true);
        expect(sinking?.acceptsModelReply?.("الحلقة تخلي الحبيبات الغاطسة بمكان هادئ. حطها على حافة الفلتر.")).toBe(false);
        expect(reviewedFeeding("الأكل ما عاد يوصل للفلتر، بعد تحتاج الحلقة؟", first,"ar")?.equipmentSafety).toBe("ringUnneeded");
    });
    it("supports individually measured meals and rejects an optional extra in a short holiday answer", () => {
        const sitter = reviewedCareFor("أسافر من الظهر للصبح والوالد يمر عالحوض. أخليله الوجبة بعلبة؟", [], "ar");
        expect(sitter?.equipmentSafety).toBe("sitter");
        expect(sitter?.acceptsModelReply?.("خلي وجبة واحدة بالكمية المعتادة ووضح للوالد وقتها.")).toBe(true);
        expect(sitter?.acceptsModelReply?.("الوجبة المعتادة تكفي. حضر كمية تكفي يومين أو ثلاثة ببرطمان وخليه يضيفها.")).toBe(false);
        const overnight = reviewedCareFor("مسافر ليلة وحدة، سمچي بالغ وبصحة زينة. أشتري بلوك إجازة؟", [], "ar");
        expect(overnight?.equipmentSafety).toBe("overnight");
        expect(overnight?.acceptsModelReply?.("ما تحتاج بلوك لليلة. إذا تحب تقدر تضيف قطعة صغيرة من البلوك.")).toBe(false);
        expect(overnight?.acceptsModelReply?.("ما تحتاج بلوك إجازة. لا تضيف قطعة من البلوك ولا أكلاً زائداً.")).toBe(true);
        expect(trustedShrimpCareSources(overnight?.sources)).toEqual(["holidayFeeding"]);
    });
    it("keeps current purchases, other fish species and aquarium emergencies in their normal routes", () => {
        expect(reviewedFeeding("عندكم حلقة إطعام وشكد سعرها؟", first,"ar")).toBeUndefined();
        expect(reviewedFeeding("هل الحلقة الذهبية تناسبني؟","","ar")).toBeUndefined();
        expect(reviewedFeeding("Small tetras cannot swallow my pellets; what should I feed?","","en")?.equipmentSafety).toBe("smallMouth");
        expect(reviewedFeeding("What should I feed my large catfish?","","en")).toBeUndefined();
        expect(reviewedCareFor("السمچ يلهث باستمرار، والأكل طافي بالحلقة.", [],"ar")?.urgent).toBe(true);
    });
});
