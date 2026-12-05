import type { Locale } from "../../shared/i18n/locales.js";
import type { Product } from "../../shared/schema.js";
import { getProductPriceDisplay } from "../../shared/public-price.js";
import { classifySpecs, rangeCovers } from "../../shared/tank-compatibility.js";
import { isVariantPurchasable } from "../../shared/variant-commerce.js";

const equipment = [
    ["فلتر", "فلاتر", "فلترة", "filter", "filters", "فلتەر", "فلتەرێک"],
    ["سخان", "سخانات", "هيتر", "heater", "heaters", "گەرمکەرەوە", "گەرمکەرەوەتان"],
    ["طعام", "غذاء", "أكل", "علف", "food", "feed"],
    ["مضخة", "مضخات", "بمب", "pump", "pumps", "پەمپ"],
    ["إضاءة", "إنارة", "مصباح", "لايت", "lighting", "light", "led"],
    ["مزيل كلور", "معالج مياه", "مكيف مياه", "conditioner", "dechlorinator"],
    ["اختبار", "فحص", "فحوصات", "تست", "test", "tests"],
    ["سيفون", "صوندة", "خرطوم", "siphon", "hose"],
    ["شبكة", "شبچة", "net"],
    ["ميزان حرارة", "مقياس حرارة", "ثرمومتر", "thermometer"],
    ["رمل", "تربة", "حصى", "substrate", "sand", "gravel"],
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

export function catalogAliases(query: string): string[] {
    return equipment.find(group => group.some(alias => normalize(alias) === normalize(query))) ?? [query];
}

interface HistoryTurn { role: "user" | "assistant"; content: string }

export interface CatalogRequest {
    query: string;
    qualifiers?: string[];
    litres?: number;
    dealsOnly?: boolean;
    cheapest?: boolean;
}

type CatalogIntent = { kind: "none" | "clarify" } | { kind: "search"; request: CatalogRequest };

// Match complete words after normalization: «بجم» asks a price, «بجملتين» requests two sentences.
const dialectPriceWord = /^و?(?:بشكد|بكم|بجم)(?:ها|هم|هن|ه)?$/u;
const hasDialectPriceQuestion = (text: string) => text.split(" ").some(word => dialectPriceWord.test(word));

const shopping = /(?:سعر|اسعار|متوفر|موجود|عدكم|عندكم|تبيع|اشتري|للبيع|رشحلي|تنصحني ب|ارخص|عروض|تخفيض|منتجات|مستلزمات|ابي اشتري|بەردەست|نرخی|بە چەند|هەرزانترین|داشکاندن|\b(?:price|cost|buy|sell|cheapest|recommend|available|stock|deals?|discounts?)\b)/;
const want = /(?:اريد|احتاج|محتاج|انسب|احسن|افضل|مناسب|تنصح|تقترح|گونجاو|پێشنیار|\b(?:want|need|best|suitable)\b)/;
const care = /(?:شلون|كيف|ليش|ليه|شكد ابدل|انظف|اغسل|انضف|انصب|استعمل|استخدم|ينظف|يعيش|مريض|تلهث|ينقطع|عطلان|خربان|ما يشتغل|چۆن|پاک بکەم|\b(?:how|why|clean|broken|sick|gasping)\b)/;
const dealWords = /(?:عروض|تخفيض|خصومات|داشکاندن|\b(?:sale|deals?|discounts?)\b)/;
const excludedTopics = /(?:التوصيل|سعر الشحن|سعر توصيل|طلباتي|طلبيتي|كوبون|\b(?:shipping|delivery|coupon|my order)\b)/;
const liveAnimal = /(?:سمك|سمچ|اسماك|روبيان|شريمب|فايتر|بيتا|سلحفاه|نباتات حيه|نباتات طبيعيه|\b(?:live fish|live plants?|betta|guppies|shrimp)\b)/;
const referenceWords = new Set("و هو هي اي شنو كم شكد سعره وسعره سعرها وسعرها سعر هذا هاي متوفر موجود الاول الثاني الثالث هسه how much is it the price of first second third one available".split(" "));
const itemReference = /(?:سعره|سعرها|الاول|الثاني|الثالث|متوفر|موجود|\b(?:how much|price|first|second|third|available)\b)/;
const namedBrands: [RegExp, string][] = [[/سن سن|صن صن/, "sunsun"], [/هيجر|هايجر|هيغر/, "hygger"], [/(?:^|\s)يي(?=\s|$)/, "yee"]];
// Price/stock questions may include an Arabic model, colour or material.
// A named attribute must survive retrieval just like a Latin model number.
const simpleCommerceWords = new Set("شنو كم شكد شو سعر اسعار السعر سعره سعرها ارخص عدكم عندكم متوفر متوفره موجود موجوده اكو هل اريد من ماركه نوع موديل حاليا هسه اليوم للحوض حوضي لحوضي واط وات لتر".split(" "));
const latinStop = new Set("what which how much is are do you have sell price cost buy for the with of in stock available it its this that first second third model i a an want need best suitable my cheapest recommend me any show please deals deal or and liter liters litre litres l w watt watts".split(" "));

function catalogSubject(message: string): CatalogRequest | undefined {
    const text = normalize(message);
    const groups = equipment.filter(group => group.some(term => hasWord(text, term)));
    // "فلتر لحوضي" asks for a filter. The tank is its application.
    const family = groups.find(group => group[0] !== "حوض") ?? groups[0];
    const latin = (text.match(/[a-z]+[a-z0-9-]*/g) ?? []).filter(term =>
        !latinStop.has(term) && !equipment.some(group => group.includes(term)));
    const watts = text.match(/(?:^|\s)(\d{1,4})\s*(?:واط|وات|watts?|w)(?=\s|$)/);
    const volume = text.match(/(?:^|\s)(\d{1,4})\s*(?:لتر|litres?|liters?|l)(?=\s|$)/);
    const dealsOnly = dealWords.test(text);
    const brandTokens = namedBrands.filter(([pattern]) => pattern.test(text)).map(([,brand]) => brand);
    const words = text.split(" ");
    const specificPriceQuestion = family && (hasDialectPriceQuestion(text) || /سعر|عدكم|عندكم|متوفر/.test(text))
        && !care.test(text) && !want.test(text) && !volume && !dealsOnly
        && !/(?:مناسب|(?:^|\s)و(?!اط(?:\s|$)|ات(?:\s|$)))/.test(text)
        && !/[ەێۆڕڵ]/.test(text);
    const details = specificPriceQuestion ? words.filter(word =>
        /^[\u0621-\u064A]{2,}$/.test(word)
        && !dialectPriceWord.test(word) && !simpleCommerceWords.has(word) && !equipment.some(group => group.some(alias => hasWord(word, alias)))
        && !namedBrands.some(([pattern]) => pattern.test(text) && (pattern.test(word) || ["سن", "صن"].includes(word)))) : [];
    // Free-form Arabic names can be searched even when they are outside the equipment dictionary.
    const subject = dialectPriceWord.test(words[0]) ? words.slice(1).join(" ") : text;
    const named = subject.replace(/^(?:(?:شنو|كم|شكد|سعر|عدكم|عندكم|متوفر|اريد|اشتري|عندي سوال عن)\s+)+/, "");
    const browse = /^(?:شنو (?:عدكم|عندكم|تبيعون)|شتبيعون|منتجاتكم|(?:what do you sell|show me your products))$/.test(text);
    const query = browse ? "" : family?.[0] ?? latin[0] ?? (!dealsOnly && named !== text && named.length >= 3 ? named : "");
    if (!query && !dealsOnly && !browse) return;
    return {
        query,
        qualifiers: browse ? [] : [...new Set([...latin, ...brandTokens, ...details, ...(watts ? [watts[1] + "w"] : [])])],
        litres: family && ["فلتر", "سخان", "مضخة"].includes(family[0]) && volume ? Number(volume[1]) : undefined,
        dealsOnly,
        cheapest: /(?:ارخص|cheapest)/.test(text),
    };
}

export function getCatalogIntent(message: string, history: readonly HistoryTurn[] = []): CatalogIntent {
    const text = normalize(message);
    if (!text || excludedTopics.test(text)) return { kind: "none" };
    const dialectPrice = hasDialectPriceQuestion(text);
    const sale = dialectPrice || shopping.test(text) || /how much|الاول|الثاني|الثالث/.test(text);
    if (!sale && care.test(text)) return { kind: "none" };
    const explicitEquipment = equipment.some(group => group.some(term => hasWord(text, term)));
    if (!explicitEquipment && liveAnimal.test(text)) return { kind: "none" };
    const priorAssistant = history[history.length - 1];
    const priorQuestion = history[history.length - 2];
    const volumeAnswer = text.match(/^(?:حوضي |الحوض |حجمه |حجم الحوض )?(\d{1,4})\s*(?:لتر|litres?|liters?|l)$/);
    if (volumeAnswer && priorAssistant?.role === "assistant" && /حجم|لتر|lit(?:er|re)|volume|size/i.test(priorAssistant.content)
        && priorQuestion?.role === "user") {
        const prior = catalogSubject(priorQuestion.content);
        if (prior && ["فلتر", "سخان", "مضخة"].includes(prior.query)) {
            return { kind: "search", request: { ...prior, litres: Number(volumeAnswer[1]) } };
        }
    }
    const request = text.split(" ").every(word => referenceWords.has(word) || dialectPriceWord.test(word)) ? undefined : catalogSubject(message);
    const bareProduct = equipment.some(group => group.some(term => normalize(term) === text))
        || /^[a-z]{2,}(?:-?\d+)[a-z0-9-]*$/.test(text);
    if (request && (sale || want.test(text) || bareProduct)) return { kind: "search", request };
    if (dialectPrice || (sale && itemReference.test(text))) {
        const previous = history[history.length - 1];
        if (previous?.role === "assistant") {
            const named = Array.from(previous.content.matchAll(/\*\*([^*\n]{3,150})\*\*/g), match => match[1].trim())
                .filter(name => !/^[\d٠-٩]|[؟:]/.test(name));
            const index = /الثاني|\bsecond\b/.test(text) ? 1 : /الثالث|\bthird\b/.test(text) ? 2
                : /الاول|\bfirst\b/.test(text) || named.length === 1 ? 0 : -1;
            if (index >= 0 && named[index]) return { kind: "search", request: { query: named[index] } };
            const prior = priorQuestion?.role === "user" ? catalogSubject(priorQuestion.content) : undefined;
            if (named.length === 0 && prior?.qualifiers?.length) return { kind: "search", request: prior };
        }
        return { kind: "clarify" };
    }
    return { kind: "none" };
}

type CatalogRow = Pick<Product, "id" | "name" | "brand" | "category" | "slug" | "price" | "originalPrice" |
    "currency" | "stock" | "rating" | "thumbnail" | "images" | "hasVariants" | "variants" | "specifications" | "description" | "deletedAt">;

function searchKey(text: string): string {
    return normalize(text).replace(/(\d+)\s*(?:واط|وات|watts?|w)\b/gi, "$1w")
        .replace(/(\d+)\s*(?:واط|وات)/g, "$1w").replace(/[\s_-]+/g, "");
}

/** Reuse the storefront's commerce/price contracts for each selectable option. */
export function toAssistantOffer(product: CatalogRow, request: CatalogRequest) {
    if (product.deletedAt || product.currency !== "IQD" || !product.slug) return null;
    const choices = product.hasVariants ? product.variants ?? [] : [product];
    const parentEvidence = classifySpecs(product.specifications);
    const optionHasWattage = product.hasVariants && product.variants?.some(v =>
        v && /\d+\s*(?:واط|وات|w)/i.test(normalize(v.label + " " + v.id)));
    const options = choices.flatMap(choice => {
        if (!isVariantPurchasable(choice)) return [];
        const variant = "label" in choice ? choice : null;
        if (product.hasVariants && (!variant?.id || !variant.label)) return [];
        const fields = [product.name, product.brand, product.slug, variant?.label, variant?.id, variant?.sku].filter(Boolean).join(" ");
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
        if (price === null || (request.dealsOnly && originalPrice === null)) return [];
        return [{ label: variant?.label ?? null, price, originalPrice, stock: choice.stock, tankSize: evidence.evidence }];
    });
    if (options.length === 0) return null;
    const prices = options.map(option => option.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const priceDisplay = formatOfferPrice(min, max, "ar");
    return {
        id: product.id, name: product.name, slug: product.slug, brand: product.brand, category: product.category,
        rating: product.rating, thumbnail: product.thumbnail || product.images?.[0] || null, price: String(min), priceDisplay,
        maxPrice: max, originalPrice: options.length === 1 ? options[0].originalPrice : null,
        hasVariants: product.hasVariants, stock: options.reduce((sum, option) => sum + option.stock, 0),
        description: product.description?.slice(0, 180), options, link: `/products/${encodeURIComponent(product.slug)}`,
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
    const priceOrStock = hasDialectPriceQuestion(text) || /سعر|اسعار|متوفر|موجود|عدكم|عندكم|نرخی|بەردەست|بە چەند|\b(?:price|how much|cost|available|stock)\b/.test(text);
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
    const lines = offers.slice(0, 3).map(offer => {
        const option = offer.options.length === 1 && offer.options[0].label ? ` (${offer.options[0].label})` : "";
        return `**${offer.name}**${option} — ${formatOfferPrice(Number(offer.price), offer.maxPrice, locale)}`;
    });
    if (lines.length === 1) return `${copy.single} · ${lines[0]}.`;
    return `${copy.found}:\n${lines.map(line => "- " + line).join("\n")}`;
}
