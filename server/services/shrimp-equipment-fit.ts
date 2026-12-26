import type { Locale } from "../../shared/i18n/locales.js";
import { shrimpCareSources } from "../../shared/shrimp-care-sources.js";
import type { ReviewedCare } from "./shrimp-care.js";

const sources = shrimpCareSources;
const fit = {
    intake: {
        sources: [sources.intakeSleeve],
        ar: "إذا الواقي إسفنجة تلبس على بوري سحب مدوّر، قيس القطر الخارجي للبوري من حافة لحافة عبر الوسط بالمليمتر. طابقه ويا قطر فتحة الإسفنجة أو مقاسات البوري اللي تقبلها الشركة. الإسفنجة تغطي المدخل من برّه. إذا المدخل شقوق أو بيه وصلة خاصة، نحتاج شكلها أو موديل الفلتر.",
        en: "For a slip-on intake sponge, measure the outside diameter across the centre of the round intake tube, in millimetres. Match it to the sponge opening or the manufacturer's supported intake sizes. The sponge fits over the tube. Slotted inlets and special adapters need their own fit information.",
        ckb: "بۆ ئیسفەنجێک کە لەسەر بۆڕیی مژینی بازنەیی دادەچێت، تیرەی دەرەوەی بۆڕی لە ناوەڕاستەوە بە میلیمەتر بپێوە. لەگەڵ تیرەی کونەکەی ئیسفەنج یان قەبارەی گونجاوی بەرهەمهێنەر بەراوردی بکە. بۆ دەروازەی کەلێندار یان گرێدەرێکی تایبەت، مۆدێلی فلتەر پێویستە.",
    },
    guard: {
        sources: [sources.intakeGuard, sources.intakeSleeve],
        ar: "إسفنجة سحب مناسبة تگدر تحمي المواليد إذا فتحاتها تناسب حجمهم وتثبت على المدخل كله بدون فراغات. حتى الشبك الأنعم يحتاج متابعة، والسعر وحده ما يحسم. راقب تدفق مخرج الفلتر وقارنه بجريانه المعتاد؛ إذا ضعف أو شفت وسخ على الواقي، نظفه. اعصر الإسفنجة بلطف بمي مسحوب من الحوض ورجّعها إذا بعدها سليمة.",
        en: "A securely fitted intake sponge can protect shrimplets when the pores suit their size and there are no gaps. Fine mesh also collects debris. Compare the outlet flow with normal, inspect the guard, and clean it when flow drops or debris collects. Gently squeeze an intact sponge in removed aquarium water.",
        ckb: "ئیسفەنج دەکرێت بێچووی مەیگوو بپارێزێت ئەگەر کونەکان لەگەڵ قەبارەیان بگونجێن و بێ کەلێن گیرابێت. تۆڕی وردیش خاشاک کۆدەکاتەوە. جۆگەی دەرچوون لەگەڵ جۆگەی ئاسایی بەراورد بکە. کە لاواز بوو یان پیس بوو، پارێزەرەکە پاک بکە و ئیسفەنجەکە بە نەرمی لە ئاوی وەرگیراو لە حەوزەکە بفشێرە.",
    },
    mediaVolume: {
        sources: [sources.mediaVolume],
        ar: "الغرام يقيس الوزن واللتر يقيس الحجم اللي تاخذه الميديا بالدرج. كيسين بنفس الوزن ممكن ياخذن حجم مختلف حسب المادة وشكل الحبات والفراغات بينها. اعتمد حجم التعبئة باللتر أو الملليلتر إذا مذكور لنفس العبوة. إذا الكيس عندك، صبّ الميديا بدون كبس بوعاء مدرّج نظيف وهي بنفس حالة الاستعمال، أو جرّبها بالدرج. خلي مجال للمي يمر والدرج ينغلق براحته.",
        en: "Grams measure mass. The space occupied in the basket also depends on the material, piece shape and gaps. Use the packed volume in litres or millilitres for that exact pack. If you have the media, measure it loosely in a clean graduated container or try it in the basket. Leave the flow path open and let the basket close freely.",
        ckb: "گرام کێش دەپێوێت و لیتر قەبارە. بۆشایی نێوان پارچەکان و شێوە و جۆری ماددەکە کاریگەرییان لەسەر جێگای پێویست هەیە. قەبارەی دیاریکراوی هەمان پاکەت بە لیتر یان میلیلیتر بخوێنەوە. ئەگەر لاتە، بێ پاڵپێنان لە پێوانەیەکی پاک یان لە سەبەتەکە تاقی بکەرەوە. ڕێگای جۆگەکە بە کراوەیی بهێڵە.",
    },
    thermometer: {
        sources: [sources.externalThermometer, sources.thermometerProbe],
        ar: "إذا ميزانك لاصق خارجي بدون سلك أو مسبار، ثبّته من برّه على كزاز نظيف وجاف حسب تعليماته. بالميزان الرقمي ذي المسبار المنفصل، فقط المسبار المخصص للغمر يدخل بالمي وتبقى الشاشة الجافة برّه. الميزان الزجاجي الداخلي اللي بيه ماصّة نوع ثالث. إذا مو واضح أي واحد عندك، اسم الموديل أو صورة تبين ظهره والسلك تحدد التركيب.",
        en: "An external stick-on thermometer with no separate probe goes on clean, dry outside glass as directed. On a digital model with a separate water-rated probe, put only that probe in the water and keep the dry display outside. An in-tank glass thermometer with a suction cup is another design. The model or a photo of the back and cable determines which you have.",
        ckb: "پێوەری دەرەکیی لکێنراو کە هەستەوەری جیا نییە، بە ڕێنمایی مۆدێلەکە لە دەرەوەی شووشەی پاک و وشک بلکێنە. لە مۆدێلی دیجیتاڵی هەستەوەردار تەنها ئەو هەستەوەرە بخەرە ناو ئاو کە بۆ ئاو دروست کراوە، شاشەکە لە دەرەوە وشک بهێڵە. پێوەری شووشەیی ناوحەوز جۆرێکی ترە. بۆ دیاریکردنی جۆرەکە ناوی مۆدێل یان وێنەی پشتی بنێرە.",
    },
    breeder: {
        sources: [sources.breederFit],
        ar: "فراغ الحافة للغطا يهم للقطعة اللي تطلع فوك الحافة، مثل المشبك أو الحامل. جسم صندوق الولادة الداخلي ينزل جوّه الحوض، والعائم يرتفع ويا مستوى المي. قارن بروز أعلى جزء بعد التركيب بفراغ الغطا، وطابق فتحة المشبك ويا سماكة الحافة إذا موديلك يتعلّق. تأكد هم من المساحة المغمورة وحركة الغطا. إذا هالقياسات مو موضحة لنفس الموديل ما نكدر نضمن يركب.",
        en: "Compare your lid clearance with the part that projects above the rim after mounting, such as the clip or frame. An internal breeder box extends down into the water, and a floating box follows the water level. Check rim thickness against the clip opening, submerged space and lid movement. Without those measurements for that model, fit is unconfirmed.",
        ckb: "بۆشایی نێوان لێوار و سەرپۆش لەگەڵ ئەو بەشە پێوانە بکە کە دوای دامەزراندن لەسەر لێوار بەرز دەبێتەوە، وەک گرتەکە. جەستەی قوتووی ناو حەوز بۆ ناو ئاو دەچێت و قوتووی سەرئاو بە ئاستی ئاو دەجوڵێت. پانی گرتەکە و ئەستووری لێوار و بۆشایی ژێر ئاو و جووڵەی سەرپۆش بپشکنە. بێ پێوانەکانی مۆدێلەکە ناتوانین گونجانی مسۆگەر بکەین.",
    },
};
export type EquipmentFitTopic = keyof typeof fit;

function clean(text: string): string {
    return text.normalize("NFKC").toLowerCase().replace(/[\u064b-\u065fـ]/gu, "").replace(/[أإآ]/gu, "ا")
        .replace(/[٠-٩۰-۹]/gu, n => String(n.charCodeAt(0) % 16)).replace(/٫/gu, ".").replace(/\s+/gu, " ").trim();
}

const inlet = /مدخل|سحب|بوري|intake|inlet|بۆڕی|مژین/u;
const cover = /سفنج|شبك|واقي|حماي|sponge|guard|sleeve|pre.?filter|ئیسفەنج|پارێزەر/u;
const sizing = /اقيس|قيس|اقيسه|قطر|من بره|من جوه|داخلي|خارجي|diameter|measure|outside|inside|بپێو|تیرە/u;
const media = /ميديا|وسائط|سيراميك|filter media|biomedia|ceramic rings|میدیا/u;
const breeder = /ولاد|حضان|ولادات|breeder|breeding box|nursery box|بچووکەماسی/u;
const mounting = /حاف[ةه]|مشبك|غطا|غطاء|لێوار|سەرپۆش|rim|lid|clip|gap|clearance/u;

function decision(q: string, previous: string): EquipmentFitTopic | undefined {
    // A request for a quoted model/variant is handled by the live catalog.
    if (/سعر|بشكد|متوفر|عدكم|عندكم|\b(?:price|cost|in stock|sell|in your store)\b|بەردەست|نرخ/u.test(q)) return;
    if (inlet.test(q) && (cover.test(q) || cover.test(previous))) {
        if (/ينسد|انسد|انسداد|clog|blockage|بەربەست/u.test(q) && cover.test(q)) return "guard";
        if (sizing.test(q) && !/شقوق|slotted|side slots/u.test(q)) return "intake";
    }
    if ((media.test(q) || (media.test(previous) && /كيس|bag|pack|پاکەت/u.test(q)))
        && /غرام|جرام|كغم|\b(?:grams?|kilograms?|kg)\b|\d\s*g\b|گرام/u.test(q)
        && /لتر|ملل|ملليلتر|lit(?:re|er)|\d\s*[ml]+\b|لیتر/u.test(q)
        && !/(?:كثاف[ةهت]|bulk density).{0,18}\d/u.test(q)) return "mediaVolume";
    if (/ميزان|ترمومتر|ثيرمومتر|thermometer|پێوەری/u.test(q)
        && /يلز[گك]|لاصق|الصق|الزق|الصقه|يغمر|اغمر|مسبار|stick.on|probe|submer|هەستەوەر|بلکێن/u.test(q)
        && /برا|بره|اغمر|بالمي|مسبار|submer|outside|immerse|probe|دەرەوە|هەستەوەر/u.test(q)) return "thermometer";
    if (mounting.test(q) && (breeder.test(q) || (breeder.test(previous) && /صندوق|شبك|box|قوتو/u.test(q)))) return "breeder";
}

function contradicts(topic: EquipmentFitTopic, reply: string): boolean {
    const a = clean(reply);
    const clauses = a.split(/[؛;!?؟،,\n]|(?<!\d)\.|\.(?!\d)|\bbut\b|وبعدها|ولكن|بس /u);
    const negative = /(?:لا |مو |بدون|ما (?:تقيس|تكدر|تگدر|تقدر|يعني|نقدر|يكدر|يضمن|ينحسب|نضمن|تضمن)|تجنب|مو شرط|اعتماد|\b(?:not|don.t|do not|never|cannot|can't|no guarantee|unless|avoid)\b|ناتوان|مەکە)/u;
    const reference = /(?:مكتوب|مذكور|مسجل|موضح|حسب (?:الشرك|الموديل)|على العبوة|manufacturer|specified|label states|marked|بەرهەمهێنەر)/u;
    if (topic === "intake") {
        const reversed = /(?:قيس|القياس).{0,22}(?:من جوه|من داخل)|(?:قطر (?:البوري|الانبوب|المدخل) الداخلي|القطر الداخلي (?:للبوري|للانبوب|للمدخل))|(?:السفنجة|الاسفنجة|الواقي).{0,10}(?:داخل الفتحة|جوه البوري|داخل البوري)|(?:measure|use).{0,20}(?:inner|inside|internal) (?:diameter.{0,16}|of (?:the )?)(?:tube|pipe|intake)|(?:insert|push).{0,14}sponge into|تیرەی ناوەوەی بۆڕی.{0,12}بپێو/u;
        const accessory = /(?:فتح[ةه]|ثقب|كون|قطر) (?:ال)?(?:ا?سفنج[ةه]|واقي)|(?:sponge|sleeve|guard)(?:.s)? (?:opening|hole)/u;
        return clauses.some(c => {
            const badFit = reversed.exec(c);
            return !!badFit && !accessory.test(badFit[0]) && !negative.test(c.slice(0, badFit.index + badFit[0].length));
        });
    }
    if (topic === "guard") {
        const guaranteed = /(?:تحمي|تمنع|حماي[هة]).{0,45}(?:تماما|مضمون|100\s*[%٪]|كامل[ةه])|(?:guarantee|completely|100\s*[%٪]|always).{0,30}(?:safe|protect)|(?:تغيير|تبديل|بدل|replace).{0,18}(?:كل|every).{0,10}\d.{0,8}(?:اسابيع|weeks?)/u;
        return clauses.some(c => guaranteed.test(c) && !negative.test(c));
    }
    if (topic === "mediaVolume") {
        const inferred = /(?:تعطي|تساوي|يعادل|تطلع|يعني|يساوي|equals?|takes up|yields?|occupies|will fit).{0,25}(?:\d|نص|نصف|half).{0,12}(?:لتر|ملل|lit(?:re|er)|\bl\b)|(?:تقدر|تكدر|تگدر|ممكن).{0,9}(?:تحط|تحشر|تخلي|تركب) الكيس (?:كامل|كله)|\d+(?:\.\d+)?\s*(?:غرام|جرام|g(?:rams?)?)\s*(?:=|is|هي)\s*(?:\d+(?:\.\d+)?|half|نص|نصف)\s*(?:لتر|ml|l\b|lit(?:er|re))|(?:الكيس (?:كامل|كله)|the (?:whole|entire) (?:bag|pack)).{0,20}(?:يدخل|يسع|يركب|راح يكفي|will fit|fits)/u;
        return clauses.some(c => inferred.test(c) && !negative.test(c) && !reference.test(c));
    }
    if (topic === "thermometer") {
        const conflated = /لازم (?:يكون )?المسبار مغموس|مو ملصوق برا|stick.on.{0,22}(?:must be submerged|goes underwater)|(?:اغمر|غمر|submerge|immerse).{0,12}(?:الشاشة|جهاز العرض|the display)/u;
        const distinguishes = /لاصق خارجي|شريط.{0,35}(?:برا|بره|خارج)|(?:بدون|ما بيه) (?:سلك|مسبار)|بدون مسبار|external stick.on|outside (?:glass|the tank)|without (?:a )?probe/u;
        return (!distinguishes.test(a) && conflated.test(a)) || clauses.some(c => /(?:اغمر|submerge|immerse) (?:الشاشة|the display)/u.test(c) && !negative.test(c));
    }
    const bodyLimit = /(?:ارتفاع|علو|طول) (?:جسم )?الصندوق.{0,26}(?:اقل|اصغر) من.{0,12}(?:الفراغ|\d|المساف)|(?:body|box|basket) height.{0,24}(?:less than|under|shorter than).{0,20}(?:gap|clearance|\d)/u;
    return clauses.some(c => {
        const limit = bodyLimit.exec(c);
        return !!limit && !negative.test(c.slice(0, limit.index + limit[0].length));
    });
}

export function reviewEquipmentFit(message: string, previous: string, language: Locale): ReviewedCare | undefined {
    const topic = decision(clean(message), clean(previous));
    if (!topic) return;
    const entry = fit[topic];
    return {
        equipmentSafety: topic, guidance: entry[language], fallbackGuidance: entry[language],
        sources: entry.sources, urgent: false, canFallback: true,
        acceptsModelReply: reply => !contradicts(topic, reply),
    };
}
