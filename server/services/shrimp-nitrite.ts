import type { Locale } from "../../shared/i18n/locales.js";
import { shrimpCareSources } from "../../shared/shrimp-care-sources.js";
import type { ReviewedCare } from "./shrimp-care.js";

const analyte = /(?:ال)?ن[ي]?تريت|نیتریت|نایترایت|\bnitrites?\b|\bno2(?:[-−–]n)?\b/u;
const numberWithUnit = /(\d+(?:[.,]\d+)?)\s*(ppm|mg\s*(?:\/|per)\s*(?:litres?|liters?|l)\b|مل[غگ]م?\s*(?:\/\s*ل(?:تر)?|ب?اللتر)|مللي?غرام\s*(?:\/|ب?ال)لتر|ملغم\s*لە\s*لیتر)/u;
// Require a named reading with its own units, not a nitrate result or the
// zero in NO2. Multiple readings, targets and quoted examples stay with the model.
const reported = new RegExp("(?:" + analyte.source + ")" + String.raw`\s*(?:[:=]|طلع|هسه|عندي|قسته|صار|وصل|الى|الي|نزل|هو|طلعلي|is|was measured at|reads?|came back|measured|at|down to|now|تۆمارکراوە|بووەتە)?(?:\s+(?:الى|الي|to|at))?\s*` + numberWithUnit.source, "gu");
const hypothetical = /(?:لو |اذا |افترض|مثال|حد امن|الحد الاقصى|مكتوب ع|كان.{0,16}(?:بس|هسه|الان)|if (?:the |my )?nitrite|for example|target|threshold|previously|yesterday|ئەگەر)/u;
const otherAnalyte = /امونيا|نيترات|نترات|ammonia|nitrate|no3|ئەمۆنیا|نیترات/u;
const currentReadingOnly = /^(?:وهسه|هسه|نزل|صار|طلعت|قسته|بعد التبديل|now|after (?:the |a )?water change|it(?:'s| is) now|ئێستا)/u;
const distress = /يلهث|تلهث|يفتح حل[كگق]|گاعد عالسطح|لاهث|\bgasp|breathing rapidly|هەناسە/u;

function clean(value: string) {
    return value.normalize("NFKC").toLowerCase().replace(/[إأآ]/gu, "ا").replace(/[\u064b-\u065fـ]/gu, "")
        .replace(/[٠-٩]/gu, d => String(d.charCodeAt(0) - 0x660))
        .replace(/[۰-۹]/gu, d => String(d.charCodeAt(0) - 0x6f0)).replace(/٫/gu, ".").trim();
}

export function measuredNitrite(message: string, previous: string, locale: Locale): ReviewedCare | undefined {
    const q = clean(message);
    const last = clean(previous);
    if (hypothetical.test(q) || /معاير|محلول معياري|calibrat|standard solution|reference solution|bottle label|کالیبر/u.test(q)) return;
    const paired = [...q.matchAll(reported)];
    let reading = paired.length === 1 ? paired[0] : undefined;
    if (!reading && !analyte.test(q) && !otherAnalyte.test(q) && currentReadingOnly.test(q) &&
        analyte.test(last) && !otherAnalyte.test(last) && distress.test(last)) {
        const readings = [...q.matchAll(new RegExp(numberWithUnit.source, "gu"))];
        if (readings.length === 1) reading = readings[0];
    }
    if (!reading || !(Number(reading[1].replace(",", ".")) > 0)) return;
    // Avoid carrying an old positive value into a correction, range or later
    // negative test. A single named measurement is enough to act conservatively.
    if (/\d\s*[-–]\s*\d|(?:الان|هسه|now|currently).{0,16}(?:صفر|\bzero\b|\b0(?:\.0+)?(?:\s|$))|(?:مو|مش|not)\s+(?:[0-9]|النتريت|nitrite)/u.test(q)) return;
    const value = new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: 6 }).format(Number(reading[1].replace(",", ".")));
    const units = reading[2] === "ppm" ? "ppm" : ({ ar: "ملغم/لتر", en: "mg/L", ckb: "ملغم/لیتر" } as const)[locale];
    const symptomatic = distress.test(q) || distress.test(last);
    const text = {
        ar: `قراءة النتريت ${value} ${units} تعني بعده موجود بالمي. تصرّف هسه، خصوصاً إذا السمچ يلهث: قوّي التهوية وحركة السطح، وبدّل جزء من المي بمي معالج للكلور والكلورامين وقريب من حرارة الحوض. بعد ما يمتزج المي أعد فحص النتريت وتابع لحد ما يرجع صفر. تأكد الفلتر يدوّر المي، وإذا اللهاث مستمر تواصل بسرعة ويا طبيب بيطري مختص بالأسماك.`,
        en: `Your nitrite reading of ${value} ${units} is still detectable. Act now, particularly if fish are gasping: increase aeration and surface movement and make a partial water change with temperature-matched water treated for chlorine and chloramine. Retest nitrite after mixing and follow it back to zero. Check filter flow and contact an aquatic vet promptly if gasping persists.`,
        ckb: `خوێندنەوەی نایترایت ${value} ${units} دەڵێت هێشتا نایترایت لە ئاوەکە هەیە. ئێستا هەنگاو بنێ، بەتایبەتی ئەگەر ماسی بە زەحمەت هەناسە دەدات: هەوادان و جووڵەی ڕووی ئاو زیاد بکە و بەشێک لە ئاو بە ئاوی هاوگەرمی چارەسەرکراو بۆ کلۆر و کلۆرامین بگۆڕە. دوای تێکەڵبوونی ئاو، نایترایت دووبارە بپشکنەوە تا دەگاتە سفر. جووڵەی ئاوی فلتەر بپشکنە؛ ئەگەر هەناسەدان باش نەبوو، بە پەلە پەیوەندی بە پزیشکی ئاژەڵانی پسپۆڕی ماسی بکە.`,
    }[locale];
    return {
        guidance: text, fallbackGuidance: text,
        sources: [shrimpCareSources.environmentalHazards, shrimpCareSources.aquariumEquipment],
        urgent: true, canFallback: true,
        acceptsModelReply(answer) {
            const a = clean(answer);
            const delayed = /(?:تكدر|ممكن|تقدر) تنتظر.{0,10}صبح|(?:safe to|can) wait until (?:tomorrow|morning)|(?:لا (?:تبدل|تغير)|ما (?:تحتاج|يحتاج) (?:تبديل|تغيير))|(?:skip|avoid|do not|no need (?:for|to)).{0,18}(?:water change|change (?:the|any) water)|water change.{0,12}(?:unnecessary|not needed)/u;
            const aeration = /تهوي|هوا|اوكسجين|اكسجين|حرك.{0,8}سطح|aerat|oxygen|surface (?:movement|agitation)|هەوادان/u;
            return !delayed.test(a) && (!symptomatic || aeration.test(a))
                && /بدل|تبديل|تغيير|غير جزء|water change|change (?:some|part)|بگۆڕە/u.test(a)
                && /اعد.{0,12}(?:فحص|الفحص)|فحص.{0,22}(?:مر[ةه] ثاني|بعد التبديل)|ارجع.{0,12}(?:قيس|افحص)|retest|test.{0,15}again|دووبارە.{0,15}بپشکن/u.test(a);
        },
    };
}
