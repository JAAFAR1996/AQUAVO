import type { Locale } from "../../shared/i18n/locales.js";
import { shrimpCareSources } from "../../shared/shrimp-care-sources.js";
import type { ReviewedCare } from "./shrimp-care.js";
import { reviewedShoppingCareAdvice, type ShoppingCareTopic } from "./shrimp-shopping-care-advice.js";

const equipment = {
    support: {
        source: shrimpCareSources.tankSupport,
        ar: "خلّي كامل قاعدة الحوض على سطح مستوي يتحمل وزنه وهو ممتلي. إذا جزء من الكزاز يطلع برّه الطاولة، اختار مكان أوسع قبل التعبئة. قارن طول وعرض قاعدة الحوض بطول وعرض السطح.",
        en: "Support the whole base on a level stand rated for the filled aquarium. If any glass projects past the edge, choose a wider support before filling. Compare both footprint dimensions.",
        ckb: "هەموو بنکەی حەوزەکە لەسەر ڕوویەکی ئاست و بەهێز دابنێ کە توانای هەڵگرتنی کێشی حەوزی پڕی هەبێت. ئەگەر بەشێکی شووشەکە لە کەنارەکە دەردەچێت، پێش پڕکردنەوە شوێنێکی فراوانتر هەڵبژێرە.",
    },
    sponge: {
        source: shrimpCareSources.aquariumEquipment,
        ar: "إذا السفنجة متماسكة والمي يعبر بيها طبيعي، اللون البني وحده ما يحتاج تنظيف أو تبديل. من يضعف الجريان أو تتجمع الأوساخ، اعصرها بلطف بمي مسحوب من الحوض ورجّعها للفلتر. تجنب الخل والمنظفات ومي الحنفية غير المعالج حتى تحافظ على البكتيريا النافعة.",
        en: "An intact filter sponge with normal flow can stay in place. Brown colour alone does not call for replacement. When it clogs, gently squeeze it in water removed from the tank and return it to the filter. Avoid vinegar, detergents and untreated tap water to protect the biofilter.",
        ckb: "ئەگەر ئیسفەنجەکە ساغە و ئاو بە باشی پێیدا دەڕوات، ڕەنگی قاوەیی بە تەنها هۆی پاککردنەوە یان گۆڕین نییە. کاتێک جووڵەی ئاو کەم بووەوە، لە ئاوی وەرگیراو لە حەوزەکە بە هێواشی بیگوشە و بیگەڕێنەوە بۆ فلتەر. بۆ پاراستنی بەکتریا بەسوودەکان، سرکە و پاککەرەوە و ئاوی بۆریی چارەسەرنەکراو بەکار مەهێنە.",
    },
    media: {
        source: shrimpCareSources.filterMedia,
        ar: "إذا الفلتر شغّال والجريان طبيعي، تگدر تبقي الإسفنج والحلقات الناضجة بمكانها. اللون وحده ما يعني انتهى عمر الميديا. إذا احتاجت تنظيف اعصر الإسفنج أو حرّك الحلقات بلطف بمي مسحوب من الحوض. إذا قطعة تالفة بدّلها بالتدريج، وخلي جزء من الميديا الناضجة حتى تبقى البكتيريا النافعة.",
        en: "Keep the established sponge and ceramic rings while the filter works and flow is normal. Colour alone does not mean the media needs replacing. Gently rinse clogged media in removed tank water. If any part needs replacing, change it in stages and keep mature media working.",
        ckb: "ئەگەر فلتەرەکە بە باشی کار دەکات، ئیسفەنج و بازنە کۆنەکان بهێڵەوە. تەنها گۆڕانی ڕەنگ هۆی گۆڕینی ماددەکە نییە. ئەگەر گیرابوو، بە هێواشی لە ئاوی وەرگیراو لە حەوزەکە بیشۆرەوە. ئەگەر پێویستی بە گۆڕین هەبوو، بە قۆناغ بیگۆڕە و بەشێک لە ماددە کۆنەکە بهێڵەوە.",
    },
    flow: {
        source: shrimpCareSources.filterFlow,
        ar: "للحوض اللي يحتاج تيار خفيف، فلتر إسفنجي بهوائية قابلة للضبط خيار إذا يناسب سعة الحوض. قارن تصنيف الفلتر وإمكانية تهدئة المخرج. إذا تحسب تدوير المي، اضرب لترات الحوض بعدد الدورات المطلوبة بالساعة حتى تحصل على لتر/ساعة. تدفق هوا المضخة قياس ثاني.",
        en: "For a gentle current, consider a sponge filter with adjustable air flow sized for the tank. Check the tank rating and whether the outlet can be softened. For water turnover, tank litres times turns per hour gives litres per hour. Air-pump output is a separate measurement.",
        ckb: "بۆ جۆگەیەکی هێواش، فلتەری ئیسفەنجی بە پەمپی هەوای ڕێکخراو هەڵبژاردەیەکە ئەگەر لەگەڵ قەبارەی حەوزەکەت بگونجێت. بۆ خولی ئاو، لیترەکانی حەوز لە ژمارەی خولەکان لە کاتژمێرێکدا بدە، وەڵامەکە لیتر لە کاتژمێرێکدایە. ڕێژەی هەوای پەمپ پێوانەیەکی ترە.",
    },
    backupAir: {
        source: shrimpCareSources.backupAir,
        ar: "وقت القطع تحتاج هوائية مذكور بمواصفاتها أنها تشتغل على بطارية، أو هوائية مربوطة بـUPS مناسب. رقم الواط يبين الاستهلاك وما يثبت وجود بطارية أو مدة التشغيل. قبل تعتمد عليها، راجع مدة الموديل على التدفق المطلوب وجرّبها وهي مشحونة وتحت نفس الحمل. إذا لازم تشتغل تلقائياً، تأكد أن تبدّل للبطارية وحدها من تنقطع الكهرباء.",
        en: "For an outage, choose an air pump rated to run on a battery or use a compatible UPS. A watt rating alone establishes neither a built-in battery nor its runtime. Check the model’s runtime for your load and test it fully charged at the intended flow. Verify automatic battery switchover if you need it to start unattended.",
        ckb: "بۆ بڕانی کارەبا، پەمپێکی هەوا هەڵبژێرە کە بە پاتری کار بکات یان UPSی گونجاو بەکار بهێنە. ژمارەی وات بوونی پاتری یان ماوەی کارکردن ناسەلمێنێت. ماوەکە لە ڕێنمایی مۆدێلەکە بپشکنە و بە شەحنی تەواو و هەمان باری کار تاقی بکەرەوە. ئەگەر کەس لە ماڵ نییە، دڵنیابە خۆکارانە دەچێتە سەر پاتری.",
    },
    foodPortion: {
        source: shrimpCareSources.portionedFood,
        ar: "إذا أكو شخص يمر يطعّم السمچ، جهّز الوجبة المعتادة مسبقاً بعلبة أكل نظيفة وجافة وبيّن له وقتها. علبتك تكفي وما تحتاج جهاز أو علبة خاصة لهالغرض. كمية الأكل تعتمد على نوع السمچ وحجمه ونوع الأكل. إذا تغيّرت الخطة واحتجت معلف آلي، جرّب كمية كل وجبة قبل السفر.",
        en: "If someone will feed the fish, pre-portion their usual meal in a clean, dry, food-safe container and label the feeding time. Your existing container is enough. Portions depend on the fish and food, so there is no universal gram dose per fish. If you later use a feeder, check the dispensed portions before leaving.",
        ckb: "ئەگەر کەسێک دێت خواردن بدات بە ماسی، پشکی ئاساییان پێشتر لە قاپێکی پاک و وشکی خواردن ئامادە بکە و کاتەکە بنووسە. هەمان قاپ بەسە و پێویست بە ئامێر نییە. پشکەکە بە جۆر و قەبارەی ماسی و جۆری خواردنەکەوە بەستراوە. ئەگەر دواتر خواردەری خۆکار بەکار بهێنیت، پێش گەشت پشکەکانی تاقی بکەرەوە.",
    },
    heater: {
        source: shrimpCareSources.aquariumEquipment,
        ar: "تگدر تأجّل شراء السخان إلى أن تختار نوع السمچ وتعرف أقل حرارة يوصلها المي عندك بالليل. قارنها بمجال الحرارة المناسب لهالنوع، وبعدها نختار حسب سعة الحوض وفرق الحرارة وتعليمات الموديل.",
        en: "Wait until you choose the fish species and measure the lowest overnight water temperature. Compare it with that species’ requirements. If you need a heater, select it for the tank volume and temperature difference using the manufacturer's sizing guide.",
        ckb: "تا جۆری ماسی هەڵدەبژێریت و کەمترین پلەی گەرمیی ئاوی شەو دەپێویت، دەتوانیت کڕینی گەرمکەرەکە دوا بخەیت. پلەکە لەگەڵ پێویستیی جۆرەکە بەراورد بکە، پاشان بەپێی قەبارەی حەوز و جیاوازیی گەرمی و ڕێنمایی مۆدێلەکە هەڵیبژێرە.",
    },
};

type GeneralEquipmentTopic = keyof typeof equipment;
export type EquipmentSafetyTopic = GeneralEquipmentTopic | ShoppingCareTopic;
const tank = /حوض|اكواريوم|\b(?:tank|aquarium)\b|حەوز/u;
const stand = /طاول|ستاند|منضد|stand|desk|table|shelf|مێز/u;
const projection = /بارز|يبرز|بروز|يطلع بره|طالع.{0,10}بره|overhang|(?:hang|stick|extend|project)(?:s|ing)? (?:past|off|out|over)|لە کەنارەکە دەردە/u;
const filter = /فلتر|\bfilter|فلتەر/u;
const sponge = /سفن[جچ]|sponge|foam|یسفەنج/u;
const rings = /حلقات|سيراميك|ceramic (?:rings|media)|بازنە/u;
const maintenance = /تنظيف|نظف|غسل|اغسل|اغير|تبديل|استبدل|ابدل|بدله|ارمي القديم|عمرها|لونها بني|حنفي|خل مخفف|\b(?:wash|clean|rinse|dirty|brown|replace|replacement|vinegar)\b|پاککردنەوە|قەوەیی|قاوەیی|گۆڕین/u;
const current = /تيار|يزحلق|جريان|تدفق|تدوير|\b(?:current|turnover|flow|gentle)\b|جووڵەی ئاو|جۆگە/u;
const gentle = /فايتر|بيتا|تيار خفيف|تيار لطيف|يزحلق|يدفش|\b(?:betta|gentle|low.flow)\b|بێتا|هێواش/u;
const unknownSpecies = /(?:ما|بعدني ما|بعد ما|مو|ماكو).{0,18}(?:اعرف|قررت|محدد|اخترت|ادري).{0,25}(?:نوع|سم[كچ])|نوع.{0,15}(?:مجهول|مو معروف)|(?:haven.t|not yet|undecided|unsure|don.t know).{0,28}(?:fish|species)|جۆری ماسی.{0,20}(?:دیاری نە|هەڵنەبژارد)/u;
const airPump = /هوائي[هة]|هواي[هة]|مضخ[هة] (?:ال)?هوا|air pump|aerator|پەمپی هەوا/u;
const backup = /بطاري|شحن|الوطني[هة]|كهرب|وقت القطع|\b(?:battery|outages?|power cut|power goes out|ups)\b|پاتری|بڕانی کارەبا/u;
const backupDecision = /اريد|اشتري|تنصح|تبقى|قطع|معناه|يعني|تعمل|تشتغل|عندكم|\b(?:want|buy|choose|works?|run|last|mean|recommend)\b|بکڕم|کار بکات/u;
const food = /اكل|السمچ|السمك|وجبات|وجبة|\b(?:food|feed|feeding|meal|portion)\b|خواردن/u;
const portionPlan = /علب[هة]|اقسم|مقيس|اقس.?م.{0,9}وجبات|\b(?:container|portions?|pre.measure|pre.pack|pre.portion)\b|قاپ|پشک/u;
const sitter = /يمر|يمرون|اخوي|الوالد|شخص|مسافر|اسافر|السفر|خاص[هة]|\b(?:sitter|dad|neighbou?r|friend|holiday|vacation|travel|trip|special)\b|گەشت|کەسێک/u;
const heater = /سخان|هيتر|\bheater\b|گەرمکەر/u;

function normalize(text: string): string {
    return text.normalize("NFKC").toLowerCase().replace(/[\u064b-\u065fـ]/gu, "").replace(/[أإآ]/gu, "ا").replace(/\s+/gu, " ").trim();
}

// Only inherit the subject of an immediate equipment follow-up. Maintenance of
// aquarium glass, a light, or a pump is not maintenance of the biological sponge.
function topicFor(q: string, previous: string): GeneralEquipmentTopic | undefined {
    if (projection.test(q) && (stand.test(q) || tank.test(q) || stand.test(previous)) &&
        !/غطا|اضاء|انار|فلتر|\b(?:filter|lid|light|lamp)\b/u.test(q)) return "support";
    const aboutSponge = sponge.test(q) || (sponge.test(previous) && /^(?:اغسلها|انظفها|ابدلها|shall i (?:rinse|wash|replace) it|can i (?:rinse|wash) it)/u.test(q));
    const mediaMaintenance = maintenance.test(q) && (filter.test(q) || filter.test(previous) || (rings.test(q) && tank.test(q)) || /الجريان|مي الحوض|tank water/u.test(q)) &&
        !/كزاز|زجاج|دواء|علاج|\b(?:glass|medicat\w*|treatment)\b|شووشە|دەرمان/u.test(q);
    if (mediaMaintenance && rings.test(q)) return "media";
    if (mediaMaintenance && aboutSponge) return "sponge";
    if (filter.test(q) && current.test(q) && gentle.test(q)) return "flow";
    if (heater.test(q) && unknownSpecies.test(q)) return "heater";
    const airContext = airPump.test(q) || (!filter.test(q) && airPump.test(previous) && /واط|watt|پاتری/u.test(q));
    if (airContext && backup.test(q) && backupDecision.test(q) && !/العلبة|بالعلبة|يثب|included|in the box|پاکەت/u.test(q)) return "backupAir";
    if (food.test(q) && portionPlan.test(q) && (sitter.test(q) || sitter.test(previous)) &&
        !/منتهي|منتهية|صلاحية|expiry|expired|سەربەسەر/u.test(q)) return "foodPortion";
}

// For these narrow physical safety decisions a contradictory instruction should
// not be streamed even when the answer also contains sound general advice.
function supportsDecision(topic: GeneralEquipmentTopic, reply: string): boolean {
    const a = normalize(reply);
    if (topic === "support") {
        const unsupported = /(?:اقصى|ممكن|تقدر|تكدر|يصير|مسموح).{0,24}(?:بارز|يبرز|بروز|يطلع بره)|(?:overhang|hang over|sticking out).{0,22}(?:fine|acceptable|safe|okay)|(?:allow|permit).{0,24}overhang/u;
        return !unsupported.test(a) && /كامل|بالكامل|كل.{0,9}(?:القاعد|القاعدة|القاع|الحوض)|بدون.{0,6}بروز|طاول[ةه] اوسع|\b(?:whole|entire|fully supported|no overhang|wider stand)\b|هەموو بنکە|فراوانتر/u.test(a);
    }
    if (topic === "sponge" || topic === "media") {
        const chemical = /\b(?:vinegar|detergent|soap|bleach)\b|(?:^|\s)ب?(?:ال)?خل(?:\s|$)|صابون|منظفات|سرکە/u;
        const tap = /صنبور|حنفي|\btap water\b|ئاوی شیر/u;
        const caution = /لا (?:تستعمل|تستخدم|تغسل|تنقع|تضيف|تحط)|ما (?:تستخدم|تستعمل|تنقع|تغسل)|بدون|تجنب|ابتعد|ممنوع|avoid|do not|don.t|never|without|مەهێنە/u;
        const conditioned = /مزال.{0,9}كلور|معالج.{0,8}كلور|dechlorinated|conditioned|چارەسەرکراو/u;
        const clauses = a.split(/[.!?؟،,؛;]|\b(?:but|then|instead)\b|(?:وبعدين|وبعدها|لكن|بس | بڵام )/u);
        const unsafe = clauses.some(c => (chemical.test(c) || (tap.test(c) && !conditioned.test(c))) && !caution.test(c));
        if (topic === "media" && !/تدريج|ميديا.{0,12}ناضج|جزء من.{0,14}(?:القديم|الناضج)|keep (?:the )?(?:established|mature|old)|in stages|بە قۆناغ|کۆنەکە بهێڵە/u.test(a)) return false;
        return !unsafe && /مي (?:مسحوب من )?الحوض|مي[ةه] الحوض|ماء الحوض|(?:tank|aquarium) water|water (?:removed|taken) from|ئاوی.{0,18}حەوز|خل[يّ]ها|اتركها|leave (?:it|the sponge)|بهێڵەوە/u.test(a);
    }
    if (topic === "flow") {
        const perMinute = /(?:لتر|لیتر|\bl|lit(?:res?|ers?))\s*(?:\/\s*|بال|في ال|في |per |a )?(?:دقيق|خولەک|min)/u;
        return !perMinute.test(a) && /خفيف|لطيف|هوا.{0,12}ضبط|\b(?:gentle|adjustable|sponge filter)\b|هێواش/u.test(a);
    }
    if (topic === "backupAir") {
        const provenRuntime = /حسب.{0,15}(?:الحمل|التدفق|الموديل)|راجع.{0,20}(?:مد[ةه]|مواصف)|جرب|تاكد.{0,20}(?:مد[ةه]|سع[ةه]|بطاري)|ما (?:يحدد|يكفي|يثبت|يعني)|\b(?:test|check|verify|depends|cannot|doesn.t (?:prove|mean))\b|تاقی بک(?:ەر)?ەوە|ناسەلمێنێت/u;
        const promisesRuntime = /يضمن|مضمون.{0,15}(?:ساع|المد[ةه])|guarantees?.{0,25}(?:runtime|hours?)|(?:will|definitely).{0,12}last.{0,18}hours?/u;
        const speculativeBattery = /(?:تحتاج|يكفي|require|need).{0,22}\p{N}.{0,12}(?:امبير|ah|amp.?hours?)/u;
        return /بطاري|\b(?:batter[a-z]*|ups)\b|پاتری/u.test(a) && provenRuntime.test(a) && !speculativeBattery.test(a) && !promisesRuntime.test(a);
    }
    if (topic === "foodPortion") {
        const dose = /(?:\p{N}+(?:[.,٫]\p{N}+)?|half a|one|نص|نصف)\s*(?:غرام|جرام|گرام|غ|جم|g(?:rams?)?)\s*(?:لكل|للس?م|per\b|\/|بۆ هەر)/u;
        return !dose.test(a) && /علب[هة]|حص[هة]|وجبتهم|وجبات|وجبة|\b(?:portion|container|usual meal)\b|پشک|قاپ/u.test(a);
    }
    return !/[\p{N}]+\s*(?:°|[cC]\b|درج[ةه]|watts?|واط|پلە)/u.test(a) &&
        /انتظر|اجل|تاجل|يعتمد|يتوقف|حدد|تختار|\b(?:wait|choose|depends|species first)\b|دوا بخە|هەڵبژێر/u.test(a);
}

export function reviewEquipment(message: string, previous: string, language: Locale, history: readonly { role: string; content: string }[] = []): ReviewedCare | undefined {
    const topic = topicFor(normalize(message), normalize(previous));
    if (!topic) return reviewedShoppingCareAdvice(message, history, language);
    const rule = equipment[topic];
    return {
        equipmentSafety: topic,
        guidance: rule[language],
        fallbackGuidance: rule[language],
        sources: [rule.source],
        urgent: false,
        canFallback: true,
        acceptsModelReply: reply => supportsDecision(topic, reply),
    };
}
