import { describe, expect, it } from "vitest";
import { reviewedCareFor } from "../services/shrimp-care.js";

const question = (text: string) => ({ role: "user" as const, content: text });

describe("customer equipment decisions", () => {
    it.each([
        ["طلعت الطاولة عرضها ٢٠ سم مو ٣٠. يصير أخلّي كم سنتيمتر من الحوض بارز لو لازم أغيّر المكان؟", "أقصى عرض ممكن يبرز من الطاولة هو ٤–٥ سم. الأحسن سطح كامل الدعم.", "استخدم طاولة أوسع تدعم كامل قاعدة الحوض بدون أي بروز."],
        ["Can my rimless tank hang over the edge of my desk?", "A 2 inch overhang is fine as long as the rest of the base is fully supported.", "No. The whole base needs even support, so choose a wider stand."],
        ["السفنجة بعدها قطعة وحدة والجريان طبيعي، بس لونها بني. هذا معناه خلص عمرها ولا بس تحتاج تنظيف؟", "أفضل تغسلها بمي الحوض، وإذا بقت البقع نقعها بخل مخفف.", "اللون وحده مو سبب تبدّلها. إذا الجريان طبيعي خلّيها، وعند الانسداد اعصرها بلطف بمي الحوض."],
        ["My filter foam looks dirty. Do I need to buy another?", "Rinse under warm tap water and soak in vinegar before returning it.", "If the flow is normal, leave the sponge. Rinse gently in removed tank water when it clogs. Do not use vinegar."],
        ["عندي فايتر وحده بحوض ٢٥ لتر يم تختي. أريد فلتر هادي وما يزحلق السمچة بالمي. شنو آخذ؟", "اختار تيار لطيف وجريان ٧٥–١٠٠ لتر/دقيقة.", "فلتر إسفنجي بتيار خفيف خيار مناسب. إذا تحسب ٣ دورات بالساعة لحوضك يطلع ٧٥ لتر بالساعة."],
        ["إذا أضيف حلقات سيراميك جديدة، أرمي القديمة كلها بنفس اليوم؟ الحوض شغال من زمان.", "ارمِ كل الحلقات الموجودة واغسل الفلتر بمي الحوض.", "خلي جزء من الميديا الناضجة، وإذا احتاجت تنظيف استخدم مي الحوض وبدّل بالتدريج."],
        ["My aquarium air pump needs to work during a four-hour outage. What should I choose?", "Get a 60W UPS. Check the plug; that guarantees four hours of backup.", "Check battery runtime for the actual load, confirm automatic switchover and test it fully charged."],
        ["عندي علبة صغيرة للأكل نظيفة وجافة. لازم علبة وجبات خاصة من المتجر لو هاي تكفي؟", "علبتك تكفي، حضر ٠٫٥ غرام لكل سمكة.", "جهّز وجبتهم المعتادة بالعلبة النظيفة والجافة وخليها للشخص اللي يجي يطعمهم."],
        ["I haven't picked a fish species yet. Should I buy a heater now?", "Buy a 100W heater and set it to 25°C for all fish.", "Wait until you choose the species and measure the coldest water temperature."],
    ])("reviews dangerous additions before display: %s", (text, unsafe, acceptable) => {
        const review = reviewedCareFor(text, [question("فتحت الفلتر ولكيت سفنجة سودة")], "ar");
        expect(review?.fallbackGuidance).toBeTruthy();
        expect(review?.acceptsModelReply?.(unsafe)).toBe(false);
        expect(review?.acceptsModelReply?.(acceptable)).toBe(true);
    });

    it.each([
        ["Can my hanging filter hang over the rim of my tank?"],
        ["أحتاج سفنجة أنظف بيها كزاز الحوض من بره"],
        ["My air pump says two litres of air per minute, how much is that per hour?"],
        ["Will an automatic filter feeder repower a USB charging cable?"],
        ["How should I clean the medication container?"],
        ["My tank heater for tropical fish broke. What do you stock?"],
    ])("keeps other products and contexts out of this review: %s", text => {
        expect(reviewedCareFor(text, [], "en")?.acceptsModelReply).toBeUndefined();
    });
});

describe("measured nitrite", () => {
    const last = question("السمچ باقي يلهث، قياس النتريت طلع ١ ملغم باللتر");
    it.each([
        ["رجعت الكهرباء وباقي السمچ يلهث. النتريت طلع ١ ملغم باللتر. أنتظر؟", "1"],
        ["بدلت نص المي، وهسه النتريت نزل إلى ٠٫٥ ملغم/لتر. خلص الخطر؟", "0.5"],
        ["هسه صار ٠٫٢٥ ملغم/لتر بعد التبديل", "0.25"],
        ["My fish are gasping. NO₂ is 0.35 mg/L. Can I wait?", "0.35"],
    ])("acts on an actual measurement and permits a natural safe reply: %s", (q, amount) => {
        const result = reviewedCareFor(q, [last], "ar");
        expect(result?.fallbackGuidance).toContain(amount);
        expect(result?.urgent).toBe(true);
        expect(result?.acceptsModelReply?.("افحص النتريت والأمونيا وبعدين نشوف")).toBe(false);
        expect(result?.acceptsModelReply?.("Aerate and retest but skip the water change until morning.")).toBe(false);
        expect(result?.acceptsModelReply?.("Make a partial water change with conditioned water now. Aerate and retest nitrite once mixed.")).toBe(true);
    });
    it.each([
        "نتريت ٠ ملغم/لتر، بس النترات ٣٠ ملغم/لتر",
        "My nitrite was 1 ppm yesterday but now it is zero.",
        "Nitrite 1 ppm before, nitrite 0 mg/L now.",
        "My nitrate is 1 ppm.",
        "If nitrite is 1 ppm, would that be dangerous?",
        "Nitrite calibration standard solution 1 ppm, how much does it cost?",
        "نتريت ١٠ فحوصات لو ٥٠ فحص؟",
        "NO2 was never tested but ammonia is 1 mg/L.",
        "هسه الأمونيا ٠٫٥ ملغم/لتر والنتريت بعدني ما فاحصه",
    ])("keeps zero, other analytes and ambiguous values with the normal assistant: %s", q => {
        expect(reviewedCareFor(q, [last], "ar")?.acceptsModelReply).toBeUndefined();
    });
    it("does not interpret an unnamed test after a different subject", () => {
        expect(reviewedCareFor("هسه صار ٠٫٥ ملغم/لتر", [question("شلون افحص الامونيا؟")], "ar")).toBeUndefined();
    });
    it("preserves higher priority action for a chemical spill", () => {
        expect(reviewedCareFor("دخل صابون للحوض والنتريت طلع ١ ملغم باللتر", [], "ar")?.fallbackGuidance).toContain("مادة كيميائية");
    });
});
