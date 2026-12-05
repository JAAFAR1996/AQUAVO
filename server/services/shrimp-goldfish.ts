import type { Locale } from "../../shared/i18n/locales.js";
import { shrimpCareSources } from "../../shared/shrimp-care-sources.js";
import type { ChatMessage } from "./gemini-ai.js";

const goldfish = /\bgold\s?fish\b|(?:[گكقج][وۆ][لڵ]د)\s*ف[يیێ]?ش|(?:سم[كچ](?:[هة]|ات)?|اسماك)\s*(?:ال)?ذهبي|ماسی(?:یە|ی)?\s*زێڕین|اوراندا|رانشو|\b(?:oranda|ranchu|ryukin|shubunkin)\b/u;
const temperature = /حرار|سخان|سخن|مئوي|انزله[ا]?|اخفضه[ا]?|ارفعه[ا]?|بالثلج|اخليها على|ابرد|ادفي|درجة|درجه|\b(?:temp(?:erature)?|heater|warm(?:er)?|cool(?:er)?|cold|degrees|heat(?:ing)?|cool it|lower it|raise it|ice cubes?)\b|°\s*[cfم]?|گەرمی|پلە/u;
const volume = /(?<!\p{L})(?:ب?ال)?(?:لتر|لیتر)|گال[ۆو]ن|غالون|جالون|(?:\d\s*(?:l\b|gal\b)|\b(?:litr(?:e|es)|liters?|gallons?|crowd(?:ed|ing)?|overstock(?:ed|ing)?|enough room|more room|tank size|stocking))|زحم|ازدحام|(?:حوض|مساح[هة]) (?:اوسع|اكبر|ضيق|صغير)|حجم الحوض|قەرەباڵغ|قەبارە/u;
const water = /امونيا|نتريت|نيتريت|تهوي|يلهث|يتنفس|تتنفس|ياخذ نفس|اوكسجين|\b(?:aerat(?:ion|e)|gasp(?:ing)?|ammonia|nitrite|oxygen)\b|ئەمۆنیا|نیتریت|هەوادان/u;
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

// Only extract explicitly labelled tank capacity for the outage message. A
// water-change quantity, a forecast upgrade or a second tank is not reliable.
function statedSmallTank(text: string): boolean {
    if (/بدل|تبديل|الحوضين|حوضين|راح|انوي|افكر|اخطط|ناوي|\b(?:change|replac\w*|buy|plan|upgrade|another|will|want|new)\b|دەگۆڕم|دەمەوێت/u.test(text)) return false;
    const beforeUnit = /(?:حوض(?:ي|ه|نا|ەکەم)?|حەوزەکەم|tank|aquarium)\s+(?:(?:حجمه|سعته|مالتي|is|holds)\s+)?(\d+(?:\.\d+)?)\s*(?:لتر|لیتر|l\b|lit(?:er|re)s?\b)/u;
    const beforeTank = /(?:^|\s)(\d+(?:\.\d+)?)[\s-]*(?:l\b|lit(?:er|re)s?\b)[\s-]*(?:tank|aquarium)\b/u;
    const capacity = beforeUnit.exec(text) ?? beforeTank.exec(text);
    return !!capacity && Number(capacity[1]) > 0 && Number(capacity[1]) < 50;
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
        ckb: "ماسیی زێڕین پاشماوەی زۆر بەرهەم دەهێنێت. ژمارەی ماسی و قەبارەی حەوزەکە بە ڕووبەری مەلەکردن و باری پاشماوەوە ببەستەوە. RSPCA کەمترین قەبارە بە ٥٠ لیتر دەزانێت و بۆ ماسیی زیاتر شوێنی زیاتر پێویستە. OATA بۆ یەک ماسیی پێگەیشتوو ١٠٠ لیتر و بۆ هەر ماسییەکی پێگەیشتووی زیادە ٥٠ لیتری تر پێشنیار دەکات. لە حەوزی قەرەباڵغدا فلتەر و هەوادان بەکار بهێڵە و ئەمڕۆ ئەمۆنیا و نیتریت بپشکنە (ئامانج سفرە). ئەگەر دۆزرانەوە، بەشێک لە ئاوەکە بە ئاوی هاوگەرمی بێ کلۆر و کلۆرامین بگۆڕە و دووبارە بیپشکنەوە. چارەسەری درێژخایەن حەوزێکی گەورەترە بە فلتەری بایۆلۆژیی جێگیر یان دۆزینەوەی شوێنێکی گونجاو بۆ ماسییەکان.",
    },
};

const smallTankFallback = {
    ar: "هالحجم ضيّق على الگولد فش. خلّي الفلتر والتهوية شغّالين وافحص الأمونيا والنتريت اليوم. إذا ظهر واحد منهن، بدّل جزء من المي بمي معالج وقريب من حرارة الحوض، وأعد الفحص. رتّب إلهم مكان أوسع بفلتر ناضج.",
    en: "That tank is too small for goldfish. Keep the filter and aeration running and check ammonia and nitrite today. If either is detectable, make a partial change using conditioned water at a similar temperature and retest. Arrange more space with established biological filtration.",
    ckb: "ئەم حەوزە بۆ ماسیی زێڕین زۆر بچووکە. فلتەر و هەوادان بەکار بهێڵە و ئەمڕۆ ئەمۆنیا و نیتریت بپشکنە. ئەگەر هەریەکیان دۆزرایەوە، بەشێک لە ئاوەکە بە ئاوی بێ کلۆر و کلۆرامین بە هەمان گەرمی بگۆڕە و دووبارە بیپشکنەوە. شوێنێکی گەورەتر بە فلتەری بایۆلۆژیی جێگیر بۆیان دابین بکە.",
};
const temperatureFallback = {
    ar: "إذا النوع الدقيق بعده مجهول، حوالي 20–22 °م يناسب هواي گولد فش بحوض داخلي. إذا الحرارة مختلفة لا تغيّرها فجأة.",
    en: "Around 20–22 °C suits many indoor goldfish when the variety is unknown. Avoid sudden changes if your current reading differs.",
    ckb: "ئەگەر جۆرەکە دیار نییە، نزیکەی ٢٠–٢٢°س بۆ زۆر ماسیی زێڕینی ناو ماڵ گونجاوە. ئەگەر پلەکە جیاوازە، لەناکاو مەیگۆڕە.",
};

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
    const fallbackGuidance = direct && statedSmallTank(q) && !changedSubject.test(q)
        ? [heat && temperatureFallback[locale], smallTankFallback[locale]].filter(Boolean).join(" ") : undefined;
    return { guidance, sources, urgent: false, canFallback: !!fallbackGuidance, fallbackGuidance };
}
