import type { Locale } from "../../shared/i18n/locales.js";
import { shrimpCareSources } from "../../shared/shrimp-care-sources.js";
import { filterMediaDefinition, filterMediaGuidance } from "./shrimp-replies.js";
import type { ChatMessage } from "./gemini-ai.js";

const { waterQuality, environmentalHazards, powerOutages, waterClarity } = shrimpCareSources;

// These are first steps when measurements are unavailable, not diagnoses. The
// provider can tailor them with conversation history and cite the actual source.
const care = {
    cloudy: {
        sources: [waterQuality, waterClarity],
        ar: "خلّي الفلتر شغّال، وإذا بالحوض سمچ افحص الأمونيا والنتريت اليوم. إذا طلع واحد منهن فوق الصفر، بدّل جزء من المي بمي مهيّأ لنوع حوضك وبحرارة قريبة وأعد الفحص.",
        en: "Keep the filter running. If fish are present, test ammonia and nitrite today. If either is detectable, make a partial change with water prepared for your tank at a similar temperature and retest.",
        ckb: "فلتەرەکە بە کار بهێڵەوە. ئەگەر ماسی تێدایە، ئەمڕۆ ئەمۆنیا و نیتریت بپشکنە. ئەگەر یەکێکیان لە سفر زیاتر بوو، بەشێک لە ئاوەکە بە ئاوی ئامادەکراوی گونجاو بۆ حەوزەکەت و بە پلەی گەرمییەکی نزیک بگۆڕە، پاشان دووبارە بیپشکنەوە.",
    },
    emergency: {
        sources: [shrimpCareSources.fishEmergencies, environmentalHazards],
        ar: "إذا دخلت مادة كيميائية لمي الحوض، أوقف مصدر التلوث إذا تگدر بأمان واحتفظ باسم المادة أو صورة العبوة. إذا أكو نفوق أو احتمال تسمم، تواصل هسه ويا طبيب بيطري مختص بالأسماك، وافحص حرارة المي والأمونيا والنتريت. إذا السمچ دا يلهث، زيد حركة سطح المي والتهوية. شنو اللي تغيّر بالحوض قبل ما تلاحظ المشكلة؟",
        en: "If a chemical entered the aquarium, stop further contamination if safe and keep its label. For deaths or suspected poisoning, contact an aquatic veterinarian now and check water temperature, ammonia and nitrite. Increase aeration and surface movement if fish are gasping. What changed just before this happened?",
        ckb: "ئەگەر ماددەیەکی کیمیایی چووەتە ناو ئاوی حەوزەکە، ئەگەر بێ مەترسییە ڕێ لە پیسبوونی زیاتر بگرە و ناوی ماددەکە یان وێنەی پەڕەی زانیارییەکەی بپارێزە. ئەگەر ماسی مردووە یان گومان لە ژەهراویبوون هەیە، ئێستا پەیوەندی بە پزیشکی ئاژەڵانی پسپۆڕی ماسییەوە بکە و پلەی گەرمیی ئاو، ئەمۆنیا و نیتریت بپشکنە. ئەگەر ماسی بە زەحمەت هەناسە دەدات، هەوادان و جووڵەی سەر ئاو زیاد بکە.",
    },
    gasping: {
        sources: [environmentalHazards, powerOutages],
        ar: "إذا السمچ دا يلهث باستمرار، زيد التهوية هسه بمضخة هوا أو وجّه مخرج الفلتر حتى يحرّك سطح المي. إذا الكهرباء مقطوعة استخدم مضخة بطارية إذا متوفرة. افحص الحرارة والأمونيا والنتريت. نقص الأوكسجين وارتفاع النتريت ومشاكل الخياشيم ممكن تتشابه. إذا اللهاث مستمر رغم التهوية أو أكو نفوق، تواصل بسرعة ويا طبيب بيطري مختص بالأسماك.",
        en: "If the fish are repeatedly gasping, increase aeration now with an air pump or point the filter outlet towards the surface. During a power cut use a battery air pump if available. Check temperature, ammonia and nitrite. Low oxygen, high nitrite and gill problems can look alike. If gasping persists despite aeration or fish are dying, contact an aquatic veterinarian urgently.",
        ckb: "ئەگەر ماسییەکان بەردەوام بە زەحمەت هەناسە دەدەن، هەر ئێستا بە پەمپی هەوا هەوادان زیاد بکە یان دەرچەی فلتەرەکە ڕووەو سەر ئاوەکە بکە بۆ ئەوەی بجوڵێت. ئەگەر کارەبا بڕاوە و پەمپی پاتریت هەیە، بەکاری بهێنە. پلەی گەرمی، ئەمۆنیا و نیتریت بپشکنە. کەمیی ئۆکسجین، نیتریتی بەرز و کێشەی بەرانشەکان دەتوانن نیشانەی هاوشێوەیان هەبێت. ئەگەر هەناسەدان باشتر نەبوو یان ماسی دەمرن، بە پەلە پەیوەندی بە پزیشکی ئاژەڵانی پسپۆڕی ماسییەوە بکە.",
    },
    outage: {
        sources: [powerOutages, waterQuality],
        ar: "بقاء ميديا الفلتر مغمورة يحميها من الجفاف، والبكتيريا النافعة تحتاج أوكسجين هم. عدد الساعات وحده ما يبيّن شكد بقي منها. إذا الكهرباء بعدها مقطوعة، هوّي الحوض بمضخة بطارية إذا عندك وخلي الميديا بمي الحوض بمكان بيه تهوية. من ترجع الكهرباء تأكد الفلتر رجع يدوّر المي وافحص الأمونيا والنتريت وراقبهن بالأيام الجاية.",
        en: "Submerged filter media stays wet, but its beneficial bacteria also need oxygen. The outage duration alone cannot tell you how much biofiltration remains. While power is off, aerate the tank with a battery pump if available and keep the media in aerated aquarium water. When power returns, check that water is flowing through the filter, then test ammonia and nitrite and monitor them over the next few days.",
        ckb: "ئەگەر ماددەکانی ناو فلتەر لە ئاودا بمێننەوە وشک نابنەوە، بەڵام بەکتریا بەسوودەکان پێویستیان بە ئۆکسجینیش هەیە. تەنها بە ژمارەی کاتژمێرەکان نازانین چەند بەکتریا ماوەتەوە. تا کارەبا دێتەوە، ئەگەر پەمپی پاتریت هەیە هەوا بدە بە حەوزەکە و ماددەکانی فلتەر لە ئاوی حەوزەکە لە شوێنێکی هەوادراو بهێڵەوە. کە کارەبا هاتەوە، دڵنیا ببە ئاو بە فلتەرەکەدا دەڕوات، ئەمۆنیا و نیتریت بپشکنە و لە چەند ڕۆژی داهاتووشدا چاودێرییان بکە.",
    },
} satisfies Record<string, Record<Locale, string> & { sources: string[] }>;

const cloudyAppearance = {
    general: {
        ar: "إذا العكورة بدت من ضفت الرمل، ممكن تكون غبرة. وإذا صارت بيضة مثل الحليب بعد كم يوم، خصوصاً بحوض جديد، ممكن تكون زيادة بكتيريا عالقة.",
        en: "Cloudiness right after adding sand can be dust. A milky haze that develops over a few days, especially in a new tank, can be a bacterial bloom.",
        ckb: "ئەگەر دوای زیادکردنی لم ئاوەکە دەستبەجێ لێڵ بوو، دەکرێت لە تۆز بێت. ئەگەر دوای چەند ڕۆژێک وەک شیر سپی بوو، بە تایبەتی لە حەوزێکی نوێدا، دەکرێت لە زۆربوونی بەکتریای ناو ئاوەکە بێت.",
    },
    green: {
        ar: "المي الأخضر العكر غالباً لونه من طحالب عالقة. راقب إذا الحوض يتعرض لشمس مباشرة أو إذا الإضاءة تبقى مشغّلة فترة طويلة.",
        en: "Green cloudy water often comes from suspended algae. Check for direct sunlight or long lighting hours.",
        ckb: "ئاوی لێڵ و سەوز زۆرجار ڕەنگەکەی لە جەلبەکانی ناو ئاوەوە دێت. بپشکنە ئایا تیشکی ڕاستەوخۆی خۆر دەگاتە حەوزەکە یان ڕووناکییەکە ماوەیەکی زۆر هەڵدەکرێت.",
    },
} satisfies Record<string, Record<Locale, string>>;

function normalize(text: string): string {
    return text.toLowerCase().normalize("NFKC").replace(/[\u064B-\u065Fـ]/gu, "").replace(/[إأآ]/gu, "ا");
}

const gasping = /(?:[يت]لهث|[يت]تنفس بسرع|ياخذ(?:ون)? نفس بصعوب|\bgasp(?:s|ing)?\b|breath(?:es|ing) (?:fast|rapidly)|بە زەحمەت هەناسە)/u;
const deniesGasping = /(?:ما |مو |لا |بدون )(?:دا )?(?:[يت]لهث|[يت]تنفس بسرع)|(?:not |no |isn't |aren't |stopped )(?:gasping|breathing fast)|هەناسەدانی ئاسایی/u;
const outage = /(?:انقطع|انقطاع|طفت|مقطوع|انطفت|انفصل|فصلت).{0,18}(?:كهربا|الكهرب)|(?:الكهربا|الكهرباء|الكهربه|التيار).{0,12}(?:انقطع|مقطوع|طفت|فصل)|power (?:cut|outage|failure|went out|was off)|(?:lost|without) power|کارەبا.{0,12}(?:بڕا|بڕان)|بڕانی کارەبا/u;
const deniesOutage = /(?:ما |لم )(?:طفت|انقطع|تنقطع)|power (?:is |was )?(?:not|never) (?:off|out)/u;
const aquarium = /حوض|سم[كچ]|اسماك|اكواريوم|فلتر|سامب|ميديا|\b(?:tank|aquarium|fish|filter|sump|media)\b|حەوز|ماسی|فلتەر/u;
const unusualHazard = /تسمم|نفق|نفوق|ميت[ةه]|يموت|مات|نزيف|صابون|مبيد|دواء|جرع[ةه]|\b(?:poison|soap|bleach|overdose|dying|died|dead|medicine|dose)\b|ژەهر|دەرمان|مردوو|دەمرن/u;
const cloudy = /(?:عكر|متكدر|مغبش|غبش|مغوش|مثل الحليب|\b(?:cloudy|murky|milky|turbid)\b|لێڵ)/u;
const deniesCloudiness = /(?:مو|مش|غير|بدون) (?:عكر|مغوش|غبش)|ما (?:صار|يصير) عكر|\b(?:isn['’]t|not|never) (?:cloudy|murky|milky)\b|لێڵ نییە/u;
const surfaceBreathing = /(?:السطح|عالسطح|سطح المي).{0,32}(?:يفتح|تفتح).{0,10}(?:حلك|حلق|حلگ|فم).{0,10}(?:بسرع|باستمرار)/u;
const mortality = /(?:سم[كچ](?:تي|ة|ه|ي)?|اسماك).{0,10}(?:ميت(?:[ةه])?(?:[؟?.,،\s]|$)|مات|دا يموت)|(?:مات(?:ت)?|دا يموت) (?:ال)?سم[كچ]|\bfish (?:are dying|died|have died)\b|ماسی.{0,10}(?:مردووە|دەمرن)/u;
const deniesMortality = /(?:ماكو|بدون|ما في|ما عندي|ماكو عندي).{0,12}(?:سم[كچ].{0,6}ميت|نفوق)|\bno (?:dead fish|deaths)\b/u;
const spill = /(?:رشيت|رشيته|طاح|وكع|دخل|ضفت|انكب|سكبت|نزل).{0,20}(?:مبيد|منظف|صابون|مبيض|كلوركس)|(?:مبيد|منظف|صابون|مبيض|كلوركس).{0,14}(?:طاح|دخل|وكع|انكب)|(?:spilled|sprayed|added).{0,25}(?:pesticide|insecticide|bleach|soap|cleaner)|(?:bleach|insecticide|pesticide) overdose/u;
const deniesSpill = /(?:ما |ماكو |مو |بدون |لم )(?:رشيت|طاح|دخل|ضفت|انكب)|\b(?:not|never) (?:spilled|sprayed|added)\b/u;
const hazeOutsideWater = /(?:عين|عيون|عدس|كزاز|زجاج|عدسة|غيوم|سماء|\b(?:eyes?|glass|lens|sky)\b|چاو|شووشە)/u;

// Positive vocabulary deliberately describes only the basic symptom. Any extra
// detail (measurements, species, additives or a second question) needs the model.
const simpleCareWords = new Set((
    "ليش ليشما شنو سبب ليه لماذا كيف شلون يصير صار صارت يكون يبدو دا هسه المي ماي الماي مي مية الماء مياه ميه حوض حوضي الحوض بحوضي بالحوض حوضنا الجديد جديدة جديد الجديدة مال من بعد يوم يومين ايام كم التعبية تشغيله شوي فجاة بيه " +
    "عكر عكره عكرة متعكر معكر متكدر غبش مغبش مغوش اخضر خضراء اخضر فاتح ابيض مثل الحليب " +
    "السمك السمچ سمك سمچ سمكي سمچي اسماكي الاسماك السمكة سمكتي سمچتي يلهث تلهث دا تتنفس يتنفس بسرعة دائما باستمرار بسطح سطح السطح عالسطح فوگ فوق يصعد تطلع يطلع ويفتح وتفتح حلكه حلگها فمها شسوي " +
    "why how what causes makes is are do does did my the of a an tank aquarium water in new suddenly turn go looks look so cloudy murky milky green white after day days two fish at surface gasping gasp breathing fast repeatedly " +
    "بۆچی چۆن ئاوی ئاوەکە حەوز حەوزی حەوزەکەم حەوزەکە نوێ نوێیەکەم لێڵ بووە دەبێت ماوەی چەند ڕۆژ ڕۆژێک ماسی ماسییەکان لە ڕووی ئاو بە زەحمەت هەناسە دەدەن"
).split(/\s+/u));

function hasPriorDetails(history: ChatMessage[]): boolean {
    return history.some(turn => turn.role === "user"
        && !/^(?:هلا|مرحبا|السلام عليكم|hi|hello|hey|سڵاو)[!؟?.،\s]*$/u.test(normalize(turn.content).trim()));
}

function simpleSymptom(text: string): boolean {
    return text.replace(/[?!؟.,،]/gu, " ").trim().split(/\s+/u).every(word => simpleCareWords.has(word));
}

export function reviewedCareFor(message: string, history: ChatMessage[], locale: Locale) {
    const text = normalize(message);
    const previous = history.filter(turn => turn.role === "user").at(-1);
    const lastQuestion = normalize(previous?.content ?? "");
    const aquariumContext = aquarium.test(text) || (aquarium.test(lastQuestion) && /^(?:المي|الماء|السم[كچ]|the water|they |it |ئاوەکە|ماسییەکان)/u.test(text));
    const responseLanguage: Locale = /[ەێڕۆڵ]/u.test(message) ? "ckb"
        : /[\u0621-\u064aچگ]/u.test(message) ? "ar" : /[a-z]{3}/u.test(text) ? "en" : locale;
    const definition = filterMediaDefinition(message, responseLanguage);
    const ceramic = /سيراميك|سیرامیک|ceramic rings/u.test(text);
    const mediaTopic = ceramic && (aquariumContext || /اسفنج|ئیسفەنج|سفەنج|sponge|filter foam|حلقات السيراميك/u.test(text));
    if (!aquariumContext && !definition && !mediaTopic) return;

    // Arabic word boundaries differ from ASCII; spaces or end of input delimit these follow-ups.
    const outageFollowup = outage.test(lastQuestion) && /^(?:(?:اي|نعم|yes)[ ،,]+)?(?:الفلتر (?:هو )?سامب|(?:الميديا|ميديا الفلتر) مغمور[ةه]|the media (?:is|was) submerged)(?:\s|$|[.,،؟?])/u.test(text);
    const immediateHazard = (mortality.test(text) && !deniesMortality.test(text)) || (spill.test(text) && !deniesSpill.test(text));
    const topic = immediateHazard ? "emergency"
        : (gasping.test(text) || surfaceBreathing.test(text)) && !deniesGasping.test(text) ? "gasping"
        : ((outage.test(text) && !deniesOutage.test(text)) || outageFollowup) ? "outage"
        : cloudy.test(text) && !deniesCloudiness.test(text) && !hazeOutsideWater.test(text) && !unusualHazard.test(text) ? "cloudy" : undefined;
    if (!topic) {
        if (!definition && !mediaTopic) return;
        return {
            guidance: definition ?? filterMediaGuidance(responseLanguage),
            sources: [waterQuality, shrimpCareSources.filterMedia],
            urgent: false,
            standalone: !!definition && !hasPriorDetails(history),
            canFallback: !!definition,
        };
    }
    let guidance = care[topic][responseLanguage];
    if (topic === "cloudy") {
        const colour = /اخضر|خضرا|خضره|خضرة|\bgreen\b|سەوز/u.test(text) ? "green" : "general";
        guidance = cloudyAppearance[colour][responseLanguage] + " " + guidance;
    }
    return {
        guidance, sources: care[topic].sources, urgent: topic === "emergency" || topic === "gasping",
        standalone: (topic === "cloudy" || topic === "gasping") && !hasPriorDetails(history) && simpleSymptom(text),
        canFallback: true,
    };
}
