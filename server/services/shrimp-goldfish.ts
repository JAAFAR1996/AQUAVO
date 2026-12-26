import type { Locale } from "../../shared/i18n/locales.js";
import { shrimpCareSources } from "../../shared/shrimp-care-sources.js";
import type { ChatMessage } from "./gemini-ai.js";

const goldfish = /\bgold\s?fish\b|(?:[گكقج][وۆ][لڵ]د)\s*ف[يیێ]?ش|(?:سم[كچ](?:[هة]|ات)?|اسماك)\s*(?:ال)?ذهبي|ماسی(?:یە|ی)?\s*زێڕین|اوراندا|رانشو|\b(?:oranda|ranchu|ryukin|shubunkin)\b/u;
const temperature = /حرار|سخان|سخن|مئوي|انزله[ا]?|اخفضه[ا]?|ارفعه[ا]?|بالثلج|اخليها على|ابرد|ادفي|درجة|درجه|\b(?:temp(?:erature)?|heater|warm(?:er)?|cool(?:er)?|cold|degrees|heat(?:ing)?|cool it|lower it|raise it|ice cubes?)\b|°\s*[cfم]?|گەرمی|پلە/u;
const volume = /(?<!\p{L})(?:ب?ال)?(?:لتر|لیتر)|گال[ۆو]ن|غالون|جالون|(?:\d\s*(?:l\b|gal\b)|\b(?:litr(?:e|es)|liters?|gallons?|crowd(?:ed|ing)?|overstock(?:ed|ing)?|enough room|more room|tank size|stocking))|زحم|ازدحام|(?:حوض|مساح[هة]) (?:اوسع|اكبر|ضيق|صغير)|حجم الحوض|قەرەباڵغ|قەبارە/u;
const water = /امونيا|نتريت|نيتريت|تهوي|يلهث|يتنفس|تتنفس|ياخذ نفس|اوكسجين|\b(?:aerat(?:ion|e)|gasp(?:ing)?|ammonia|nitrite|oxygen)\b|ئەمۆنیا|نیتریت|نایترایت|هەوادان/u;
const photoOrLightTemperature = /حرار[ةه] (?:ال)?(?:لون|اضاء|ضو)|(?:color|colour|light) temperature|white balance|توازن الابيض|هاوسەنگیی سپی/u;
// Carry species only across a short chain of related user turns. A new fish or
// object must get its own evidence; a claim in a prior assistant reply is not a user fact.
const changedSubject = /بيتا|فايتر|تترا|جوبي|گوبي|دسكس|ديسكس|سيكليد|سكلد|روبيان|سلحفاة|حوض ثاني|الحوض الثاني|سمچ[هة] ثاني|سمك[هة] ثاني|\b(?:betta|guppy|guppies|tetra|discus|cichlid|shrimp|turtle|another tank|other tank|different tank|tropical fish)\b|ماسییەکی تر|حەوزێکی تر/u;
const nextStep = /^(?:[وف]?(?:هسه )?(?:شسوي|شنو اسوي|شنو (?:الخطوة|الحل)|شلون اتصرف)|(?:and )?what (?:now|next|should i do)|ئێستا چی بکەم|ئیدی چی بکەم)/u;
const commerce = /(?:سعر|بشكد|بكم|اشتري|متوفر|توصيل|خصم)|\b(?:buy|price|stock status|delivery|coupon)\b|نرخ|بەردەست/u;

function normalize(text: string): string {
    return text.normalize("NFKC").toLowerCase().replace(/[\u064b-\u065fـ]/gu, "").replace(/[أإآ]/gu, "ا")
        .replace(/[٠-٩]/gu, c => String(c.charCodeAt(0) - 0x660))
        .replace(/[۰-۹]/gu, c => String(c.charCodeAt(0) - 0x6f0))
        .replace(/٫/gu, ".").trim();
}

// A volume used for a change, a planned upgrade or one of several tanks
// is not enough evidence to publish a definitive stocking assessment.
function smallTankLitres(text: string): number | undefined {
    if (/بدل|تبديل|الحوضين|حوضين|راح|انوي|افكر|اخطط|ناوي|ل?كل سم|لكل (?:كولد|گولد)|للواحد|سابق|كان عندي|كانوا|نقلت|مو بحوض|مو حوض|ما عندي|مو \d|من حوض|اكو حوضين|مو عشرة|گالون|غالون|جالون|گالۆن|غدا|\b(?:change|replac\w*|buy|plan|upgrade|another|will|want|new|from|used to|not|hypothetical|per|each|gallons?|gal)\b|دەگۆڕم|دەمەوێت|بۆ هەر/u.test(text)) return;
    const q = text.replace(/(?:عشر[ةه]?|\bten\b|دە)\s+(?=ل[یي]?تر|lit(?:re|er)|l\b)/gu, "10 ");
    const litres = /\d+(?:\.\d+)?[\s-]*(?:ل[یي]?تر|lit(?:re|er)s?\b|l\b)/gu;
    if ([...q.matchAll(litres)].length !== 1) return;
    const beforeUnit = /(?:حوض(?:ي|ه|نا|ەکەم)?|حەوز(?:ەکەم|ێکی|ی)|tank|aquarium)\s+(?:(?:حجمه|سعته|مالتي|is|holds)\s+)?(\d+(?:\.\d+)?)\s*(?:ل[یي]?تر|l\b|lit(?:er|re)s?\b)/u;
    const beforeTank = /(?:^|\s)(\d+(?:\.\d+)?)[\s-]*(?:l\b|lit(?:er|re)s?\b)[\s-]*(?:tank|aquarium)\b/u;
    const match = beforeUnit.exec(q) ?? beforeTank.exec(q);
    const capacity = Number(match?.[1]);
    return capacity > 0 && capacity < 50 ? capacity : undefined;
}

const housingRisk = /ضيق|صغير|ما يكفي|ما يكفيهم|ما يسع|ازدحام|مزدحم|زحم|مو كافي|حمولة|\b(?:too small|overcrowd\w*|overstock\w*|cramped|undersized|not enough (?:space|room))\b|بچووک|قەرەباڵغ/u;
const waterAction = /تهوي|اكسجين|اوكسجين|حرك.{0,10}سطح|يحرك.{0,10}سطح|امونيا|نتريت|نيتريت|\b(?:aerat\w*|oxygen\w*|surface agitation|ammonia|nitrite)\b|هەوادان|ئۆکسجین|ئەمۆنیا|نیتریت|نایترایت/u;
const action = /افحص|فحص|اختبر|تحقق|قيس|شغل|خلي|حافظ|زيد|عزز|وفر|حرك|وجه|راقب|\b(?:test|check|monitor|measure|keep|run|maintain|aerate|increase|boost|add|provide|agitate)\b|بپشکنە|تاقی بک(?:ەر)?ەوە|بەکار بهێڵە|زیاد بکە/u;
const noCrowding = /(?:مو|مش|غير|ليس|ماني)\s+(?:ب?م?زدحم|ضيق|صغير)|(?:ماكو|ما في)\s+(?:زحم|ازدحام)|\b(?:not|never|isn.t)\s+(?:too small|overcrowded|overstocked|cramped)|قەرەباڵغ نییە/u;
const noWaterAction = /(?:ما (?:تحتاج|يحتاج|تطلب)|لا (?:تحتاج|تفحص|تفعل|تشغل)|بدون فحص)|\b(?:don.t|do not|no need|skip|unnecessary|unneeded)\b|پێویست نییە/u;
const heatUnit = /°\s*[cمکسس]?|\b(?:celsius|degrees)\b|درج[ةه]|پلە/u;
const observedOrDiscouraged = /قست|قراء[ةه]|واصل[ةه]?|اذا (?:هسه|حرار|المي|كانت)|لا (?:ترفع|تضبط|تخلي|توصل)|مو هدف|تجنب|\b(?:current(?:ly)?|reading|reads|measured|avoid|(?:don.t|do not) (?:heat|raise|aim|set))\b|ئێستا|مەیگەیەنە/u;
const heatingTarget = /[ات]ضبط|[ات]رفع|[ت]?خلي(?:ها|ه)?|استهدف|المناسب[ةه]?|الهدف|\b(?:aim|set|target|raise|recommended|ideal)\b/u;
const temperatureContext = new RegExp("(?<observed>" + observedOrDiscouraged.source + ")|" + heatingTarget.source, "gu");
const degrees = /(?<![\d.])(\d{2}(?:\.\d+)?)(?![\d.])(?!\s*(?:ل[یي]?تر|lit(?:er|re)|l\b|gallons?|سمچ|fish|سم\b|cm\b|واط|watts?|w\b))/gu;

// For one confirmed small tank, withhold the draft until the crowding warning,
// a water-quality action and a supported temperature are present. Compare only
// temperatures, allowing measured or explicitly discouraged warm readings.
export function coversSmallGoldfishTank(reply: string): boolean {
    const text = normalize(reply).replace(/\*/g, "");
    const clauses = text.split(/(?<!\d)\.|\.(?!\d)|[!?؟؛;\n،,]/u);
    if (clauses.some(clause => noCrowding.test(clause) || (waterAction.test(clause) && noWaterAction.test(clause)))) return false;
    if (!housingRisk.test(text) || !clauses.some(clause => waterAction.test(clause) && action.test(clause))) return false;
    let suitableTarget = false;
    for (const clause of clauses) {
        if (!heatUnit.test(clause) && !temperature.test(clause)) continue;
        const fahrenheit = /°\s*f\b|fahrenheit|فهرنهايت/u.test(clause);
        for (const match of clause.matchAll(degrees)) {
            const value = Number(match[1]);
            const celsius = fahrenheit ? (value - 32) * 5 / 9 : value;
            // A later instruction in the same sentence can override an earlier measured reading.
            const context = [...clause.slice(0, match.index).matchAll(temperatureContext)].at(-1);
            if (context?.groups?.observed) continue;
            if (celsius >= 15 && celsius <= 24) suitableTarget = true;
            if (celsius > 24 && celsius <= 48) return false;
        }
    }
    return suitableTarget;
}

const evidence = {
    temperature: {
        ar: "دليل RSPCA يذكر 20–24 °م للگولد فش بصورة عامة، ودليل OATA يذكر 15–23 °م كمجال أمثل للفانسي. إذا النوع الدقيق مجهول، 20–22 °م مجال عملي مشترك لحوض داخلي، مو هدف يستدعي تغيير مفاجئ. القراءة الحالية والنوع يحددان إذا يحتاج أي تعديل. السخان مو ضروري تلقائياً.",
        en: "RSPCA Australia gives a general goldfish range of 20–24 °C. OATA gives 15–23 °C as optimal for fancy goldfish. When the variety is unknown, roughly 20–22 °C is a practical overlap for an indoor tank. Avoid abrupt adjustments. Use the actual reading and variety to decide whether a change is needed. A heater is not automatically necessary.",
        ckb: "RSPCA بۆ ماسیی زێڕین بە گشتی ٢٠–٢٤°س دەنووسێت. OATA بۆ جۆری فەنسی ١٥–٢٣°س بە گونجاو دەزانێت. ئەگەر جۆرەکە دیار نییە، نزیکەی ٢٠–٢٢°س بۆ حەوزی ناو ماڵ لە هەردوو مەوداکەدایە. پلەکە لەناکاو مەگۆڕە. پێویستی بە گۆڕان یان گەرمکەرەوە بە پلەی ئێستا و جۆرەکەوە بەستراوە.",
    },
    housing: {
        ar: "الگولد فش يطلع فضلات هواي. قارن عدد السمچ وحجم الحوض اللي ذكره صاحبه بمساحة السباحة وعبء الفضلات. RSPCA يذكر حد أدنى 50 لتر ويشترط أكبر مع زيادة العدد. استرشاد OATA للبالغين 100 لتر للأولى و50 لتر إضافية لكل وحدة بعدها. بالحوض المزدحم الأولوية اليوم للفلتر والتهوية وفحص الأمونيا والنتريت (الهدف صفر لكل واحد). إذا انرصد واحد منهن، بدّل جزء من المي بمي معالج من الكلور والكلورامين وقريب من نفس الحرارة وأعد الفحص. الحل الدائم حوض أوسع بفلتر بيولوجي ناضج أو تأمين مكان مناسب للسمچ.",
        en: "Goldfish produce substantial waste. Relate the owner's actual count and tank size to swimming space and waste. RSPCA Australia gives 50 L as a minimum and explicitly requires more room for additional fish. For adults OATA suggests 100 L for the first and 50 L for each additional adult. With overcrowding, maintain filtration and aeration, test ammonia and nitrite today (target zero for both), and if detected make a partial change with temperature-matched water conditioned for chlorine and chloramine, then retest. A larger cycled aquarium or suitable rehoming addresses the housing problem.",
        ckb: "ماسیی زێڕین پاشماوەی زۆر بەرهەم دەهێنێت. ژمارەی ماسی و قەبارەی حەوزەکە بە ڕووبەری مەلەکردن و باری پاشماوەوە ببەستەوە. RSPCA کەمترین قەبارە بە ٥٠ لیتر دەزانێت و بۆ ماسیی زیاتر شوێنی زیاتر پێویستە. OATA بۆ یەک ماسیی پێگەیشتوو ١٠٠ لیتر و بۆ هەر ماسییەکی پێگەیشتووی زیادە ٥٠ لیتری تر پێشنیار دەکات. لە حەوزی قەرەباڵغدا فلتەر و هەوادان بەکار بهێڵە و ئەمڕۆ ئەمۆنیا و نایترایت بپشکنە (ئامانج سفرە). ئەگەر دۆزرانەوە، بەشێک لە ئاوەکە بە ئاوی هاوگەرمی بێ کلۆر و کلۆرامین بگۆڕە و دووبارە بیپشکنەوە. چارەسەری درێژخایەن حەوزێکی گەورەترە بە فلتەری بایۆلۆجیی جێگیر یان دۆزینەوەی شوێنێکی گونجاو بۆ ماسییەکان.",
    },
};

// Use a count only if it directly describes the species, e.g. «١٠ سمچات گولد فش».
const fishCount = new RegExp(`(?:^|[^\\p{L}\\d.])([1-9]\\d*|عشر[ةه]?|ten|دە)\\s+(?:سم[كچ]ات\\s+)?(?:${goldfish.source})`, "gu");
function stockingSummary(question: string, litres: number, locale: Locale): string {
    const counts = [...question.matchAll(fishCount)];
    const digits = new Intl.NumberFormat(locale, { useGrouping: false, numberingSystem: locale === "ar" ? "arab" : locale === "ckb" ? "arabext" : "latn" });
    const l = digits.format(litres);
    if (counts.length !== 1 || /(?:او|الى|احتمال|تقريبا|حوالي)\s*$|\b(?:or|to|about|around)\s*$|یان\s*$/u.test(question.slice(0, counts[0].index))) {
        if (locale === "en") return `A ${l}-litre tank is too small for goldfish.`;
        if (locale === "ckb") return `حەوزێکی ${l} لیتری بۆ ماسیی زێڕین زۆر بچووکە.`;
        return `حوض ${l} لتر ضيّق على الگولد فش.`;
    }
    const n = digits.format(Number(counts[0][1]) || 10);
    if (locale === "en") return `${n} goldfish in ${l} litres is too crowded.`;
    if (locale === "ckb") return `${n} ماسیی زێڕین لە ${l} لیتر زۆر قەرەباڵغە.`;
    return `وجود ${n} گولد فش بحوض ${l} لتر يعني المكان ضيّق عليهم.`;
}

const smallTankFallback = {
    ar: "خلّي الفلتر والتهوية شغّالين وافحص الأمونيا والنتريت اليوم. إذا ظهر واحد منهن، بدّل جزء من المي بمي معالج من الكلور والكلورامين وقريب من حرارة الحوض، وأعد الفحص. رتّب إلهم مكان أوسع بفلتر ناضج.",
    en: "Keep the filter and aeration running and check ammonia and nitrite today. If either is detectable, make a partial change using temperature-matched water conditioned for chlorine and chloramine and retest. Arrange more space with established biological filtration.",
    ckb: "فلتەر و هەوادان بەکار بهێڵە و ئەمڕۆ ئەمۆنیا و نایترایت بپشکنە. ئەگەر هەریەکیان دۆزرایەوە، بەشێک لە ئاوەکە بە ئاوی بێ کلۆر و کلۆرامین بە هەمان گەرمی بگۆڕە و دووبارە بیپشکنەوە. شوێنێکی گەورەتر بە فلتەری بایۆلۆجیی جێگیر بۆیان دابین بکە.",
};
const temperatureFallback = {
    ar: "إذا النوع الدقيق بعده مجهول، حوالي 20–22 °م يناسب هواي گولد فش بحوض داخلي. إذا الحرارة مختلفة لا تغيّرها فجأة.",
    en: "Around 20–22 °C suits many indoor goldfish when the variety is unknown. Avoid sudden changes if your current reading differs.",
    ckb: "ئەگەر جۆرەکە دیار نییە، نزیکەی ٢٠–٢٢°س بۆ زۆر ماسیی زێڕینی ناو ماڵ گونجاوە. ئەگەر پلەکە جیاوازە، لەناکاو مەیگۆڕە.",
};

const currentTemperatureQuestion = {
    ar: "شكد حرارة المي عندك هسه؟",
    en: "What’s your water temperature now?",
    ckb: "پلەی گەرمیی ئاوەکەت ئێستا چەندە؟",
};
function hasTemperatureReading(question: string): boolean {
    return /\d\s*(?:°|درج[ةه]|پلە|degrees?|[cf]\b)|(?:حرار[ةه](?: المي| الماء| الحوض)?|قست|وصلت|هسه|currently|temperature(?: is)?|پلەکە|ئێستا)\s*\d/u.test(question);
}

export function goldfishCareFor(message: string, history: ChatMessage[], locale: Locale) {
    const q = normalize(message);
    const recent: string[] = [];
    const direct = goldfish.test(q);
    const userTurns = history.filter(turn => turn.role === "user");
    const lastUser = userTurns.at(-1);
    const numericReading = /^\d{1,3}(?:\.\d+)?[ ؟?.!]*$/u.test(q) && temperature.test(normalize(lastUser?.content ?? ""));
    const heat = (numericReading || temperature.test(q)) && !photoOrLightTemperature.test(q);
    const tank = volume.test(q) || water.test(q);
    if (!heat && !tank && !nextStep.test(q)) return;
    if (!direct && (changedSubject.test(q) || commerce.test(q))) return;
    for (const turn of userTurns.slice(-3).reverse()) {
        const previous = normalize(turn.content);
        if (changedSubject.test(previous) || commerce.test(previous)) break;
        if (!goldfish.test(previous) && !temperature.test(previous) && !volume.test(previous) && !water.test(previous) && !nextStep.test(previous)) break;
        recent.push(previous);
        if (goldfish.test(previous)) break;
    }
    if (!direct && !recent.some(turn => goldfish.test(turn))) return;
    const addressHeat = heat || (nextStep.test(q) && recent.some(turn => temperature.test(turn)));
    const addressHousing = tank || recent.some(turn => volume.test(turn) || water.test(turn));
    if (!addressHeat && !addressHousing) return;
    const { goldfishHousing, fancyGoldfish, goldfishHusbandry } = shrimpCareSources;
    const guidance = [addressHeat && evidence.temperature[locale], addressHousing && evidence.housing[locale]].filter(Boolean).join(" ");
    const sources: string[] = [goldfishHousing, ...(addressHeat ? [fancyGoldfish] : []), ...(addressHousing ? [goldfishHusbandry] : [])];
    // Only offer a customer-facing fallback when a clear, current fact justifies it.
    const capacity = direct && !changedSubject.test(q) ? smallTankLitres(q) : undefined;
    const fallbackGuidance = capacity !== undefined
        ? [stockingSummary(q, capacity, locale), heat && temperatureFallback[locale], smallTankFallback[locale],
            heat && !hasTemperatureReading(q) && !recent.some(hasTemperatureReading) && currentTemperatureQuestion[locale]].filter(Boolean).join(" ") : undefined;
    const acceptsModelReply = heat && fallbackGuidance ? coversSmallGoldfishTank : undefined;
    return { guidance, sources, urgent: false, canFallback: !!fallbackGuidance, fallbackGuidance, acceptsModelReply };
}
