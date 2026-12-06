import type { Locale } from "../../shared/i18n/locales.js";
import type { Product } from "../../shared/schema.js";
import { getProductPriceDisplay } from "../../shared/public-price.js";
import { classifySpecs, rangeCovers } from "../../shared/tank-compatibility.js";
import { isVariantPurchasable } from "../../shared/variant-commerce.js";

// The first label identifies a catalog family. Keep components separate from the
// equipment they serve: a connector mentioning "airline tubing" isn't the tube.
const equipment = [
    ["خرطوم هواء", "صوندة هوا", "صوندة هواء", "صونده هوا", "صونده هواء", "خرطوم هوا", "أنبوب هواء", "airline tubing", "air hose", "airline tube"],
    ["حجر هواء", "حجر هوا", "حجرين هوا", "حجرين هواء", "air stone", "airstone"],
    ["حجر بركاني", "الحجر البركاني", "حجارة بركانية", "صخر بركاني", "lava rock", "volcanic rock"],
    ["صندوق ولادة", "صندوق ولادة وحماية", "صندوق عزل", "صندوق تفريخ", "شبكة عزل", "حاضنة هوائية لصغار", "حاضنة أكريليك لصغار", "breeder box", "breeding box"],
    ["مغذي أسماك", "معلف آلي", "معلفة آلية", "معلفات آلية", "مغذي أوتوماتيكي", "automatic feeder", "fish feeder"],
    ["حلقة تغذية", "حلقة إطعام", "feeding ring"],
    ["مضخة هواء", "مضخة هوا", "هوائية", "هوائيه", "air pump"],

    ["فلتر", "فلاتر", "فلترة", "filter", "filters", "فلتەر", "فلتەرێک", "فلتەرێکم"],
    ["سخان", "سخانات", "هيتر", "heater", "heaters", "گەرمکەرەوە", "گەرمکەرەوەتان", "گەرمکەرەوەکە", "گەرمکەرەوەی"],
    ["طعام", "غذاء", "أكل", "علف", "food", "feed"],
    ["مضخة", "مضخات", "بمب", "pump", "pumps", "پەمپ"],
    ["إضاءة", "إنارة", "مصباح", "لايت", "lighting", "light", "led"],
    ["مزيل كلور", "معالج مياه", "معالج مي", "مكيف مياه", "مكيف مي", "مكيف المي", "conditioner", "dechlorinator"],
    ["اختبار", "فحص", "فحوصات", "تست", "test", "tests", "test kit"],
    ["سيفون", "صوندة تنظيف", "صوندة تبديل", "طقم تغيير ماء", "siphon", "gravel vacuum"],
    ["شبكة", "شبچة", "net"],
    ["ميزان حرارة", "ميزان الحرارة", "موازين حرارة", "موازين الحرارة", "مقياس حرارة", "مقياس الحرارة", "مقاييس حرارة", "مقاييس الحرارة", "محرار", "ثرمومتر", "ترمومتر", "thermometer", "thermometers"],
    ["رمل", "رمال", "sand"],
    ["تربة", "تربه", "substrate", "aquasoil", "soil"],
    ["حصى", "حصو", "gravel"],
    ["فرشاة", "فرشة", "brush"],
    ["إسفنج", "اسفنجة", "سفنجة", "sponge"],
    ["كربون", "فحم", "carbon"],
    ["سيراميك", "ceramic"],
    ["أخشاب", "خشب", "driftwood"],
    ["حجر", "أحجار", "صخور", "rock"],
    ["ديكور", "decoration", "decor"],
    ["حوض", "أحواض", "aquarium", "tank", "حەوز"],
];

function normalize(text: string): string {
    return text.toLowerCase().normalize("NFKC").replace(/[أإآ]/g, "ا").replace(/[يىی]/g, "ي")
        .replace(/[ةۀ]/g, "ه").replace(/[ـ\u064B-\u065F]/g, "")
        .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 1632))
        .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 1776))
        .replace(/[؟?!،,.:]+/g, " ").replace(/\s+/g, " ").trim();
}

function hasWord(text: string, word: string): boolean {
    const target = normalize(word);
    return text.split(" ").some(token => [target, "ال" + target, "لل" + target, "بال" + target, "وال" + target].includes(token))
        || (target.includes(" ") && text.includes(target));
}

export const isCatalogModelCode = (term: string) => /^[a-z][a-z0-9-]*\d[a-z0-9-]*$/i.test(term);

export function catalogAliases(query: string): string[] {
    return equipment.find(group => group.some(alias => normalize(alias) === normalize(query))) ?? [query];
}

interface HistoryTurn { role: "user" | "assistant"; content: string }

const thermometerLabels = {
    digital: ["رقمي", "رقمية", "ديجيتال", "digital"],
    glass: ["زجاجي", "زجاجية", "كزاز", "glass"],
    analog: ["تناظري", "تناظرية", "انالوك", "analog", "analogue"],
};
type ThermometerType = keyof typeof thermometerLabels;
function thermometerTypes(text: string): ThermometerType[] {
    const words = normalize(text).replace(/[-_/|]/g, " ");
    return (Object.keys(thermometerLabels) as ThermometerType[])
        .filter(type => thermometerLabels[type].some(label => hasWord(words, label)));
}

const testTargets = {
    ammonia: ["أمونيا", "امونيا", "أمونيوم", "ammonia", "ammonium", "nh3", "nh4"],
    nitrite: ["نتريت", "نيتريت", "nitrite", "no2"],
    nitrate: ["نترات", "نيترات", "nitrate", "no3"],
};
type TestTarget = keyof typeof testTargets;
function testTargetsIn(text: string) {
    const words = normalize(text).replace(/[|/()_–-]/g, " ");
    return (Object.keys(testTargets) as TestTarget[]).filter(key => testTargets[key].some(alias => hasWord(words, alias)));
}

// A stated missing test takes precedence over the kit the shopper already owns.
function requestedTests(text: string) {
    const missing = /(?:ما عندي|ينقصني|i (?:lack|need))\s+([^،؟.!]+)/u.exec(text);
    const targets = missing ? testTargetsIn(missing[1]) : [];
    return targets.length ? targets : testTargetsIn(text);
}

export interface CatalogRequest {
    query: string;
    qualifiers?: string[];
    thermometerTypes?: ThermometerType[];
    testFor?: TestTarget[];
    anyMeasurements?: string[];
    litres?: number;
    dealsOnly?: boolean;
    cheapest?: boolean;
    measurements?: string[];
    budget?: { iqd: number; exclusive: boolean };
    footprint?: [number, number];
    rechargeable?: boolean;
    color?: string;
    publishedDimensions?: boolean;
}

type CatalogIntent = { kind: "none" | "clarify" } | { kind: "search"; request: CatalogRequest };

// Match complete words after normalization: «بجم» asks a price, «بجملتين» requests two sentences.
const dialectPriceWord = /^و?(?:بشكد|بكم|بجم)(?:ها|هم|هن|ه)?$/u;
const unitAfterQuantity = /^(?:درج[هة]|لتر|مل|سم|واط|وات|ساع[هة]|يوم|مر[هة])$/;
const hasDialectPriceQuestion = (text: string) => text.split(" ").some((word, index, words) =>
    dialectPriceWord.test(word) && !unitAfterQuantity.test(words[index + 1] ?? ""));

// Normalize Sorani ی the same way as the customer message. «موجود» can also
// describe a leak; only an independent buying question overrides a care cue.
const priceQuestion = /سعر|اسعار|نرخ|بە چەند|\b(?:price|cost)\b|\bhow much(?:$| (?:is|are|for)\b)/;
const storeQuestion = /عدكم|عندكم|تبيع|اشتري|للبيع|بەردەست|\b(?:buy|sell|in stock|do you (?:have|carry)|have you got)\b/;
const shopping = /ارخص|عروض|تخفيض|منتجات|مستلزمات|هەرزانترين|داشکاندن|\b(?:cheapest|deals?|discounts?)\b/;
const want = /اريد|احتاج|محتاج|انسب|احسن|افضل|مناسب|تنصح|تقترح|گونجاو|پێشنيار|دەوێت|\b(?:want|need|best|suitable)\b/;
const care = /شلون|كيف|ليش|ليه|شكد ابدل|انظف|اغسل|انضف|انصب|استعمل|استخدم|ينظف|يعيش|مريض|تلهث|ينقطع|عطلان|خربان|ما يشتغل|وظيفه|فائده|فايده|الفرق بين|اشرح|اريد (?:اعرف|افهم|اتعلم)|چۆن|بۆچي|پاک بکەم|\b(?:how|why|explain|understand|difference|purpose|learn|clean|broken|sick|gasping)\b/;
// A preference must describe the item being requested. “Best temperature for my
// tank” has a preference and an equipment noun, but the tank is already owned.
const equipmentNames = equipment.flat().map(normalize).sort((a, b) => b.length - a.length).join("|");
const equipmentMention = new RegExp(`(^|\\s)(?:و?ب?(?:ال)?|لل)(?:${equipmentNames})(?=\\s|$)`, "gu");
const equipmentRequests = [
    /(?:^|\s)و?(?:اريد|احتاج|محتاج|انسب|احسن|افضل|رشحلي|تعرضلي|اعرضلي|وريني|راويني|تقترح|تنصحني|اكو|متوفر|موجود) (?:لي |نوع |موديل |اشتري )?@/u,
    /^(?:(?:شنو|اي|اي نوع) )?@ (?:مناسب|تنصح|تقترح|متوفر|موجود)/u,
    /\b(?:want|need|best|suitable|recommend|show me) (?:me |an? |the |some |new )*@|(?:^| )@ (?:available|in stock)\b/u,
    /@ (?:پێشنيار|گونجاو|دەوێت)/u,
];
function asksForEquipment(text: string): boolean {
    const marked = text.replace(equipmentMention, "$1@");
    return equipmentRequests.some(pattern => pattern.test(marked));
}
const purchaseDeclined = /(?:ما|مو|لا) (?:اريد|احتاج|محتاج|اشتري|تقترح|ترشح|تعرضلي|تراويني)|بدون (?:منتجات|شراء|تسويق)|\b(?:don['’]?t|do not|not looking to) (?:want|need|buy|recommend|sell)|\bno (?:products|shopping|sales pitch)\b/;
const askingAboutNeed = /^(?:(?:هل|اني|اني لازم|لازم) (?:اشتري|احتاج)|do i (?:need|have) to buy|do i need|should i buy)\s/;
// «أشتري دوا وأحطه لكل السمچ؟» asks for a care decision. A request
// for a seller, availability or price remains an actual catalog question.
function asksForCareDecision(text: string): boolean {
    if (hasDialectPriceQuestion(text) || priceQuestion.test(text)
        || /منين|من وين|عدكم|عندكم|متوفر|تبيع|\b(?:where|in stock|available|do you sell)\b/u.test(text)) return false;
    const treatment = /(?:^|\s)(?:اشتري|اخذ|اجيب) (?:دوا(?:ء)?|علاج|مضاد)(?=\s|$)/u;
    return askingAboutNeed.test(text) || (treatment.test(text) && !/اريد (?:اشتري|اخذ|اجيب)/u.test(text));
}
const tankVolume = /(?:^|\s)(\d{1,4})\s*(?:لتر|litres?|liters?|l)(?=\s|$)/;
const sizeDependentFamily = (query: string) => ["فلتر", "سخان", "مضخة", "مضخة هواء"].includes(query);
const dealWords = /(?:عروض|تخفيض|خصومات|داشکاندن|\b(?:sale|deals?|discounts?)\b)/;
const excludedTopics = /(?:التوصيل|سعر الشحن|سعر توصيل|طلباتي|طلبيتي|كوبون|\b(?:shipping|delivery|coupon|my order)\b)/;
const liveAnimal = /(?:سمك|سمچ|اسماك|روبيان|شريمب|فايتر|بيتا|سلحفاه|نباتات حيه|نباتات طبيعيه|\b(?:live fish|live plants?|betta|guppies|shrimp)\b)/;
const referenceWords = new Set("و هو هي اي شنو كم شكد سعره وسعره سعرها وسعرها سعر هذا هاي متوفر موجود اريد اختار الخيار مواصفات مواصفاته مواصفاتها الاول الثاني الثالث هسه i want choose option specs how much is it the price of first second third one available".split(" "));
const ordinalWord = /(?:^|\s)(?:و?ال(?:اول|ثاني|ثالث)|first|second|third)(?=\s|$)/u;
const itemReference = /(?:سعره|سعرها|الاول|الثاني|الثالث|متوفر|موجود|\b(?:how much|price|first|second|third|available)\b)/;
const namedBrands: [RegExp, string][] = [[/سن سن|صن صن/, "sunsun"], [/هيجر|هايجر|هيغر/, "hygger"], [/(?:^|\s)يي(?=\s|$)/, "yee"]];
// Price/stock questions may include an Arabic model, colour or material.
// A named attribute must survive retrieval just like a Latin model number.
const simpleCommerceWords = new Set("شنو كم شكد شو سعر اسعار السعر سعره سعرها ارخص عدكم عندكم متوفر متوفره موجود موجوده اكو هل اريد من ماركه نوع موديل مقاس حجم قياس مي مياه متر وحده وحدها فقط نافد نافده ينفع لو سم ملم كغم كغ غرام حاليا هسه اليوم للحوض حوضي لحوضي واط وات لتر".split(" "));
const latinStop = new Set("what which how much is are do you have sell price cost buy for the with of in stock available it its this that first second third model i a an want need best suitable my cheapest recommend me any show please deals deal or and liter liters litre litres l w watt watts carry got can could there your including only just new cm mm kg g".split(" "));

// Option sizes are matched as whole measurements. 5–8 cm must not match
// 3–5 cm, a parent range, or the last digit of a different option.
export function catalogMeasurements(text: string): string[] {
    const units: Record<string, string> = { سم: "cm", ملم: "mm", كغم: "kg", كغ: "kg", كيلوغرام: "kg", غرام: "g", متر: "m" };
    const value = text.toLowerCase().normalize("NFKC").replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632))
        .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776)).replace(/[–—]/g, "-").replace(/متر (?:ونص|ونصف)/g, "1.5 متر");
    const pattern = /(?<![\d.])(\d+(?:[.٫]\d+)?(?:\s*[-×x]\s*\d+(?:[.٫]\d+)?)*)\s*(سم|ملم|كغم|كغ|كيلوغرام|غرام|متر|cm|mm|kg|g|m)(?![\p{L}\d])/gu;
    return Array.from(value.matchAll(pattern), ([, amount, unit]) =>
        amount.replace(/\s/g, "").replace(/x/g, "×").replace(/٫/g, ".") + (units[unit] ?? unit));
}

// Budgets are comparable only in the store's currency; keep the whole option
// within the limit, including when a product has a wide parent price range.
export function readBudget(message: string) {
    const input = message.toLowerCase().replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632))
        .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 1776));
    const amounts = /(بميزاني[ةه]|ميزانيتي|ميزانيه|ميزانية|عندي|حدي|ضمن|تحت|بحدود|ما يتجاوز|ما يزيد عن|أقل من|اقل من|under|less than|up to|budget(?: of)?)[\s:]+(?:الـ?)?([0-9]+(?:[,٬][0-9]{3})*(?:[.٫][0-9]+)?)(?![\d]|[.٫]\d)\s*(آلاف|الاف|ألف|الف|هەزار|k(?![a-z]))?\s*(د\.?ع|دينار|دینار|iqd)?/giu;
    const match = Array.from(input.matchAll(amounts)).filter(m => m[1] !== "عندي" || m[3] || m[4]).at(-1);
    if (!match || /\$|€|دولار|يورو|\b(?:usd|eur|dollars?|euros?)\b/i.test(input)) return;
    const iqd = Number(match[2].replace(/[,٬]/g, "").replace(/٫/g, ".")) * (match[3] ? 1000 : 1);
    if (!Number.isSafeInteger(iqd) || iqd <= 0) return;
    return { remaining: input.slice(0, match.index) + " " + input.slice(match.index + match[0].length),
        budget: { iqd, exclusive: /أقل من|اقل من|تحت|under|less than/i.test(match[1]) } };
}

function describesTapWaterConditioner(text: string): boolean {
    return /(?:سائل|قطرات|محلول|liquid|drops)/u.test(text)
        && /(?:الحنفيه|الصنبور|الحنفي|الاساله|tap water)/u.test(text)
        && /(?:قبل|تبديل|تغيير|تجهيز|تهيئ|اعالج|prepare|before|water change)/u.test(text)
        && !/(?:فحص|اختبار|قياس|صبغ|تنظيف|دواء|علاج|test|measure|cleaner|medication)/u.test(text);
}

export function asksAboutPackageContents(message: string): boolean {
    const text = normalize(message);
    return /محتويات|داخل (?:العلبه|العبوه|القوطيه)|شنو (?:الي |اللي )?(?:يجي|تجي|داخلها)|(?:يجي|تجي|يجن|ويجي|بيها|ياها).{0,14}(?:وياه|وياها|بالعلبه)|(?:وياه|وياها) (?:غطا|اكسسوارات|ملحقات)|in (?:the )?box|what.{0,12}included|ناو پاکەت/u.test(text);
}

function catalogSubject(message: string): CatalogRequest | undefined {
    const budget = readBudget(message);
    const text = normalize(budget?.remaining ?? message);
    const groups = equipment.filter(group => group.some(term => hasWord(text, term)));
    // "فلتر لحوضي" asks for a filter. The tank is its application.
    const purchaseMarkers = /(?:^|\s)(?:و?اشتري|و?اريد|شريت|buy|want) (?:an? |the )?/gu;
    const explicitFamily = Array.from(text.matchAll(purchaseMarkers)).map(match => {
        const object = text.slice(match.index + match[0].length);
        return groups.find(group => group.some(term => {
            const alias = normalize(term);
            return object === alias || object.startsWith(alias + " ") || object.startsWith("ال" + alias + " ");
        }));
    }).find(Boolean);
    const breedingBox = /(?:صندوق|شبك[هة])(?:\s+\S+){0,10}\s+(?:للولاد|للتفريخ|عزل|للعزل)/u.test(text)
        ? equipment.find(group => group[0] === "صندوق ولادة") : undefined;
    const tapConditioner = describesTapWaterConditioner(text) && !groups.some(([name]) => name !== "حوض" && name !== "مزيل كلور")
        ? equipment.find(group => group[0] === "مزيل كلور") : undefined;
    const family = explicitFamily || breedingBox || tapConditioner || groups.find(group => group[0] !== "حوض") || groups[0];
    const testFor = family?.[0] === "اختبار" ? requestedTests(text) : [];
    const types = family?.[0] === "ميزان حرارة" ? thermometerTypes(text) : [];
    const isTypeWord = (term: string) => types.some(type => thermometerLabels[type].some(alias => hasWord(term, alias)));
    const latin = (text.match(/[a-z]+[a-z0-9-]*/g) ?? []).filter(term =>
        (!tapConditioner || isCatalogModelCode(term)) && !latinStop.has(term) && !(testFor.some(type => testTargets[type].includes(term))) && !isTypeWord(term) && !equipment.some(group => group.includes(term)));
    const watts = text.match(/(?:^|\s)(\d{1,4})\s*(?:واط|وات|watts?|w)(?=\s|$)/);
    const volume = text.match(tankVolume);
    const dealsOnly = dealWords.test(text);
    const tableSize = family?.[0] === "حوض" && /طاول|منضد|table|stand/u.test(text)
        ? text.match(/(\d+)\s*(?:سم|cm)?\s*(?:طول|long)?\s*(?:و|عرض|[x×])\s*(\d+)\s*(?:سم|cm|عرض|wide)/u) : null;
    const measurements = tableSize ? [] : catalogMeasurements(message);
    const brandTokens = namedBrands.filter(([pattern]) => pattern.test(text)).map(([,brand]) => brand);
    const words = text.split(" ");
    const specificPriceQuestion = family && (hasDialectPriceQuestion(text) || /سعر|عدكم|عندكم|متوفر/.test(text))
        && !care.test(text) && !want.test(text) && !volume && !dealsOnly
        && !/(?:مناسب|(?:^|\s)و(?!اط(?:\s|$)|ات(?:\s|$)))/.test(text)
        && !/[ەێۆڕڵ]/.test(text);
    const familyWords = groups.flatMap(group => group.filter(alias => hasWord(text, alias)).flatMap(alias => normalize(alias).split(" ")));
    const details = specificPriceQuestion ? words.filter(word =>
        /^[\u0621-\u064A]{2,}$/.test(word)
        && !testTargetsIn(word).length && !dialectPriceWord.test(word) && !isTypeWord(word) && !simpleCommerceWords.has(word) && !familyWords.some(alias => hasWord(word, alias))
        && !namedBrands.some(([pattern]) => pattern.test(text) && (pattern.test(word) || ["سن", "صن"].includes(word)))) : [];
    // Free-form Arabic names can be searched even when they are outside the equipment dictionary.
    const subject = dialectPriceWord.test(words[0]) ? words.slice(1).join(" ") : text;
    const named = subject.replace(/^(?:(?:شنو|كم|شكد|سعر|عدكم|عندكم|متوفر|اريد|اشتري|منين|من وين|عندي سوال عن)\s+)+/, "").replace(/\s+(?:منين|من وين)$/u, "");
    const browse = /^(?:شنو (?:عدكم|عندكم|تبيعون)|شتبيعون|منتجاتكم|(?:what do you sell|show me your products))$/.test(text);
    const query = browse ? "" : family?.[0] ?? latin[0] ?? (!dealsOnly && named !== text && named.length >= 3 ? named : "");
    if (!query && !dealsOnly && !browse) return;
    return {
        query,
        ...(types.length ? { thermometerTypes: types } : {}),
        ...(testFor.length ? { testFor } : {}),
        ...(tableSize ? { footprint: [Number(tableSize[1]), Number(tableSize[2])] as [number, number] } : {}),
        ...(family?.[0] === "مضخة هواء" && /للشحن|قابل.{1,4}للشحن|تبقي تشتغل|(?:تطفي|تنقطع) الكهرب|وقت (?:القطع|قطع)|rechargeable|battery.backup/u.test(text) ? { rechargeable: true } : {}),
        qualifiers: browse ? [] : [...new Set([...latin, ...brandTokens, ...details, ...(watts ? [watts[1] + "w"] : [])])],
        litres: family && sizeDependentFamily(family[0]) && volume ? Number(volume[1]) : undefined,
        ...(budget ? { budget: budget.budget } : {}),
        ...(measurements.length ? { measurements } : {}),
        dealsOnly,
        cheapest: /(?:ارخص|cheapest)/.test(text),
    };
}

function requestedLengthOption(message: string, text: string, history: readonly HistoryTurn[]): CatalogRequest | undefined {
    const values = message.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).replace(/٫/g, ".");
    if (!/(?:متر|طول|\d[.]\d|\d\s*(?:سم|cm|mm|m)\b)/i.test(values)) return;
    const subject = catalogSubject(message);
    const isSpecificFamily = equipment.some(group => group[0] === subject?.query);
    const priceOrStock = priceQuestion.test(text) || /توفر|متوفر|الاطول|الاقصر|اريد طول/.test(text);
    const selectingOption = /اختار (?:طول|مقاس)|صوندتين سوه|choose (?:a |one )?(?:length|size)/u.test(text);
    const commercial = priceOrStock || storeQuestion.test(text) || hasDialectPriceQuestion(text);
    if (!commercial && (!isSpecificFamily || (care.test(text) && !selectingOption))) return;
    const previousSubject = isSpecificFamily ? undefined : [...history].reverse().filter(t => t.role === "user")
        .map(t => catalogSubject(t.content)).find(prior => equipment.some(g => g[0] === prior?.query));
    const query = isSpecificFamily ? subject!.query : previousSubject?.query;
    if (!query || !["سيفون", "خرطوم هواء"].includes(query)) return;
    // Share a trailing unit, e.g. “1.5 or 1.7 metres”. For a follow-up a
    // bare decimal is a length only when explicitly selecting the one option.
    const expanded = values.replace(/(\d+(?:\.\d+)?)\s*(?:أو|او|or|\/)\s*(\d+(?:\.\d+)?)\s*(متر|سم|cm|m)(?![\p{L}])/giu, "$1 $3 / $2 $3");
    const lengths = catalogMeasurements(expanded);
    const bare = values.match(/(\d+\.\d+)\s*(?:وحده|وحدها|فقط)/);
    if (!lengths.length && !bare) return;
    return { ...subject, query, ...(lengths.length > 1
        ? { anyMeasurements: lengths, measurements: undefined }
        : { measurements: lengths.length ? lengths : [bare![1] + "m"] }) };
}

const catalogColors = ["اسود", "احمر", "ابيض", "ازرق", "اخضر", "اصفر", "شفاف", "black", "red", "white", "blue", "green", "yellow", "clear"];
const colorWords = catalogColors.join("|");
const colorSelection = new RegExp(`(?:^| )(?:اريد|اشتري|عندكم|عدكم|اريده|باللون|want|buy)(?: [^ ]+){0,3}? (?:ال)?(${colorWords})(?= |$)`, "u");
const colorMention = new RegExp(`(?:^| )(?:ال)?(?:${colorWords})(?= |$)`, "u");
const knownFamilies = new Set(equipment.map(([canonical]) => canonical));

// The last family explicitly named by the shopper controls the reference.
// A tank mentioned solely as the equipment's location is not a change of item.
function lastNamedFamily(history: readonly HistoryTurn[]) {
    for (const turn of [...history].reverse()) {
        if (turn.role !== "user") continue;
        const prior = catalogSubject(turn.content);
        if (!prior || !knownFamilies.has(prior.query)) continue;
        if (prior.query === "حوض" && /(?:داخل|مي|ماء|حافه|غطاء) الحوض/.test(normalize(turn.content))
            && !asksForEquipment(normalize(turn.content))) continue;
        return prior;
    }
}

// Resolve a tank option from the shopper's dimensions, never from prices in
// an assistant's earlier reply. A table footprint alone is not a tank size.
function referencedTankOption(message: string, text: string, history: readonly HistoryTurn[]): CatalogIntent | undefined {
    if (!asksAboutPackageContents(message) || !/(?:الحوض|للحوض|الكزاز|tank|aquarium)/u.test(text)) return;
    const ordinal = /(?:اخترت|اختار|اخذ|اقصد|المقاس|القياس|الحوض|الخيار) (الاول|الثاني|الثالث)(?= |$)|\b(first|second|third)\b/u.exec(text);
    if (!ordinal) return;
    const index = ["الاول", "first"].includes(ordinal[1] ?? ordinal[2]) ? 0
        : ["الثاني", "second"].includes(ordinal[1] ?? ordinal[2]) ? 1 : 2;
    const sizes = new Set<string>();
    for (const turn of history.slice(-12)) {
        if (turn.role !== "user") continue;
        const previous = normalize(turn.content);
        const subject = catalogSubject(turn.content);
        if (subject && knownFamilies.has(subject.query) && subject.query !== "حوض" && asksForEquipment(previous)) sizes.clear();
        if (subject && knownFamilies.has(subject.query) && subject.query !== "حوض"
            && !/(?:الحوض|حوضي|tank|aquarium) (?:قياسه |ابعاده )?\d/u.test(previous)) continue;
        const spelled = /(\d{1,3})\s*(?:سم )?طول\s+و?(\d{1,3})\s*(?:سم )?عرض\s+و?(\d{1,3})\s*(?:سم )?(?:ارتفاع|علو)/u;
        const packed = /(?<![\d.])(\d{1,3})\s*[x×]\s*(\d{1,3})\s*[x×]\s*(\d{1,3})(?![\d.])/u;
        const dimensions = previous.match(spelled) ?? previous.match(packed);
        if (!dimensions || /(?:ملم|ملليمتر|انش|بوصه|\b(?:mm|inches)\b)/u.test(previous)) continue;
        if (!/سم|سنتيمتر|\bcm\b/u.test(previous) && !sizes.size) continue;
        sizes.add(dimensions.slice(1, 4).join("×") + "cm");
    }
    const size = [...sizes][index];
    return size ? { kind: "search", request: { query: "حوض", measurements: [size] } } : { kind: "clarify" };
}

function catalogFollowup(message: string, text: string, history: readonly HistoryTurn[]): CatalogIntent | undefined {
    // For an otherwise generic noun («صندوق») require a direct purchase object.
    // A different named item («فلتر للصندوق») or a qualifier naming a new type
    // («صندوق تخزين») must start its own search.
    const requested = /(?:^| )(?:اريد|اشتري|عدكم|عندكم|اكو) (?:ال)?([^ ]+)(?: ([^ ]+))?/u.exec(text);
    const sameSize = /(?:بنفس|نفس|بهال) ?(?:ال)?(?:قياس|مقاس|حجم|طول)|same (?:size|length)/u.test(text);
    const buying = priceQuestion.test(text) || storeQuestion.test(text) || hasDialectPriceQuestion(text) || asksForEquipment(text);
    const dimensions = /(?:ب?(?:مقاسات|ابعاد)(?:ها|ه)? (?:موضح|واضح|مذكور|منشور|مكتوب)|published dimensions)/u.test(text);
    if (!sameSize && !requested) return;
    const color = colorSelection.exec(text)?.[1];
    const directHead = requested?.[1];
    const current = catalogSubject(message);
    if (directHead && current && knownFamilies.has(current.query) && normalize(current.query).startsWith(directHead + " ")
        && /(?:^| )اكو /u.test(text)) return { kind: "search", request: current };
    if (!buying) return;
    const genericHead = directHead && equipment.some(([name]) => normalize(name).startsWith(directHead + " "))
        && (!requested[2] || /^(?:بمقاس|بابعاد|بنفس|بهال|ضمن|ثاني|متوفر|سعر)/u.test(requested[2]) || catalogColors.includes(requested[2]));
    if (!sameSize && !genericHead) return;
    const previous = lastNamedFamily(history);
    if (!previous) return sameSize ? { kind: "clarify" } : undefined;
    const priorHead = normalize(previous.query).split(" ")[0];
    if (current && knownFamilies.has(current.query) && current.query !== previous.query && normalize(current.query) !== priorHead) {
        return sameSize ? { kind: "clarify" } : undefined;
    }
    if (directHead && directHead !== priorHead && !catalogColors.includes(directHead)) return;
    if (!sameSize && (!genericHead || directHead !== priorHead)) return;
    const size = current?.measurements ?? (sameSize ? previous.measurements : undefined);
    if (sameSize && !size?.length) return { kind: "clarify" };
    const budget = current?.budget ?? readBudget(message)?.budget;
    return { kind: "search", request: { ...current, query: previous.query, ...(size ? { measurements: size } : {}),
        ...(color ? { color } : {}), ...(dimensions ? { publishedDimensions: true } : {}), ...(budget ? { budget } : {}),
    } };
}

export function getCatalogIntent(message: string, history: readonly HistoryTurn[] = []): CatalogIntent {
    const text = normalize(message);
    if (!text) return { kind: "none" };
    // A conversation comparing a named model still needs a real lookup,
    // even when the new turn contains no purchase verb.
    if (/(?:الفرق|قارن|compar|differen)/i.test(text) && /[a-z]{2,}/i.test(message)
        && history.some(t => t.role === "user" && catalogSubject(t.content)?.query)) {
        const comparison = catalogSubject(message);
        if (comparison?.qualifiers?.some(t => /[a-z]{2,}/.test(t))) return { kind: "search", request: comparison };
    }
    if (excludedTopics.test(text)) {
        // A shipping fee alone isn't a product. A separate question about the
        // item on the same turn still needs freshly verified catalog data.
        const clauses = message.split(/[؟?!،,;؛]|\s+(?:و(?=شكد|كم|بشكد|شنو|يشمل|سعر|التوصيل)|(?:and|including|plus)\s+)/iu);
        const itemQuestion = clauses.filter(clause => !excludedTopics.test(normalize(clause))).join(" ").trim();
        return itemQuestion ? getCatalogIntent(itemQuestion, history) : { kind: "none" };
    }
    // When a customer describes their setup then asks for a different item,
    // search only that request. Existing equipment is not the object of sale.
    const clauses = message.split(/[؟?!،,;؛]|\.(?=\s|$)|\s+(?:بس|لكن|but)\s+|\s+و(?=(?:أريد|اريد|بشكد|بجم|بكم|كم سعر|شكد سعر|عدكم|عندكم|رشحلي|ما (?:أريد|اريد|أحتاج|احتاج)))|\s+and\s+(?=(?:I want|do you (?:have|sell)|what(?:'s| is) the price)\b)/iu);
    const otherClauses = clauses.filter(clause => !asksForCareDecision(normalize(clause)));
    if (otherClauses.length < clauses.length) return getCatalogIntent(otherClauses.join("، "), history);
    if (purchaseDeclined.test(text)) {
        const kept: string[] = [];
        const refused = new Set<string>();
        const refusedTypes = new Set<ThermometerType>();
        for (const clause of clauses) {
            const part = normalize(clause);
            const decline = purchaseDeclined.exec(part);
            if (!decline) {
                kept.push(clause);
                continue;
            }
            // “No products” is global. “No heater” only rejects that item.
            const object = part.slice(decline.index + decline[0].length);
            const family = equipment.find(group => group.some(term => hasWord(object, term)));
            const types = thermometerTypes(object);
            if ((!family || family[0] === "ميزان حرارة") && types.length) {
                for (const type of types) refusedTypes.add(type);
            } else if (family && !/منتجات|تسويق|no products|sales pitch/.test(decline[0])) {
                refused.add(family[0]);
            } else {
                return { kind: "none" };
            }
        }
        if (!refused.size && !refusedTypes.size) return { kind: "none" };
        const keptIntent = getCatalogIntent(kept.join("، "), history);
        if (keptIntent.kind !== "search" || !keptIntent.request.query || refused.has(keptIntent.request.query)) return { kind: "none" };
        if (keptIntent.request.query === "ميزان حرارة" && refusedTypes.size) {
            const types = keptIntent.request.thermometerTypes?.filter(type => !refusedTypes.has(type));
            if (!types?.length) return { kind: "none" };
            keptIntent.request.thermometerTypes = types;
        }
        return keptIntent;
    }
    const purchaseClause = clauses.slice(1).find(clause => {
        const part = normalize(clause);
        return hasDialectPriceQuestion(part) || storeQuestion.test(part) || priceQuestion.test(part) || asksForEquipment(part);
    });
    const introduction = normalize(clauses[0]);
    const describesSetup = /عندي|حوضي|لدي|\bi have\b/.test(introduction) && !storeQuestion.test(introduction);
    if (purchaseClause && describesSetup) {
        const requested = getCatalogIntent(message.slice(message.indexOf(purchaseClause, clauses[0].length)), history);
        const volume = /حوض|\btank\b|\baquarium\b/.test(introduction) && introduction.match(tankVolume);
        if (volume && requested.kind === "search" && sizeDependentFamily(requested.request.query) && !requested.request.litres) {
            requested.request.litres = Number(volume[1]);
        }
        return requested;
    }
    // Option follow-ups may supply a length without repeating the product.
    // Carry it only from the last product family the shopper actually named.
    const tankOption = referencedTankOption(message, text, history);
    if (tankOption) return tankOption;
    const followup = catalogFollowup(message, text, history);
    if (followup) return followup;
    const sized = requestedLengthOption(message, text, history);
    if (sized) return { kind: "search", request: sized };
    const dialectPrice = hasDialectPriceQuestion(text);
    const explicitCommerce = dialectPrice || priceQuestion.test(text) || storeQuestion.test(text);
    const sale = explicitCommerce || shopping.test(text);
    if (!explicitCommerce && care.test(text)) return { kind: "none" };
    const explicitEquipment = equipment.some(group => group.some(term => hasWord(text, term)));
    if (liveAnimal.test(text) && (!explicitEquipment || /(?:عدكم|عندكم|تبيعون|اشتري) (?:سمك|سمچ|اسماك|فايتر|روبيان|نباتات حي)|\b(?:have|buy|sell) live (?:fish|plants?)\b/.test(text))) {
        return { kind: "none" };
    }
    const priorAssistant = history[history.length - 1];
    const priorQuestion = history[history.length - 2];
    const volumeAnswer = text.match(/^(?:حوضي |الحوض |حجمه |حجم الحوض )?(\d{1,4})\s*(?:لتر|litres?|liters?|l)$/);
    if (volumeAnswer && priorAssistant?.role === "assistant" && /حجم|لتر|lit(?:er|re)|volume|size/i.test(priorAssistant.content)
        && priorQuestion?.role === "user") {
        const prior = getCatalogIntent(priorQuestion.content);
        if (prior.kind === "search" && sizeDependentFamily(prior.request.query)) {
            return { kind: "search", request: { ...prior.request, litres: Number(volumeAnswer[1]) } };
        }
    }
    const referenceOnly = text.split(" ").every(word => referenceWords.has(word) || dialectPriceWord.test(word));
    const request = referenceOnly ? undefined : catalogSubject(message);
    const bareProduct = equipment.some(group => group.some(term => normalize(term) === text))
        || /^[a-z]{2,}(?:-?\d+)[a-z0-9-]*$/.test(text);
    if (request && (sale || asksForEquipment(text) || bareProduct || (text.startsWith("اكو صندوق ") && request.query === "صندوق ولادة"))) return { kind: "search", request };
    if (dialectPrice || ((sale || referenceOnly) && itemReference.test(text))) {
        const bareOrdinal = !sale && ordinalWord.test(text);
        const previous = history[history.length - 1];
        if (previous?.role === "assistant") {
            // Emphasized care instructions are not previously verified offers.
            if (priorQuestion?.role === "user" && getCatalogIntent(priorQuestion.content).kind === "none") {
                return { kind: bareOrdinal ? "none" : "clarify" };
            }
            const named = Array.from(previous.content.matchAll(/\*\*([^*\n]{3,150})\*\*/g), match => match[1].trim())
                .filter(name => !/^[\d٠-٩]|[؟:]/.test(name));
            const index = /الثاني|\bsecond\b/.test(text) ? 1 : /الثالث|\bthird\b/.test(text) ? 2
                : /الاول|\bfirst\b/.test(text) || named.length === 1 ? 0 : -1;
            if (index >= 0 && named[index]) return { kind: "search", request: { query: named[index] } };
            if (bareOrdinal) return { kind: named.length ? "clarify" : "none" };
            const prior = priorQuestion?.role === "user" ? catalogSubject(priorQuestion.content) : undefined;
            if (named.length === 0 && prior?.qualifiers?.length) return { kind: "search", request: prior };
        }
        return { kind: bareOrdinal ? "none" : "clarify" };
    }
    return { kind: "none" };
}

type CatalogRow = Pick<Product, "id" | "name" | "brand" | "category" | "slug" | "price" | "originalPrice" |
    "currency" | "stock" | "rating" | "thumbnail" | "images" | "hasVariants" | "variants" | "specifications" | "description" | "deletedAt">;

/** The SQL query deliberately admits category/slug matches. Before quoting,
 * check the product's own name: mounting clips and filter media can mention
 * a device that they cannot replace. Free-form model/brand searches retain
 * their normal matching rules.
 */
export function matchesCatalogFamily(product: Pick<CatalogRow, "name" | "brand" | "category">, query: string): boolean {
    const family = equipment.find(group => group.some(term => normalize(term) === normalize(query)));
    if (!family || family[0] === "ديكور") return true;
    let title = normalize(product.name).split(/[|—]/)[0].trim();
    const brand = normalize(product.brand ?? "");
    if (brand && title.startsWith(brand + " ")) title = title.slice(brand.length + 1);
    // A family word used later in an Arabic title usually identifies its
    // application ("حجرة لتنظيم ميديا الفلتر"). Use the product head noun.
    if (family[0] === "حجر" && /^(?:حجر (?:هواء|هوا)|air ?stone)/.test(title)) return false;
    const heads: Record<string, string[]> = {
        "اختبار": ["شرائط فحص", "جهاز فحص", "كاشف"],
        "سيفون": ["طقم تغيير ماء"],
        "خشب": ["شجرة خشبية"],
        "طعام": ["أرتيميا مجففة", "بيض أرتيميا"],
        "سيراميك": ["حلقات سيراميك"],
        "صندوق ولادة": ["صندوق تفريخ", "شبكة عزل", "حاضنة هوائية لصغار"],
    };
    const aliases = [...family, ...(heads[family[0]] ?? [])];
    return aliases.some(alias => {
        const term = normalize(alias);
        return title === term || title.startsWith(term + " ") || title.startsWith("ال" + term + " ")
            || (/^[a-z]/.test(term) && hasWord(title, term));
    }) || (family[0] === "إضاءة" && /^(?:شريط|كشاف|لايت) /.test(title) && normalize(product.category ?? "").includes("اضاء"));
}

export type UnavailableOption = { name: string; label: string | null; specifications?: Record<string, string | number> };

function offerSpecifications(specifications: unknown) {
    if (!specifications || typeof specifications !== "object" || Array.isArray(specifications)) return;
    // Only public-facing, scalar catalog facts. Editorial instructions, rich
    // objects and reserved/internal metadata are not product specifications.
    const fields = Object.entries(specifications).filter(([key, value]) =>
        !key.startsWith("_") && (typeof value === "string" || typeof value === "number") && String(value).length <= 300,
    ).slice(0, 20);
    return fields.length ? Object.fromEntries(fields) as Record<string, string | number> : undefined;
}

function searchKey(text: string): string {
    return normalize(text).replace(/(\d+)\s*(?:واط|وات|watts?|w)\b/gi, "$1w")
        .replace(/(\d+)\s*(?:واط|وات)/g, "$1w").replace(/[\s_-]+/g, "");
}

/** Reuse the storefront's commerce/price contracts for each selectable option. */
export function toAssistantOffer(product: CatalogRow, request: CatalogRequest, unavailable?: UnavailableOption[]) {
    if (product.deletedAt || product.currency !== "IQD" || !product.slug) return null;
    const choices = product.hasVariants ? product.variants ?? [] : [product];
    const parentEvidence = classifySpecs(product.specifications);
    const typedVariants = request.thermometerTypes?.length && product.hasVariants
        && product.variants?.some(v => v && thermometerTypes(v.label).length > 0);
    const variantSizes = product.hasVariants && product.variants?.some(v => v && catalogMeasurements(v.label).length > 0);
    const variantColors = request.color && product.hasVariants && product.variants?.some(v => v && colorMention.test(normalize(v.label)));
    const modelMatchers = (request.qualifiers ?? []).filter(isCatalogModelCode)
        .map(term => {
            const pattern = new RegExp("(?:^|[^a-z0-9])" + term + "(?![a-z0-9])", "i");
            const variantSpecific = product.hasVariants && product.variants?.some(v => v && pattern.test([v.id, v.label, v.sku].join(" ")));
            return { pattern, variantSpecific };
        });
    const optionHasWattage = product.hasVariants && product.variants?.some(v =>
        v && /\d+\s*(?:واط|وات|w)/i.test(normalize(v.label + " " + v.id)));
    const targetLabels = request.testFor?.length && product.hasVariants
        && product.variants?.some(v => v && testTargetsIn(v.label).length);
    const options = choices.flatMap(choice => {
        if (!choice || ("isArchived" in choice && choice.isArchived)) return [];
        const variant = "label" in choice ? choice : null;
        if (product.hasVariants && (!variant?.id || !variant.label)) return [];
        const fields = [product.name, product.brand, product.slug, variant?.label, variant?.id, variant?.sku].filter(Boolean).join(" ");
        if (request.color && !hasWord(normalize(variantColors && variant ? variant.label : fields), request.color)) return [];
        if (request.publishedDimensions) {
            const specs = { ...product.specifications, ...variant?.specifications };
            const dimensions = [variant?.label, product.name, specs["الأبعاد"], specs["المقاسات"], specs.dimensions].join(" ");
            if (!catalogMeasurements(dimensions).some(size => size.includes("×"))) return [];
        }
        if (request.rechargeable && !/للشحن|بطاري|rechargeable|battery/i.test(product.name + " " + (variant?.label ?? ""))) return [];
        if (request.footprint) {
            const dims = normalize(variant?.label ?? product.name).match(/(\d+(?:[٫.]\d+)?)\s*[×x]\s*(\d+(?:[٫.]\d+)?)\s*[×x]\s*\d+\s*(?:سم|cm)/);
            if (!dims || Number(dims[1]) > request.footprint[0] || Number(dims[2]) > request.footprint[1]) return [];
        }
        if (request.testFor?.length) {
            const facts = variant?.specifications ?? product.specifications;
            const measured = [facts?.["المؤشرات"], facts?.["المعايير المقاسة"], facts?.["وظائف القياس"]].filter(value =>
                typeof value === "string" && !/لا |بدون|not |excludes/i.test(value)).join(" ");
            const targets = testTargetsIn(targetLabels && variant ? variant.label : fields + " " + measured);
            if (!request.testFor.every(type => targets.includes(type))) return [];
        }
        if (request.thermometerTypes?.length) {
            const types = thermometerTypes(typedVariants && variant ? variant.label : fields);
            if (!request.thermometerTypes.some(type => types.includes(type))) return [];
        }
        if (request.measurements?.length || request.anyMeasurements?.length) {
            const sizes = catalogMeasurements(variantSizes && variant ? variant.label : [product.name, variant?.label].join(" "));
            if (request.measurements?.some(size => !sizes.includes(size))) return [];
            if (request.anyMeasurements?.length && !request.anyMeasurements.some(size => sizes.includes(size))) return [];
        }
        if (modelMatchers.some(({ pattern, variantSpecific }) => !pattern.test(
            variantSpecific && variant ? [variant.id, variant.label, variant.sku].join(" ") : fields,
        ))) return [];
        const key = searchKey(fields);
        if (request.qualifiers?.some(term => {
            if (!/^\d+w$/.test(term)) return !key.includes(searchKey(term));
            // If wattage distinguishes the options, match it on this exact option.
            const watts = optionHasWattage && variant ? [variant.label, variant.id, variant.sku].join(" ") : fields;
            return !new RegExp("(?:^|[^0-9])" + term.slice(0, -1) + "\\s*(?:واط|وات|watts?|w)(?![a-z])", "i").test(normalize(watts));
        })) return [];
        const optionEvidence = classifySpecs(variant?.specifications);
        const evidence = optionEvidence.confidence === "NONE" ? parentEvidence : optionEvidence;
        if (request.litres && (!evidence.range || !rangeCovers(evidence.range, request.litres))) return [];
        const { price, originalPrice } = getProductPriceDisplay(choice);
        if (request.dealsOnly && originalPrice === null) return [];
        if (request.budget && (price === null || (request.budget.exclusive ? price >= request.budget.iqd : price > request.budget.iqd))) return [];
        if (!isVariantPurchasable(choice) || price === null) {
            if (unavailable && unavailable.length < 6 && request.query && choice.stock === 0) {
                const facts = offerSpecifications({ ...product.specifications, ...variant?.specifications });
                unavailable.push({ name: product.name, label: variant?.label ?? null, ...(facts ? { specifications: facts } : {}) });
            }
            return [];
        }
        const specifications = offerSpecifications(variant?.specifications);
        return [{ label: variant?.label ?? null, ...(variant?.id ? { variantId: variant.id } : {}), price, originalPrice, stock: choice.stock, tankSize: evidence.evidence,
            ...(specifications ? { specifications } : {}) }];
    });
    if (options.length === 0) return null;
    const prices = options.map(option => option.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const priceDisplay = formatOfferPrice(min, max, "ar");
    const specifications = offerSpecifications(product.specifications);
    return {
        id: product.id, name: product.name, slug: product.slug, brand: product.brand, category: product.category,
        rating: product.rating, thumbnail: product.thumbnail || product.images?.[0] || null, price: String(min), priceDisplay,
        maxPrice: max, originalPrice: options.length === 1 ? options[0].originalPrice : null,
        hasVariants: product.hasVariants, stock: options.reduce((sum, option) => sum + option.stock, 0),
        description: product.description?.slice(0, 180), ...(specifications ? { specifications } : {}), options, link: `/products/${encodeURIComponent(product.slug)}`,
    };
}
export type AssistantOffer = NonNullable<ReturnType<typeof toAssistantOffer>>;

export function formatOfferPrice(min: number, max: number, locale: Locale): string {
    const format = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 10 });
    const amount = min === max ? format(min) : `${format(min)}–${format(max)}`;
    if (locale === "en") return `${amount} IQD${min === max ? "" : " depending on option"}`;
    if (locale === "ckb") return `${amount} دینار${min === max ? "" : " بەپێی هەڵبژاردە"}`;
    return `${amount} د.ع${min === max ? "" : " (حسب الخيار)"}`;
}

const catalogReplyCopy = {
    ar: {
        clarify: "أي منتج تقصد؟ اكتبلي اسمه أو الموديل حتى أشيّك سعره وتوفره.",
        failed: "ما كدرت أتحقق من سعره وتوفره هسه. جرّب مرة ثانية بعد شوي.",
        empty: "ما لكيت بالكتالوج هسه خيار متوفر ومسعّر يطابق هالبحث.",
        found: "لكيت هالخيارات بالكتالوج هسه", single: "متوفر هسه",
    },
    en: {
        clarify: "Which product do you mean? Send its name or model so I can check the current price and stock.",
        failed: "I couldn’t verify the current price or availability. Please try again shortly.",
        empty: "I couldn’t find a matching option with a confirmed price and stock in the catalog.",
        found: "I found these in-stock options", single: "Currently in stock",
    },
    ckb: {
        clarify: "مەبەستت کام بەرهەمە؟ ناو یان مۆدێلەکەی بنووسە تا نرخ و بەردەستبوونی بپشکنم.",
        failed: "ئێستا نەمتوانی نرخ و بەردەستبوونی بپشکنم. تکایە کەمێکی تر هەوڵ بدەرەوە.",
        empty: "لە کەتەلۆگدا هەڵبژاردەیەکم نەدۆزییەوە کە لەگەڵ داواکەت بگونجێت و نرخی دیار و بەردەست بێت.",
        found: "ئەم هەڵبژاردانە لە کەتەلۆگدا بەردەستن", single: "ئێستا بەردەستە",
    },
};

type LookupStatus = "clarify" | "failed" | "complete";

/** Keep compound questions, comparisons and care decisions on the conversational path. */
export function catalogDirectReply(message: string, locale: Locale, status: LookupStatus, offers: AssistantOffer[] = []): string | undefined {
    const text = normalize(message);
    if (describesTapWaterConditioner(text) && catalogSubject(message)?.query === "مزيل كلور" && /شنو اسم|شسم|مكتوب|على (?:القنينه|العبوه)|what.{0,12}called|on the label/u.test(text)
        && !/جرع|شكد احط|\bdos(?:e|age)\b/u.test(text)) {
        const guide = {
            ar: "اسمه معالج مي الحنفية أو مزيل كلور. دوّر على الملصق إذا يذكر إزالة الكلور والكلورامين، وشوف الجرعة المكتوبة لكمية المي الجديد. اسم «معالج مياه» وحده ما يأكد أن العبوة تعالج الاثنين.",
            en: "Look for a tap-water conditioner or dechlorinator. Check the label for removal of both chlorine and chloramine and the dose for the new water. The product name alone does not confirm both claims.",
            ckb: "بەدوای ماددەی ئامادەکردنی ئاوی بۆڕی یان لابەری کلۆر بگەڕێ. لەسەر لیبڵەکە لابردنی کلۆر و کلۆرامین و بڕی پێویست بۆ ئاوی نوێ بپشکنە. ناوی بەرهەمەکە بە تەنیا هەردووکیان پشتڕاست ناکاتەوە.",
        };
        const confirmed = offers.filter(offer => matchesCatalogFamily(offer, "مزيل كلور"));
        return guide[locale] + "\n" + (confirmed.length ? pricedOfferSummary(confirmed, locale)
            : status === "failed" ? catalogReplyCopy[locale].failed : catalogReplyCopy[locale].empty);
    }
    const priceOrStock = hasDialectPriceQuestion(text) || priceQuestion.test(text) || /متوفر|موجود|عدكم|عندكم|بەردەست|\b(?:do you (?:have|carry)|have you got|available|stock)\b/.test(text);
    // A leading «و» in «وبجمها؟» continues the previous turn; interior conjunctions
    // still keep a multi-part question on the conversational path.
    const question = dialectPriceWord.test(text.split(" ")[0]) ? text.replace(/^و/u, "") : text;
    if (!priceOrStock || text.split(" ").length > 15
        || /(?:[؟?].+\S|[،,;؛].*[^\d٠-٩])/.test(message)
        || /(?:شلون|ليش|مناسب|يناسب|رايك|احسن|افضل|ارخص|مقارنه|قارن|الفرق|ميزانيت|بديل|تنصح|حراره الحوض|علاج|عطل|توصيل|ضمان|(?:^|\s)و(?!اط(?:\s|$)|ات(?:\s|$))|(?:^|\s)لو(?:\s|$)|چۆن|گونجاو|باشتر|\b(?:and|or|why|choose|compare|cheaper|best|suitable|fit|recommend|budget|under|warranty|delivery)\b)/.test(question)) return;
    const copy = catalogReplyCopy[locale];
    if (status === "clarify") return copy.clarify;
    if (status === "failed") return copy.failed;
    if (!offers.length) return copy.empty;
    return pricedOfferSummary(offers, locale);
}

export function pricedOfferSummary(offers: AssistantOffer[], locale: Locale): string {
    const copy = catalogReplyCopy[locale];
    const lines = offers.slice(0, 3).map(offer => {
        const option = offer.options.length === 1 && offer.options[0].label ? ` (${offer.options[0].label})` : "";
        return `**${offer.name}**${option} — ${formatOfferPrice(Number(offer.price), offer.maxPrice, locale)}`;
    });
    if (lines.length === 1) return `${copy.single} · ${lines[0]}.`;
    return `${copy.found}:\n${lines.map(line => "- " + line).join("\n")}`;
}

/** Preserve verified prices when the model cannot finish a shopping or mixed question. */
export function catalogFallbackReply(message: string, locale: Locale, offers: AssistantOffer[]): string | undefined {
    if (!offers.length) return;
    const direct = catalogDirectReply(message, locale, "complete", offers);
    if (direct) return direct;
    const remainder = {
        ar: "هذي الأسعار والتوفر اللي كدرت أتحقق منها. ما كدرت أكمّل باقي الجواب هسه.",
        en: "I verified these prices and availability. I couldn’t complete the rest of the answer just now.",
        ckb: "ئەم نرخ و بەردەستبوونە پشتڕاست کرانەوە. ئێستا نەمتوانی بەشی دیکەی وەڵامەکە تەواو بکەم.",
    };
    return pricedOfferSummary(offers, locale) + "\n" + remainder[locale];
}
