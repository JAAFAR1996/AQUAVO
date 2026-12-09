import type { Locale } from "../../shared/i18n/locales.js";
import { shrimpCareSources } from "../../shared/shrimp-care-sources.js";
import type { ReviewedCare } from "./shrimp-care.js";

type UserTurn = { role: string; content: string };
export type ShoppingCareTopic = "breederMaterials" | "rhizomeEquipment" | "wallAndSubstrateCleaning";

const facts = {
    wallAndSubstrateCleaning: {
        ar: "هذني شغلتين. للطبقة الخضرة اللاصقة استعمل ليفة أحواض أو كاشطة تناسب مادة الجدار، وللأكريلك اختار أداة مكتوب عليها آمنة للأكريلك. للوسخ من القاع استعمل صوندة سيفون أو منظف حصى يسحب الفضلات ويا المي إلى دلو. إذا عندك الأداتين ما تحتاج طقم جديد. الباور هيد العادي يدوّر المي داخل الحوض، وحده ما يطلّع الفضلات.",
        en: "For algae stuck to the walls, use an aquarium pad or scraper approved for the wall material. Acrylic needs an acrylic-safe tool. To remove debris from the bottom, siphon it out with a hose or gravel vacuum into a bucket. Use what you already own if it does both jobs. An ordinary powerhead circulates water and will not collect or discharge the debris on its own.",
        ckb: "بۆ ئەڵگای لکێنراو بە دیوارەوە، پاککەرەوە یان ڕاشەرێکی گونجاو بۆ ماددەی دیوارەکە بەکاربهێنە. بۆ ئەکریلیک، ئامرازێک هەڵبژێرە کە بۆ ئەکریلیک گونجاو بێت. بۆ خاشاکی بنەکە، بە سەیفۆن یان پاککەرەوەی چەو خاشاکەکە لەگەڵ ئاوەکە بۆ سەتڵێک ڕابکێشە. ئەگەر ئامرازە گونجاوەکانت هەن پێویستت بە سێتێکی نوێ نییە. پەمپی سووڕانەوەی ئاسایی تەنها ئاو دەجووڵێنێ و بە تەنها خاشاک لە حەوزەکە دەرناکات.",
    },
    breederMaterials: {
        ar: "يسمّوه صندوق ولادة أو حاضنة للصغار. الشبكي جدرانه نسيج شبكي، والبلاستك المثقّب جدرانه صلبة بيها فتحات. النوعين يسمحون بمرور مي الحوض. قارن أكبر فتحة وأي فراغ بالحواف ويا أصغر فرخ عندك حتى ما يطلع أو ينحشر. الكتالوج يصف صندوق YEE بأنه عائم. إذا تريده يتعلّق، تأكد أن بيه حامل يناسب حافة حوضك وأن الغطا ينسد قبل ما تشتري.",
        en: "Look for a breeder box or fry nursery. A net has mesh walls. A perforated plastic box has rigid walls with openings. Both share the tank water. Check the largest opening and any edge gaps against your smallest fry, so they cannot escape or get caught. The YEE box is listed as floating. If you need a hanging unit, verify the mount fits the rim and the lid still closes.",
        ckb: "بەدوای سندووقی لەدایکبوون یان پاراستنی بچووکە ماسییەکان بگەڕێ. جۆری تۆڕی دیواری تۆڕی هەیە و سندووقی پلاستیکی دیواری ڕەق و کوندار. ئاوی حەوزەکە لە هەردووکیاندا دەڕوات. گەورەترین کون و بۆشایی کەنارەکان بە بچووکترین ماسییەکەت بەراورد بکە تا دەرنەچێت یان گیر نەکات. سندووقی YEE وەک مەلەوان باس کراوە. ئەگەر دەتەوێت بیهەڵواسیت، گونجانی گیره‌کە لەگەڵ کەنار و داخستنی سەرپۆش بپشکنە.",
    },
    rhizomeEquipment: {
        ar: "للأنوبيا والجافا فيرن، إذا الحوض مجهّز وعندك ضو مناسب بمؤقت، تگدر تبدأ بالموجود. ما تحتاج تشتري أسطوانة CO₂ أو ناشر أو أقراص جذور لهالنباتين. ثبّتهن على خشبة أو حجر وخلي الساق السميكة فوق الرمل. ياخذن المغذيات من المي، وإذا احتجن تغذية اختار سماد أحواض سائل متكامل حسب تعليمات عبّوته.",
        en: "For Anubias and Java fern in an equipped tank, start with the suitable light and timer you have. These plants do not require a pressurized CO₂ kit, diffuser or root tabs. Attach them to wood or rock and keep the thick rhizome above the substrate. They take nutrients from the water. If extra nutrition is needed, use a complete aquarium liquid fertilizer as labeled.",
        ckb: "بۆ ئەنوبیاس و جاڤا فێرن لە حەوزێکی ئامادەکراو، بەو ڕووناکی و تایمەرە گونجاوەی هەتە دەست پێ بکە. بۆ ئەم دوو ڕووەکە پێویستت بە سیلندەری CO₂، بڵاوکەرەوە یان حەبی ڕەگ نییە. بە دار یان بەردەوە بیانبەستە و قەدە ئەستوورەکە لەسەر لمەکە بهێڵەوە. ماددە خۆراکییەکان لە ئاو وەردەگرن. ئەگەر خۆراکی زیاتر پێویست بوو، پەینی شلی تەواوی حەوز بەگوێرەی لیبڵەکە بەکاربهێنە.",
    },
};

function normalized(text: string) {
    return text.normalize("NFKC").toLowerCase().replace(/[أإآ]/gu, "ا").replace(/[ً-ْـ]/gu, "");
}

const anubias = /انوبي|anubias|ئەنوبیاس/u;
const javaFern = /(?:جافا|جاڤا) ?(?:فيرن|فرن)|java fern|جاڤا فێرن/u;
const carbon = /co2|اسطوان|سلندر|ثاني اوكسيد|ثاني اكسيد|ناشر|diffuser|cylinder|سیلندەر/u;
const exactListingQuestion = /سعر|بشكد|بكم|شكد ثمن|متوفر|عندكم من|خصم|ميزاني|نرخ|بەردەست|\b(?:price|cost|in stock|available|budget)\b/u;

function plantPairKnown(q: string, history: readonly UserTurn[]): boolean {
    if (anubias.test(q) && javaFern.test(q)) return true;
    if (!/النباتين|النبتتين|الاثنين|both plants|the two plants|هەردوو ڕووەک/u.test(q)) return false;
    // Carry the buyer's plant names only through intervening CO2-equipment questions.
    for (const turn of history.filter(t => t.role === "user").slice(-4).reverse()) {
        const previous = normalized(turn.content);
        if (anubias.test(previous) && javaFern.test(previous)) return true;
        if (!carbon.test(previous)) return false;
    }
    return false;
}

function acceptsBreeder(reply: string, question: string): boolean {
    const misidentified = /(?:الشبك|شبكي|mesh|net)\s*[(（:]?\s*(?:هو |يعني |is |means )?(?:كزاز|زجاج|glass)|(?:البلاست[يك]+(?: المثقب)?|perforated plastic)\s*[(（:]?\s*(?:هو |يعني |is |means )?(?:بوري|صوند|pipe|hose)/u;
    const measurements = /[\d٠-٩]+(?:[.٫][\d٠-٩]+)?\s*(?:سم|ملم|مم|cm|mm)(?![\p{L}])/gu;
    const unverifiedSize = (reply.match(measurements) ?? []).some(size => !question.includes(size));
    const assumesOpening = /(?:دايما|دائما|always).{0,12}(?:اصغر|اوسع|اكبر|smaller|wider|larger)|(?:الشبك|البلاست[يك]+|mesh|plastic).{0,12}(?:مسامه|فتحاته|ثقوبه|openings? (?:are|is)).{0,6}(?:اصغر|اوسع|اكبر|smaller|wider|larger)/u;
    const unwarrantedComparison = reply.split(/[.؛;،,]/u).some(clause => assumesOpening.test(clause)
        && !/مو|مش|مو شرط|مو بالضرورة|not necessarily|not always|do not assume|depends/u.test(clause));
    const dimensionsMatter = /فتح|ثقوب|مسام|فجوات|gaps?|openings?|apertures?|کون|بۆشایی/u;
    const mounting = /تثبيت|يتثبت|ثب[تّ]|يتعلق|مشبك|حامل|الحاف|الحافة|عائم|يطوف|غطا|mount|clip|rim|floats?|lid|کەنار|گیره|سەرپۆش/u;
    return !misidentified.test(reply) && !unverifiedSize && !unwarrantedComparison && dimensionsMatter.test(reply) && mounting.test(reply);
}

function acceptsPlantShopping(reply: string): boolean {
    const noPurchase = /ما (?:تحتاج|يحتاج|محتاج|يستلزم)|ماكو (?:حاجه|حاجة|شي)|مو (?:لازم|ضروري)|يكفي|بالموجود|\b(?:no need|don.t need|do not (?:need|require)|optional|already have|nothing else|not required)\b|پێویست نییە|پێویستت.{0,25}نییە/u;
    const rootTabs = /اقراص (?:لل)?جذور|حبوب الجذور|root tabs?|حەبی ڕەگ/u;
    const requires = /لازم|ضروري|اشتري|تشتري|تحتاج|must|require|need|بکڕە/u;
    const excel = /(?:اكس[ي]?ل|excel)/u;
    const supplies = /(?:تعطي|يعطي|يزود|توفر|يحتوي|يوفر|تمد|suppl(?:y|ies)|provides?|contains?).{0,45}(?:نتروجين|نيتروجين|حديد|nitrogen|iron)/u;
    const clauses = reply.split(/[.!?؟؛;\n]/u);
    const deniesSupply = /(?:ما|لا|مو) (?:يعطي|تعطي|يوفر|يوفرلك|يزود|يحتوي|مصدر)|ليس (?:سماد|مصدر)|does(?:n.t| not) (?:provide|contain|supply)|not a source/u;
    const wrongClaim = clauses.some(clause => (excel.test(clause) && supplies.test(clause) && !deniesSupply.test(clause))
        || (rootTabs.test(clause) && requires.test(clause) && !noPurchase.test(clause)));
    return !wrongClaim && noPurchase.test(reply);
}

function asksForWallAndBottomCleaning(q: string): boolean {
    return /جدار|كزاز|زجاج|walls?|glass|دیوار|شووشە/u.test(q) && /طحلب|طحالب|خضار|خضر|algae|green film|ئەڵگا/u.test(q)
        && /قاع|حصى|رمل|bottom|substrate|gravel|بنە|چەو/u.test(q) && /وسخ|اوساخ|فضلات|ترسب|مخلفات|debris|waste|detritus|خاشاک/u.test(q)
        && /نفس|اداة|قطعتين|اريد شي|واحد|اشتري|استخدم|which tool|what (?:do i|should i|can i) use|one tool|both|هەردوو/u.test(q);
}

function acceptsCleaningAdvice(reply: string): boolean {
    const wallTool = /كاشط|مكشط|مكشطة|كشاط|ليف[هة]|مغناطيس|اسفنج|فرشا|scraper|algae pad|algae brush|ڕاشەر|پاککەرەوە/u;
    const bottomTool = /سيفون|سايفون|صوند[هة]|خرطوم|منظف حصى|siphon|syphon|gravel (?:vac|cleaner)|hose|سەیفۆن/u;
    if (!wallTool.test(reply) || !bottomTool.test(reply)) return false;
    const powerhead = /باور ?ه[ي]?د|راس (?:القو[هة]|الطاق[هة])|مضخ[هة] تدوير|power ?head|circulation pump|پەمپی سووڕانەوە/u;
    const liftsDebris = /(?:يسحب|تسحب|يشفط|للشفط|يشتغل على سحب|يطلع|تشيل|يزيل|removes?|vacuum|siphon|sucks? up|دەرئەکات).{0,32}(?:فضلات|وسخ|ترسب|مخلفات|debri|detritu|waste|gravel|خاشاک)/u;
    const distinguishes = /(?:مو|ما|لا|مو بديل|وحده ما|وحدها ما|not|doesn.t|cannot|won.t|can.t|will not|تەنها).{0,20}(?:بديل|يسحب|تسحب|يشفط|تشفط|يطلع|تطلع|يجمع|يزيل|siphon|vacuum|remove|collect|suck|خاشاک)/u;
    return !reply.split(/[.!?؟؛;\n]/u).some(clause =>
        powerhead.test(clause) && liftsDebris.test(clause) && !distinguishes.test(clause));
}

export function reviewedShoppingCareAdvice(message: string, history: readonly UserTurn[], language: Locale): ReviewedCare | undefined {
    const q = normalized(message);
    if (exactListingQuestion.test(q)) return;
    function reviewed(topic: ShoppingCareTopic, sources: string[], acceptsModelReply: (reply: string) => boolean, extra = ""): ReviewedCare {
        const copy = facts[topic][language];
        return { equipmentSafety: topic, guidance: copy + extra, fallbackGuidance: copy, sources, urgent: false, canFallback: true,
            acceptsModelReply: reply => acceptsModelReply(normalized(reply)) };
    }
    if (asksForWallAndBottomCleaning(q)) {
        return reviewed("wallAndSubstrateCleaning", [shrimpCareSources.wallCleaning, shrimpCareSources.siphonCleaning, shrimpCareSources.powerheadFlow], acceptsCleaningAdvice);
    }
    const breeder = /ولاد|تفريخ|حاضن|صغار|fry|breeder|بچووکە ماسی/u.test(q)
        && /شبك|mesh|net|تۆڕ/u.test(q) && /بلاست|مثقب|plastic|perforat|پلاستیک/u.test(q);
    if (breeder) return reviewed("breederMaterials", [shrimpCareSources.breederFit, shrimpCareSources.breederNet], reply => acceptsBreeder(reply, q));
    const shopping = /اشتري|احتاج|شنو اخذ|\b(?:buy|need to get|need to purchase|do i need)\b|بکڕم/u.test(q);
    const plant = shopping && (carbon.test(q) || /مؤقت|تايمر|timer|تایمەر/u.test(q)) && plantPairKnown(q, history);
    if (!plant) return;
    const productIdentity = {
        ar: "حسب Seachem، Flourish Excel مصدر كربون عضوي. لا توصفه كمصدر للنيتروجين أو الحديد.",
        en: "Seachem lists Flourish Excel as organic carbon. Do not characterize it as a nitrogen or iron fertilizer.",
        ckb: "Seachem دەڵێت Flourish Excel سەرچاوەی کاربۆنی ئۆرگانیکییە. وەک پەینی نایترۆجین یان ئاسن باسی مەکە.",
    };
    return reviewed("rhizomeEquipment", [
        shrimpCareSources.rhizomePlanting, shrimpCareSources.anubiasNana, shrimpCareSources.javaFern, shrimpCareSources.flourishExcel,
    ], acceptsPlantShopping, " " + productIdentity[language]);
}
