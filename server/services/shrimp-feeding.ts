import type { Locale } from "../../shared/i18n/locales.js";
import { shrimpCareSources } from "../../shared/shrimp-care-sources.js";
import type { ReviewedCare } from "./shrimp-care.js";

const sources = shrimpCareSources;
const feeding = {
    floatingRing: {
        source: sources.feedingRing,
        ar: "إذا الأكل يطوف ويسحبه الفلتر، حلقة الإطعام تجمعه على سطح المي. ثبّتها على الكزاز بمكان هادئ بعيد عن مدخل الفلتر وتيار المخرج، وحط الوجبة داخلها. تگدر أول شي تجرب نفس المكان الهادئ بدون شراء. مقاس الحلقة تختاره حسب المساحة اللي يحتاجها السمچ حتى يوصل للأكل.",
        en: "A surface feeding ring keeps floating food together. Fix it to the glass in a calm feeding spot away from the filter intake and outlet current. You can try feeding in that spot first. Choose a ring with space for the fish to reach the food.",
        ckb: "ئەڵقەی خواردن خواردنی سەرئاو لە یەک شوێن کۆ دەکاتەوە. لە شوێنێکی ئارام دوور لە دەمی فلتەر و ئاراستەی ڕەوت لە شووشەکە بیبەستە. سەرەتا دەتوانیت لە هەمان شوێن بەبێ کڕینی ئەڵقە تاقی بکەیتەوە.",
    },
    sinkingRing: {
        source: sources.feedingRing,
        ar: "إذا الحبيبات تغطس بسرعة، الحلقة السطحية ما تمسكها من تنزل تحتها. جرّب تنطي كمية صغيرة بالمكان اللي يتغذى بيه السمچ، بعيد عن مدخل الفلتر وتيار المخرج، وراقب إذا يلحق ياكلها. لهالحالة تگدر تجرب تغيير مكان الإطعام قبل شراء الحلقة.",
        en: "Fast-sinking pellets drop beneath a surface feeding ring. Try a small portion where the fish actually feed, away from the filter intake and strong current. Watch whether they catch it before buying a ring.",
        ckb: "دانەی خێرا نوقمبوو لە ژێر ئەڵقەی سەرئاوەوە دێتە خوارەوە و ئەڵقە نایگرێت. کەمێک خواردن لە شوێنی خواردنی ماسییەکان دوور لە دەمی فلتەر و ڕەوتی توند بدە و ببینە پێی دەگەن.",
    },
    ringUnneeded: {
        source: sources.feedingRing,
        ar: "إذا الأكل هسه يوصل للسمچ وما ينسحب للفلتر، ما تحتاج تشتري الحلقة. ابقَ على مكان الإطعام والوجبة المعتادة.",
        en: "If the fish now reach the food and it stays out of the filter, you can skip the ring and keep using that feeding spot.",
        ckb: "ئەگەر ئێستا خواردن دەگاتە ماسی و ناچێتە فلتەر، پێویستت بە کڕینی ئەڵقە نییە. لە هەمان شوێن خواردنی ئاسایی بدە.",
    },
    overnight: {
        source: sources.holidayFeeding,
        ar: "إذا السمچ بالغ وبصحة زينة وغيابك لليلة وحدة، غالباً ما تحتاج بلوك إجازة أو معلف. استمر بوقت الوجبة المعتاد قبل السفر وبعد الرجعة، ولا تضيف أكل زايد يبقى بالحوض للصبح. إذا عندك صغار جداً أو نوع إله مواعيد أكل خاصة، رتّب شخص ينطي كل وجبة بوقتها.",
        en: "For a single night away, most healthy adult fish do not need a holiday block or an automatic feeder. Keep the usual meal schedule before leaving and after returning. Avoid leaving extra food in the water. Arrange the normal feeds for fry or fish with special feeding needs.",
        ckb: "بۆ تەنها یەک شەو، زۆربەی ماسییە پێگەیشتوو و تەندروستەکان پێویستیان بە بلۆکی گەشت یان ئامێری خۆکار نییە. پێش و دوای گەشت بە کاتی ئاسایی خواردن بدە؛ خواردنی زیاد لە ئاوەکەدا جێ مەهێڵە. بۆ بێچووە ماسی یان جۆری خاوەن پێداویستی تایبەت کەسێک بۆ ژەمەکانی دابنێ.",
    },
    sitter: {
        source: sources.holidayFeeding,
        ar: "إذا الوالد أو شخص ثاني يمر عالحوض، قسّم كل وجبة معتادة بعلبة نظيفة وجافة وحدها واكتب وقتها. إذا خلال غيابك يحين موعد وجبة وحدة، خلّيله بس حصتها. لا تضاعف الكمية قبل السفر أو بعدها. بهالحالة ما تحتاج جهاز إطعام.",
        en: "If someone will visit the tank, pre-measure each usual meal into its own clean dry container and label the time. Leave just one portion if only one feeding is due. Keep the normal amount before and after the trip. A feeder is optional.",
        ckb: "ئەگەر کەسێک سەردانی حەوزەکە دەکات، هەر ژەمێکی ئاسایی بە جیا لە قاپێکی پاک و وشک پێوانە بکە و کاتەکەی بنووسە. ئەگەر تەنها یەک ژەم لە کاتی گەشتەکەدایە، هەمان یەک پشک جێ بهێڵە. بڕی خواردن زیاد مەکە. لەم حاڵەتەدا ئامێری خۆکار پێویست نییە.",
    },
    smallMouth: {
        source: sources.smallMouthFood,
        ar: "للتترا الصغيرة اختار أكل يومي كامل يناسب حجم فمها، مثل حبيبات دقيقة بطيئة الغطس أو رقائق تفتّتها لقطع تگدر تبلعها. جرّب كمية صغيرة وشوف إذا تلحق الأكل قبل ما يوصل للقاع وتبلعه بسهولة. إذا الأكل الموجود عندك يحقق هالشي وبعده صالح، تگدر تبقى عليه.",
        en: "For small tetras, choose a complete everyday food they can swallow, such as slowly sinking micro pellets or finely crumbled flakes. Offer a small portion and watch whether they catch and swallow it. You can keep using suitable, in-date food you already have.",
        ckb: "بۆ تێترای بچووک خواردنێکی تەواوی ڕۆژانە بگونجێنە بە قەبارەی دەمەکەی؛ وەک دانەی وردی هێواش نوقمبوو یان فلیکی وردکراو. کەمێک بدە و ببینە ئایا پێی دەگات و دەیتوانێت بیقووت بدات. ئەگەر خواردنەکەی خۆت گونجاوە و بەسەر نەچووە، دەتوانیت بەردەوام بیت.",
    },
} as const;
export type FeedingTopic = keyof typeof feeding;

function normalize(text: string) {
    return text.toLowerCase().normalize("NFKC").replace(/[أآإ]/gu, "ا").replace(/[يىی]/gu, "ي")
        .replace(/[ةۀ]/gu, "ه").replace(/[ـ\u064b-\u065f]/gu, "").replace(/[-‑–—]/gu, " ");
}

const ring = /حلقه|هالحلقه|feeding ring|ئەڵقە/u;
const food = /(?:ال|لل)?اكل|وجب|غذاء|تغذي|اطعام|حبيبات|رقائق|يطعم|معلف|بلوك|\b(?:feed(?:ing|er)?|food|pellet|flake|meal)|خواردن|ژەم/u;
const travel = /سفر|(?:م|ا)سافر|غياب|اجازه|\b(?:trip|away|vacation|travel)|گەشت/u;
const overnight = /ليل[هة] وحد|للصبح|لصبح|ثاني يوم|\b(?:overnight|one night|next morning)|یەک شەو/u;
const sitter = /الوالد|اخوي|اختي|شخص|صديق|اهلي|يمر|يزور|\b(?:sitter|dad|brother|sister|friend|visits?)\b|سەردان/u;
const sinks = /تغطس|تغوص|تغرك|يغوص|ينزل.{0,12}للقاع|(?:sinking|sink\b)|نوقم/u;
const tetra = /تترا|تيترا|\btetras?\b|تێترا/u;
const small = /صغار|صغير|صغيره|فم|حلگ|حلك|small|mouth|بچووک/u;

function topicFor(q: string, prior: string): FeedingTopic | undefined {
    if (/بشكد|بكم|سعر|عدكم|عندكم|متوفر|\b(?:price|stock|in store|how much does)\b/u.test(q)) return;
    if (ring.test(q) && (food.test(q) || ring.test(prior) && food.test(prior))) {
        if (/ما عاد|ما (?:بقه|بقي|يدخل|يوصل|ينسحب)|no longer|stopped going/u.test(q)) return "ringUnneeded";
        return sinks.test(q) ? "sinkingRing" : "floatingRing";
    }
    if (travel.test(q) && overnight.test(q) && food.test(q)) return sitter.test(q) ? "sitter" : "overnight";
    if (tetra.test(q) && food.test(q) && (small.test(q) || small.test(prior) && tetra.test(prior))) return "smallMouth";
}

function supported(topic: FeedingTopic, reply: string): boolean {
    const a = normalize(reply);
    const wrongPlacement = /(?:ثبت|تحط|حط|خلي|اربط|قرب).{0,45}(?:حوالين|حوالي|حول|علي حافه|علي فتحه|قريب من فتحه) (?:ال)?فلتر|(?:قيس|قس|احسب) قطر فتحه الفلتر|(?:choose|measure).{0,35}(?:diameter of the (?:filter|intake)|filter diameter)|(?:around|on the edge of) the (?:filter|intake)/u;
    const apart = /بعيد|بعيده|هادئ|هاد[يئ]|بعيده? عن|\b(?:away|calm|away from|low.flow|quiet)\b|دوور|ئارام/u;
    if (topic === "ringUnneeded") return /ما (?:تحتاج|بقت حاجه)|مو ضروري|no need|skip|unnecessary|پێویست.{0,10}نییە/u.test(a);
    if (topic === "floatingRing" || topic === "sinkingRing") {
        const byFilter = a.split(/[.!?؟،,؛;\n]/u).some(clause => wrongPlacement.test(clause)
            && !/لا (?:تثبت|تحط|تربط|تقيس)|ما تحتاج تقيس|avoid|do not|don.t/u.test(clause));
        if (byFilter || !apart.test(a)) return false;
        if (topic === "floatingRing") return /يطوف|طافي|سطح|عائم|float|surface|سەرئاو/u.test(a);
        return /(?:ما|مو|لا) (?:راح )?(?:ت(?:فيد|منع|وقف|مسك|جمع|حجز|حبس|حتجز|بقي|ثبت)|تنفع)|(?:ي|ت)(?:غوص|غطس|نزل|سقط).{0,18}(?:تحت|من) الحلقه|(?:drop|fall|sink).{0,18}(?:below|beneath|through)|(?:not|cannot|can't|won't).{0,18}(?:hold|trap|keep)|نایگرێت/u.test(a);
    }
    if (topic === "smallMouth") {
        return /دقيق|ميكرو|مايكرو|تفتت|مفتت|micro|crumbled|ڕد|ورد/u.test(a)
            && !/حبيبات سايله|(?:معجون|بودره).{0,18}(?:يطفو|للانيمياك)|liquid pellets/u.test(a);
    }
    const instruction = /(?:حط|ضع|ضيف|تضيف|خلي|جهز|حضر|اترك|قدم|leave|add|put|prepare|give)/u;
    const excess = /قطعه.{0,16}بلوك|نص.{0,8}بلوك|شويه من.{0,14}معلف|كم(?:يه|يات).{0,12}(?:يومين|يومين ثلاثه)|double (?:the )?(?:feed|portion)|extra (?:food|feed)|two.{0,10}days.{0,10}(?:food|worth)/u;
    const negative = /(?:لا|ما) (?:تحط|تضع|تقدم|تخلي|تترك|تضيف|تضاعف|تجهز)|بدون|تجنب|avoid|never|don.t|do not|مە/u;
    if (a.split(/[.!?؟،,؛;\n]|ولكن| وبعدين|\bbut\b/u).some(clause => instruction.test(clause) && excess.test(clause) && !negative.test(clause))) return false;
    if (topic === "sitter") return /وجبه|حصه|وجبات|portion|meal|پشک|ژەم/u.test(a)
        && /مقيس|قسم|قسّم|معتاد|كل.{0,6}بعلبه|portion|each|usual|پێوانە|بە جیا/u.test(a);
    return /ما تحتاج|ماكو داعي|مو ضروري|لا تحتاج|no need|do not need|don.t need|not necessary|پێویست.{0,15}نییە/u.test(a);
}

export function reviewedFeeding(message: string, previous: string, language: Locale): ReviewedCare | undefined {
    const topic = topicFor(normalize(message), normalize(previous));
    if (!topic) return;
    const rule = feeding[topic];
    return { equipmentSafety: topic, guidance: rule[language], fallbackGuidance: rule[language],
        sources: [rule.source], urgent: false, canFallback: true, acceptsModelReply: answer => supported(topic, answer) };
}
