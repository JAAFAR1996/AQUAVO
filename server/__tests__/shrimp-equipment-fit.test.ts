import { describe, expect, it } from "vitest";
import { shrimpCareSources, trustedShrimpCareSources } from "../../shared/shrimp-care-sources.js";
import { reviewedCareFor } from "../services/shrimp-care.js";
import { reviewEquipmentFit } from "../services/shrimp-equipment-fit.js";

const intake = "بوري مدخل الفلتر مدوّر. حتى أختار الواقي الإسفنجي أقيسه من داخل لو من برّه؟";
const guard = "إذا شبكة الحماية أنعم وأغلى، آخذها لو الإسفنجة تكفي للمواليد؟ شلون أنتبه إذا انسد المدخل؟";
const volume = "عندي كيس ميديا ٥٠٠ غرام. يعني حجمه بالضبط نص لتر ويدخل بدرج الفلتر؟";
const thermometer = "هذا الميزان اللي يلزگ عالكزاز، ألصقه برا لو أغمره بالمي؟ هو نفس نوع المسبار الرقمي؟";
const rim = "فراغ الحافة للغطا ٢ سم. شلون أعرف الصندوق يركب؟";
const breeder = "أكو صندوق يتعلّق داخل الحوض للولادات؟";
const user = (content: string) => ({role: "user" as const, content});

describe("reviewed equipment fit and capacity", () => {
    it.each([
        [intake, "", "intake", "قيس القطر الخارجي", "قيس قطر الفتحة من جوّه، لأن الإسفنجة تركب داخل الفتحة."],
        [guard, "", "guard", "بدون فراغات", "اشتري الشبكة لأنّها تضمن حماية كاملة وتمنعهم يطيحون بالفلتر تماماً."],
        [volume, "", "mediaVolume", "الفراغات بينها", "٥٠٠ غرام ما يعني دائماً نص لتر. بس حسب الكثافة عادة تقدر تحط الكيس كامل."],
        [thermometer, "", "thermometer", "كزاز نظيف وجاف", "لازم يكون المسبار مغموس بالمية، مو ملصوق برا."],
        [rim, breeder, "breeder", "بروز أعلى جزء", "حتى يركب لازم ارتفاع الصندوق يكون أقل من هالفراغ، يعني أقل من ٢ سم."],
    ])("reviews a physical decision before showing advice: %s", (question, previous, topic, expected, wrong) => {
        const care = reviewedCareFor(question, previous ? [user(previous)] : [], "ar")!;
        expect(care.equipmentSafety).toBe(topic);
        expect(care.guidance).toContain(expected);
        expect(care.acceptsModelReply?.(wrong)).toBe(false);
        expect(care.acceptsModelReply?.(care.fallbackGuidance!)).toBe(true);
        expect(trustedShrimpCareSources(care.sources).length).toBeGreaterThan(0);
    });
    it.each([
        ["How should I measure the intake for a sponge sleeve?", "Measure the inner diameter of the intake pipe.", "Measure the tube's outside diameter and match it to the sponge's inner diameter."],
        ["Is 500 grams of filter media half a liter?", "500 g is 0.5 L.", "The label states 500 g is 0.5 L for this specific pack."],
        ["شلون أقيس قطر البوري لواقي الإسفنجة؟", "قيس قطر الفتحة من جوه.", "قيس فتحة الإسفنجة من جوه، وقيس البوري من بره."],
        ["Is 250 grams of filter media a quarter liter?", "The entire bag will fit.", "Check the media's label. If its stated volume is 250 ml, compare that with the space available."],
        ["Can a stick-on thermometer go underwater like a probe?", "The stick-on thermometer must be submerged.", "A stick-on strip sits on the outside glass. A separate water-rated probe goes inside."],
    ])("allows verified positive claims without accepting a reversed measurement: %s", (question, bad, good) => {
        const care = reviewEquipmentFit(question, "", "en")!;
        expect(care.acceptsModelReply?.(bad)).toBe(false);
        expect(care.acceptsModelReply?.(good)).toBe(true);
    });
    it.each([
        ["قست البوري وطلع ١٦ ملم. عدكم واقي ينفع وشكد سعره؟", intake],
        ["ميديا ٥٠٠ غرام كم سعرها؟", volume],
        ["عندكم ميزان حرارة لاصق خارجي متوفر؟", thermometer],
        ["شنو سعر صندوق للولادة؟", rim],
        ["حوضي ٨٠ لتر وجرعة المعالج ٥ غرام لكل لتر، شكد آخذ؟", ""],
        ["ميديا كثافتها الحجمية 2 غرام بالمل حسب الشركة. شكد لتر أحتاج؟", ""],
        ["سعر إسفنجة فلتر داخلي بدون بوري؟", ""],
        ["أريد أسوي صندوق خشب للعدة. شلون أثبت الغطا؟", ""],
        ["عندي شقوق جانبية مو بوري. أقيس قطر الواقي؟", intake],
    ])("leaves catalog receipts, known density and different equipment to their own paths: %s", (question, previous) => {
        expect(reviewEquipmentFit(question, previous, "ar")).toBeUndefined();
    });
    it("uses only model/user information that identifies the box or sleeve", () => {
        expect(reviewedCareFor(rim, [{role:"assistant",content:breeder}], "ar")?.equipmentSafety).toBeUndefined();
        expect(reviewEquipmentFit("شلون أقيس قطر البوري؟", "أتكلم عن إسفنجة سحب", "ar")?.sources).toEqual([shrimpCareSources.intakeSleeve]);
    });
});
