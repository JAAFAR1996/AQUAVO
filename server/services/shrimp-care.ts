import type { Locale } from "../../shared/i18n/locales.js";
import { shrimpCareSources } from "../../shared/shrimp-care-sources.js";
import { filterMediaDefinition, filterMediaGuidance, shrimpQuestionLanguage } from "./shrimp-replies.js";
import type { ChatMessage } from "./gemini-ai.js";

import { reviewedFeeding, type FeedingTopic } from "./shrimp-feeding.js";
import { measuredNitrite } from "./shrimp-nitrite.js";
import { reviewEquipment, type EquipmentSafetyTopic } from "./shrimp-equipment-safety.js";
import { reviewEquipmentFit, type EquipmentFitTopic } from "./shrimp-equipment-fit.js";
import { goldfishCareFor } from "./shrimp-goldfish.js";

const { waterQuality, environmentalHazards, powerOutages, waterClarity } = shrimpCareSources;

// These are first steps when measurements are unavailable, not diagnoses. The
// provider can tailor them with conversation history and cite the actual source.
const care = {
    cloudy: {
        sources: [waterQuality, waterClarity],
        ar: "خلّي الفلتر شغّال، وإذا بالحوض سمچ افحص الأمونيا والنتريت اليوم. إذا طلع واحد منهن فوق الصفر، بدّل جزء من المي بمي مهيّأ لنوع حوضك وبحرارة قريبة وأعد الفحص.",
        en: "Keep the filter running. If fish are present, test ammonia and nitrite today. If either is detectable, make a partial change with water prepared for your tank at a similar temperature and retest.",
        ckb: "فلتەرەکە بە کار بهێڵەوە. ئەگەر ماسی تێدایە، ئەمڕۆ ئەمۆنیا و نایترایت بپشکنە. ئەگەر یەکێکیان لە سفر زیاتر بوو، بەشێک لە ئاوەکە بە ئاوی ئامادەکراوی گونجاو بۆ حەوزەکەت و بە پلەی گەرمییەکی نزیک بگۆڕە، پاشان دووبارە بیپشکنەوە.",
    },
    emergency: {
        sources: [shrimpCareSources.fishEmergencies, environmentalHazards],
        ar: "إذا دخلت مادة كيميائية لمي الحوض، أوقف مصدر التلوث إذا تگدر بأمان واحتفظ باسم المادة أو صورة العبوة. إذا أكو نفوق أو احتمال تسمم، تواصل هسه ويا طبيب بيطري مختص بالأسماك، وافحص حرارة المي والأمونيا والنتريت. إذا السمچ دا يلهث، زيد حركة سطح المي والتهوية. شنو اللي تغيّر بالحوض قبل ما تلاحظ المشكلة؟",
        en: "If a chemical entered the aquarium, stop further contamination if safe and keep its label. For deaths or suspected poisoning, contact an aquatic veterinarian now and check water temperature, ammonia and nitrite. Increase aeration and surface movement if fish are gasping. What changed just before this happened?",
        ckb: "ئەگەر ماددەیەکی کیمیایی چووەتە ناو ئاوی حەوزەکە، ئەگەر بێ مەترسییە ڕێ لە پیسبوونی زیاتر بگرە و ناوی ماددەکە یان وێنەی پەڕەی زانیارییەکەی بپارێزە. ئەگەر ماسی مردووە یان گومان لە ژەهراویبوون هەیە، ئێستا پەیوەندی بە پزیشکی ئاژەڵانی پسپۆڕی ماسییەوە بکە و پلەی گەرمیی ئاو، ئەمۆنیا و نایترایت بپشکنە. ئەگەر ماسی بە زەحمەت هەناسە دەدات، هەوادان و جووڵەی سەر ئاو زیاد بکە.",
    },
    gasping: {
        sources: [environmentalHazards, powerOutages],
        ar: "إذا السمچ دا يلهث باستمرار، زيد التهوية هسه بمضخة هوا أو وجّه مخرج الفلتر حتى يحرّك سطح المي. إذا ما عندك مضخة شغالة، حرّك سطح المي مؤقتاً بإبريق نظيف تغرف بيه من نفس الحوض وترجّعه بلطف. مي الحنفية غير المعالج ممكن يحتوي كلور أو كلورامين، فلا تصبّه بالحوض للتهوية. افحص الحرارة والأمونيا والنتريت. نقص الأوكسجين وارتفاع النتريت ومشاكل الخياشيم ممكن تتشابه. إذا اللهاث مستمر رغم التهوية أو أكو نفوق، تواصل بسرعة ويا طبيب بيطري مختص بالأسماك.",
        en: "If the fish are repeatedly gasping, increase aeration now with an air pump or point the filter outlet towards the surface. If no pump is working, temporarily agitate the surface with a clean jug of water scooped from the same tank. Adding untreated tap water for aeration risks exposure to chlorine or chloramine. Check temperature, ammonia and nitrite. Low oxygen, high nitrite and gill problems can look alike. If gasping persists despite aeration or fish are dying, contact an aquatic veterinarian urgently.",
        ckb: "ئەگەر ماسییەکان بەردەوام بە زەحمەت هەناسە دەدەن، هەر ئێستا بە پەمپی هەوا هەوادان زیاد بکە یان دەرچەی فلتەرەکە ڕووەو سەر ئاوەکە بکە بۆ ئەوەی بجوڵێت. ئەگەر پەمپەکە کار ناکات، بە دەفرێکی پاک لە هەمان حەوز ئاو هەڵبگرە و بە هێواشی بگەڕێنەوە بۆ جوڵاندنی ڕووی ئاو. بۆ هەوادان ئاوی بۆریی چارەسەرنەکراو مەڕێژە ناو حەوزەکە، چونکە ڕەنگە کلۆر یان کلۆرامینی تێدا بێت. پلەی گەرمی، ئەمۆنیا و نایترایت بپشکنە. کەمیی ئۆکسجین، نایترایتی بەرز و کێشەی بەرانشەکان دەتوانن نیشانەی هاوشێوەیان هەبێت. ئەگەر هەناسەدان باشتر نەبوو یان ماسی دەمرن، بە پەلە پەیوەندی بە پزیشکی ئاژەڵانی پسپۆڕی ماسییەوە بکە.",
    },
    outage: {
        sources: [powerOutages, waterQuality, environmentalHazards],
        ar: "بقاء ميديا الفلتر مغمورة يحميها من الجفاف، والبكتيريا النافعة تحتاج أوكسجين هم. عدد الساعات وحده ما يبيّن شكد بقي منها. ارتفاع الأمونيا أو النتريت ينبه لمشكلة بجودة المي، بس قراءة وحدة ما تشخّص السبب ولا تثبت موت البكتيريا. إذا الكهرباء بعدها مقطوعة، هوّي الحوض بمضخة بطارية إذا عندك وخلي الميديا بمي الحوض بمكان بيه تهوية. من ترجع الكهرباء تأكد الفلتر رجع يدوّر المي وافحص الأمونيا والنتريت وراقبهن بالأيام الجاية.",
        en: "Submerged filter media stays wet, but its beneficial bacteria also need oxygen. The outage duration alone cannot tell you how much biofiltration remains. Detectable ammonia or nitrite warrants action, but a single reading cannot establish the cause or prove bacterial loss. While power is off, aerate the tank with a battery pump if available and keep the media in aerated aquarium water. When power returns, check that water is flowing through the filter, then test ammonia and nitrite and monitor them over the next few days.",
        ckb: "ئەگەر ماددەکانی ناو فلتەر لە ئاودا بمێننەوە وشک نابنەوە، بەڵام بەکتریا بەسوودەکان پێویستیان بە ئۆکسجینیش هەیە. تەنها بە ژمارەی کاتژمێرەکان نازانین چەند بەکتریا ماوەتەوە. دۆزینەوەی ئەمۆنیا یان نایترایت نیشانەی کێشەی کوالێتیی ئاوە، بەڵام بە یەک پشکنین ناتوانرێت هۆکار یان مردنی بەکتریا بسەلمێنرێت. تا کارەبا دێتەوە، ئەگەر پەمپی پاتریت هەیە هەوا بدە بە حەوزەکە و ماددەکانی فلتەر لە ئاوی حەوزەکە لە شوێنێکی هەوادراو بهێڵەوە. کە کارەبا هاتەوە، دڵنیا ببە ئاو بە فلتەرەکەدا دەڕوات، ئەمۆنیا و نایترایت بپشکنە و لە چەند ڕۆژی داهاتووشدا چاودێرییان بکە.",
    },
    stoppedFilter: {
        sources: [powerOutages, waterQuality],
        ar: "بالحوض اللي فلتره متوقف، وفّر تهوية وحركة سطح المي هسه إذا أكو سمچ، وخلي ميديا الفلتر مغمورة بمي الحوض بمكان مهوّى. تحقق إذا أكو مي يطلع من مخرج الفلتر. إذا ماكو تدفّق، اتبع تعليمات موديله لإعادة التشغيل وافصل الكهرباء عنه قبل لمسه أو فحص أجزائه. من يرجع يشتغل، تأكد من تدفق المي وافحص الأمونيا والنتريت. إذا نحتاج نحدد سبب العطل، شنو نوع الفلتر وشكد صارله متوقف؟",
        en: "In the tank whose filter has stopped, maintain aeration and surface movement now if fish are present. Keep the filter media submerged in aerated tank water. Check for water coming out of that filter. If there is no flow, follow its model-specific restart instructions and unplug it before handling or inspecting its parts. After flow resumes, check ammonia and nitrite. Which filter model is it, and how long has it been off?",
        ckb: "لەو حەوزەی فلتەرەکەی کار ناکات، ئەگەر ماسی تێدایە هەوادان و جوڵەی ڕووی ئاو بپارێزە. ماددەکانی فلتەر لە ئاوی هەوادراوی هەمان حەوزدا بهێڵەوە. ببینە ئاو لە دەرچەی فلتەر دەردەچێت یان نا. ئەگەر ئاو ناڕوات، بەپێی ڕێنمایی مۆدێلەکە دایگیرسێنەوە و پێش دەستدان یان پشکنینی بەشەکان کارەبای لێ ببڕە. دوای گەڕانەوەی جوڵەی ئاو، ئەمۆنیا و نایترایت بپشکنە. جۆری فلتەرەکە چییە و چەندە کار ناکات؟",
    },
    restored: {
        sources: [powerOutages, waterQuality, environmentalHazards],
        ar: "بعد رجوع الكهرباء تأكد أن المي يعبر ميديا السامب والسطح يتحرك. خلّي الميديا الناضجة بمكانها. الريحة وصفاء المي وحدهن ما يبيّنن كفاءة الفلترة. افحص الأمونيا والنتريت اليوم وراقب اتجاه القراءات بالأيام الجاية. إذا انرصد واحد منهن، بدّل جزء من المي بمي معالج للكلور والكلورامين وقريب من حرارة الحوض وأعد الفحص. القراءة وحدها ما تثبت موت البكتيريا.",
        en: "After power returns, check for water flowing through the filter media and surface movement. Keep the established media. Smell and clarity alone cannot show whether biofiltration is working. Test ammonia and nitrite today and track them over the next few days. If either is detected, make a partial change with temperature-matched water conditioned for chlorine and chloramine, then retest. A single reading cannot prove bacterial loss.",
        ckb: "دوای گەڕانەوەی کارەبا دڵنیابە ئاو بە ماددەکانی فلتەردا تێدەپەڕێت و ڕووی ئاو دەجوڵێت. ماددە جێگیرەکانی فلتەر بهێڵەوە. تەنها بە بۆن و ڕوونیی ئاو نازانرێت فلتەرەکە چۆن کار دەکات. ئەمڕۆ ئەمۆنیا و نایترایت بپشکنە و بۆ چەند ڕۆژی داهاتوو چاودێریان بکە. ئەگەر هەریەکیان دۆزرایەوە، بەشێک لە ئاوەکە بە ئاوی هاوگەرمی چارەسەرکراو بۆ کلۆر و کلۆرامین بگۆڕە و دووبارە بیپشکنەوە. یەک پشکنین مردنی بەکتریا نایسەلمێنێت.",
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
        ckb: "ئاوی لێڵ و سەوز زۆرجار ڕەنگەکەی لە قەوزەی ناو ئاوەوە دێت. بپشکنە ئایا تیشکی ڕاستەوخۆی خۆر دەگاتە حەوزەکە یان ڕووناکییەکە ماوەیەکی زۆر هەڵدەکرێت.",
    },
} satisfies Record<string, Record<Locale, string>>;

function normalize(text: string): string {
    return text.toLowerCase().normalize("NFKC").replace(/[\u064B-\u065Fـ]/gu, "").replace(/[إأآ]/gu, "ا");
}

const gasping = /(?:[يت]لهث|[يت]تنفس بسرع|ياخذ(?:ون)? نفس بصعوب|\bgasp(?:s|ing)?\b|breath(?:es|ing) (?:fast|rapidly)|بە زەحمەت هەناسە)/u;
// Negation applies to an observation, not automatically to every fish in the message.
const observationBreak = /[.!?؟،,؛;]|\s+(?:بس|لكن|ولكن|بينما|بەڵام|but|whereas|although|while|except)\s+/u;
const deniesGasping = /(?:ما |مو |لا |بدون )(?:دا )?(?:[يت]لهث|[يت]تنفس بسرع|[يت]فتح.{0,10}(?:حلك|حلق|حلگ|فم))|(?:ماكو|ولا) (?:سم[كچ](?:ة|ه)? )?(?:دا )?[يت]لهث|(?:not |no |never |isn['’]t |aren['’]t |stopped )(?:gasping|breathing (?:fast|rapidly)|opening (?:its|their) mouths?)|\b(?:none of (?:my |the |these )?fish|no (?:fish|signs of (?:fish )?)) (?:are |is )?gasp|هەناسەدانی ئاسایی/u;
const outage = /(?:انقطع|انقطاع|طفت|مقطوع|انطفت|انفصل|فصلت).{0,18}(?:كهربا|الكهرب)|(?:الكهربا|الكهرباء|الكهربه|التيار).{0,12}(?:انقطع|مقطوع|طفت|فصل)|power (?:cut|outage|failure|went out|was off)|(?:lost|without) power|کارەبا.{0,12}(?:بڕا|بڕان)|بڕانی کارەبا/u;
const deniesOutage = /(?:ما |لم )(?:طفت|انقطع|تنقطع)|power (?:is |was )?(?:not|never) (?:off|out)/u;
const aquarium = /حوض|سم[كچ]|اسماك|اكواريوم|فلتر|سامب|ميديا|\b(?:tank|aquarium|fish|filter|sump|media)\b|حەوز|ماسی|فلتەر/u;
const unusualHazard = /تسمم|نفق|نفوق|ميت[ةه]|يموت|مات|نزيف|صابون|مبيد|دواء|جرع[ةه]|\b(?:poison|soap|bleach|overdose|dying|died|dead|medicine|dose)\b|ژەهر|دەرمان|مردوو|دەمرن/u;
const cloudy = /(?:عكر|متكدر|مغبش|غبش|مغوش|مثل الحليب|\b(?:cloudy|murky|milky|turbid)\b|لێڵ)/u;
const deniesCloudiness = /(?:مو|مش|غير|بدون) (?:عكر|مغوش|غبش)|ما (?:صار|يصير) عكر|\b(?:isn['’]t|not|never) (?:cloudy|murky|milky)\b|لێڵ نییە/u;
const surfaceBreathing = /(?:السطح|للسطح|عالسطح|سطح المي).{0,32}(?:يفتح|تفتح).{0,10}(?:حلك|حلق|حلگ|فم).{0,10}(?:بسرع|باستمرار)|(?:at|to) the surface.{0,35}(?:opening|opens?) (?:its|their) mouths? (?:rapidly|quickly)/u;
const pastGasping = /(?:كان(?:ت|وا)?|جان(?:ت|وا)?) (?:دا )?[يت]لهث|\b(?:was|were) (?:gasping|breathing (?:fast|rapidly))/u;
const nowRecovered = /(?:هسه|الان).{0,24}(?:طبيعي|ما (?:دا )?[يت]لهث)|\bnow.{0,24}(?:normally|no longer gasping|not gasping)/u;
const powerRestored = /(?:رجعت|ردت|عادت) (?:هسه )?(?:ال)?كهرب|(?:ال)?كهرب(?:اء|ا|ه) (?:هسه )?(?:رجعت|ردت|عادت)|\bpower (?:is |has |just |was )*(?:come |came )?(?:back|restored)\b|کارەبا (?:هاتەوە|گەڕایەوە)/u;
const restoredFollowup = /^(?:رجعت هسه|هسه رجعت|it['’]?s back now|it came back|هاتەوە ئێستا)(?:[ ،,.!]|$)/u;
// Iraqi طافي can mean switched off or floating. Use the operating contrast for
// the former, while an explicit surface position stays a separate question.
const filterNotRunning = /فلتر(?:ه|ي|نا)? (?:متوقف|مطف[يىا]|ما (?:دا )?يشتغل|توقف عن العمل)|\bfilter (?:has stopped|stopped (?:working|running)|is (?:turned |switched )?off(?=[,.?!]|$)|is not (?:working|running)|isn['’]t (?:working|running))\b|فلتەرە?کە? کار ناکات/u;
const offOrFloating = /(?:فلتر(?:ه|ي|نا)?|الثاني) طافي/u;
const operatingContext = /يشتغل|شغال|ما(?:كو| يطلع) (?:دفع|جريان|مي)|ما يدور/u;
const floatingPosition = /يطفو|(?:طافي|عائم).{0,12}(?:سطح|فوك|فوگ|فوق|عالمي|على (?:المي|الماء)|وجه (?:المي|الماء))|\bfloating\b/u;
const mortality = /(?:سم[كچ](?:تي|ة|ه|ي)?|اسماك).{0,10}(?:ميت(?:[ةه])?(?:[؟?.,،\s]|$)|مات|دا يموت)|(?:مات(?:ت)?|دا يموت) (?:ال)?سم[كچ]|\bfish (?:are dying|died|have died)\b|ماسی.{0,10}(?:مردووە|دەمرن)/u;
const deniesMortality = /(?:ماكو|بدون|ما في|ما عندي|ماكو عندي).{0,12}(?:سم[كچ].{0,6}ميت|نفوق)|\bno (?:dead fish|deaths)\b/u;
const spill = /(?:رشيت|رشيته|طاح|وكع|دخل|ضفت|انكب|سكبت|نزل).{0,20}(?:مبيد|منظف|صابون|مبيض|كلوركس)|(?:مبيد|منظف|صابون|مبيض|كلوركس).{0,14}(?:طاح|دخل|وكع|انكب)|(?:spilled|sprayed|added).{0,25}(?:pesticide|insecticide|bleach|soap|cleaner)|(?:bleach|insecticide|pesticide) overdose/u;
const deniesSpill = /(?:ما |ماكو |مو |بدون |لم )(?:رشيت|طاح|دخل|ضفت|انكب)|\b(?:not|never) (?:spilled|sprayed|added)\b/u;
const hazeOutsideWater = /(?:عين|عيون|عدس|كزاز|زجاج|عدسة|غيوم|سماء|\b(?:eyes?|glass|lens|sky)\b|چاو|شووشە)/u;

export interface ReviewedCare {
    guidance: string;
    sources: string[];
    equipmentSafety?: EquipmentSafetyTopic | EquipmentFitTopic | FeedingTopic;
    urgent: boolean;
    canFallback: boolean;
    fallbackGuidance?: string;
    acceptsModelReply?: (answer: string) => boolean;
}

export function reviewedCareFor(message: string, history: ChatMessage[], locale: Locale): ReviewedCare | undefined {
    const text = normalize(message);
    const previous = history.filter(turn => turn.role === "user").at(-1);
    const lastQuestion = normalize(previous?.content ?? "");
    const responseLanguage = shrimpQuestionLanguage(message, shrimpQuestionLanguage(lastQuestion, locale));
    const speciesCare = goldfishCareFor(message, history, responseLanguage);
    const previousOutage = outage.test(lastQuestion) && !deniesOutage.test(lastQuestion);
    const restored = powerRestored.test(text) || (previousOutage && restoredFollowup.test(text));
    const aquariumContext = !!speciesCare || aquarium.test(text) || (aquarium.test(lastQuestion)
        && (restored || /^(?:المي|الماء|السم[كچ]|the water|they |it |ئاوەکە|ماسییەکان)/u.test(text)));
    const definition = filterMediaDefinition(message, responseLanguage);
    const ceramic = /سيراميك|سیرامیک|ceramic rings/u.test(text);
    const mediaTopic = ceramic && (aquariumContext || /اسفنج|ئیسفەنج|سفەنج|sponge|filter foam|حلقات السيراميك/u.test(text));
    const feeding = reviewedFeeding(message, lastQuestion, responseLanguage);
    const nitrite = measuredNitrite(message, lastQuestion, responseLanguage);
    const equipment = reviewEquipmentFit(message, lastQuestion, responseLanguage) ?? reviewEquipment(message, lastQuestion, responseLanguage, history);
    if (!aquariumContext && !definition && !mediaTopic && !equipment && !nitrite && !feeding) return;

    // Arabic word boundaries differ from ASCII; spaces or end of input delimit these follow-ups.
    const outageFollowup = previousOutage && /^(?:(?:اي|نعم|yes)[ ،,]+)?(?:الفلتر (?:هو )?سامب|(?:الميديا|ميديا الفلتر) مغمور[ةه]|the media (?:is|was) submerged)(?:\s|$|[.,،؟?])/u.test(text);
    const immediateHazard = (mortality.test(text) && !deniesMortality.test(text)) || (spill.test(text) && !deniesSpill.test(text));
    const recovered = nowRecovered.test(text);
    const reportsGasping = text.split(observationBreak).some(clause =>
        (gasping.test(clause) || surfaceBreathing.test(clause))
        && !deniesGasping.test(clause) && !(recovered && pastGasping.test(clause)));
    if (nitrite && !immediateHazard) return nitrite;
    if (equipment && !immediateHazard && !reportsGasping &&
        equipment.equipmentSafety === "backupAir") return equipment;
    const topic = immediateHazard ? "emergency"
        : reportsGasping ? "gasping"
        : restored && (previousOutage || outage.test(text) || /ميديا|سامب|يراقب|اراقب|monitor|filter media|sump/u.test(text)) ? "restored"
        : ((outage.test(text) && !deniesOutage.test(text)) || outageFollowup) ? "outage"
        : !floatingPosition.test(text) && (filterNotRunning.test(text) || (offOrFloating.test(text) && operatingContext.test(text))) ? "stoppedFilter"
        : cloudy.test(text) && !deniesCloudiness.test(text) && !hazeOutsideWater.test(text) && !unusualHazard.test(text) ? "cloudy" : undefined;
    if (!topic) {
        if (feeding) return feeding;
        if (equipment) return equipment;
        if (!definition && !mediaTopic) return speciesCare;
        return {
            guidance: definition ?? filterMediaGuidance(responseLanguage),
            sources: [waterQuality, shrimpCareSources.filterMedia],
            urgent: false,
            canFallback: !!definition,
        };
    }
    let guidance = care[topic][responseLanguage];
    if (topic === "cloudy") {
        const colour = /اخضر|خضرا|خضره|خضرة|\bgreen\b|سەوز/u.test(text) ? "green" : "general";
        guidance = cloudyAppearance[colour][responseLanguage] + " " + guidance;
    }
    return {
        guidance: speciesCare ? guidance + " " + speciesCare.guidance : guidance,
        sources: [...new Set<string>([...care[topic].sources, ...(speciesCare?.sources ?? [])])],
        urgent: topic === "emergency" || topic === "gasping",
        canFallback: true,
        fallbackGuidance: guidance,
    };
}
