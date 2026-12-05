import type { Locale } from "../../shared/i18n/locales.js";
import { formatOfferPrice, readBudget, type AssistantOffer, type CatalogRequest } from "./assistant-catalog.js";
import { shrimpQuestionLanguage } from "./shrimp-replies.js";

type Turn = { role: "user" | "assistant"; content: string };
type Search = (request: CatalogRequest) => Promise<{ success: boolean; data?: AssistantOffer[] }>;

function normalized(s: string) {
    return s.toLowerCase().normalize("NFKC").replace(/[أإآ]/gu, "ا").replace(/[ةۀ]/gu, "ه").replace(/[ـ\u064b-\u065f]/gu, "")
        .replace(/[٠-٩]/gu, c => String(c.charCodeAt(0) - 1632));
}

const essentials: Array<{ query: string; name: RegExp; ar: string; en: string; testFor?: CatalogRequest["testFor"] }> = [
    { query: "فلتر", name: /فلتر|فلاتر|\bfilter\b/iu, ar: "فلتر مناسب للحوض", en: "a filter with a verified tank-size rating" },
    { query: "مزيل كلور", name: /مزيل|مكيف|معالج.*(?:مي|ماء)|conditioner|dechlorinator/iu, ar: "مكيّف لمي الحنفية حسب الملصق", en: "a conditioner suited to the tap water" },
    { query: "اختبار", testFor: ["ammonia"], name: /امونيا|ammonia/iu, ar: "فحص أمونيا", en: "an ammonia test" },
    { query: "اختبار", testFor: ["nitrite"], name: /نتريت|نيتريت|nitrite/iu, ar: "فحص نتريت", en: "a nitrite test" },
];

function alreadyOwned(name: RegExp, questions: string[]) {
    let owned = false;
    for (const q of questions) {
        for (const part of normalized(q).split(/[،,؛;.؟?]|\s+(?:بس|لكن|but)\s+|\s+و(?=(?:ما |عندي))/u)) {
            if (!name.test(part)) continue;
            if (/ما (?:عندي|عندنا)|ماعندي|\b(?:do not have|don't have|without)\b/u.test(part)) owned = false;
            else if (/(?:عندي|عندنا)|\b(?:already have|i have|i own)\b/u.test(part)
                && !/اشتري|اريد|احتاج|\b(?:need|buy|want)\b/u.test(part.split(/عندي|عندنا|already have|i have|i own/u).at(-1) ?? "")) owned = true;
        }
    }
    return owned;
}

/** A starter quote prices available necessities separately from missing equipment. */
export async function quoteStartupEssentials(message: string, history: Turn[], fallbackLocale: Locale, search: Search) {
    const locale = shrimpQuestionLanguage(message, fallbackLocale);
    if (locale === "ckb") return;
    const previous = history.filter(h => h.role === "user").map(h => h.content).slice(-5);
    const current = normalized(message);
    const questions = [...previous, message];
    const setup = normalized(questions.join("، "));
    const newTank = /(?:اول مره.{0,24}حوض|اول حوض|حوض.{0,18}(?:فارغ|جديد)|حوضي جديد|(?:first|new|empty).{0,15}(?:tank|aquarium))/u;
    const list = /شنو اشتري اول|(?:قائمه|تجهيزات|اغراض).{0,35}(?:اساس|ضرور|قصيره|ميزاني|تحت|متوفر)|(?:قائمه|اساسيات).{0,30}الحوض|\b(?:starter (?:kit|list)|essentials|what (?:should|do) i (?:buy|get) first)\b/u;
    if (!newTank.test(setup) || !list.test(current) || /بحري|مالح|\b(?:saltwater|reef|marine)\b/u.test(setup)
        || /توصيل|شحن|delivery|shipping/u.test(current)) return;
    const cap = [...questions].reverse().map(q => readBudget(q)?.budget).find(Boolean);
    if (!cap) return;
    const litres = [...questions].reverse().map(q => normalized(q).match(/(?:حوض\S*|tank)(?:\s+(?:سعته|مالتي|of))?\s*(\d+)\s*(?:لتر|l\b)|\b(\d+)\s*(?:litres?|liters?)\s+tank/u))
        .find(Boolean);
    const size = litres ? Number(litres[1] ?? litres[2]) : undefined;
    const needed = essentials.filter(e => !alreadyOwned(e.name, questions));
    const lookups = await Promise.all(needed.map(slot => search({ query: slot.query, testFor: slot.testFor,
        ...(slot.query === "فلتر" && size ? { litres: size } : {}), cheapest: true })));
    const english = locale === "en";
    const lines: string[] = [];
    const missing: string[] = [];
    const products: AssistantOffer[] = [];
    let subtotal = 0;
    for (const [i, slot] of needed.entries()) {
        const label = english ? slot.en : slot.ar;
        const options = (lookups[i].data ?? []).flatMap(offer => offer.options.map(option => ({ offer, option })))
            .filter(({offer, option}) => option.stock > 0 && option.price > 0 && (slot.query !== "فلتر"
                || (size && option.tankSize && !/إسفنج|اسفنج|هوائي|sponge|air.driven/iu.test(offer.name))));
        // A verified multi-parameter kit can cover two needs in the same basket.
        // Different selectable tests on one parent listing still count separately.
        const alreadyIncluded = options.some(({ offer, option }) =>
            products.some(item => item.id === offer.id && item.options[0].variantId === option.variantId && item.options[0].label === option.label));
        if (lookups[i].success && alreadyIncluded) continue;
        const choice = options.sort((a, b) => a.option.price - b.option.price)[0];
        if (!lookups[i].success || !choice) {
            missing.push(label);
            continue;
        }
        const { offer, option } = choice;
        if (cap.exclusive ? subtotal + option.price >= cap.iqd : subtotal + option.price > cap.iqd) {
            missing.push(label + (english ? " (over the remaining budget)" : " (يتجاوز المبلغ الباقي)"));
            continue;
        }
        subtotal += option.price;
        products.push({ ...offer, options: [option], stock: option.stock, price: String(option.price), maxPrice: option.price,
            originalPrice: option.originalPrice, priceDisplay: formatOfferPrice(option.price, option.price, locale) });
        lines.push("• **" + offer.name + "**" + (option.label ? " (" + option.label + ")" : "") + " — " + formatOfferPrice(option.price, option.price, locale));
    }
    const notes = [english ? "For a freshwater start, establish filtration and check ammonia and nitrite before adding fish. Treat tap water as the conditioner label directs."
        : "إذا حوضك عذب، جهّز الفلترة وتأكد من دورة الحوض بفحص الأمونيا والنتريت قبل السمچ. لمي الحنفية استعمل المكيّف حسب ملصقه."];
    if (lines.length) notes.push(lines.join("\n"), (english ? "Subtotal for the priced options, before delivery: " : "مجموع القطع المسعّرة قبل التوصيل ") + formatOfferPrice(subtotal, subtotal, locale) + ".");
    if (missing.length) notes.push((english ? "I couldn’t verify options within this quote for: " : "ما كدرت أثبّت ضمن هالحسبة خيار مناسب لكل من ") + missing.join(english ? ", " : "، ") + ".");
    notes.push(english ? "Choose a heater after you know the species and measured water temperature; decorations can wait." : "اختيار السخان يعتمد على نوع السمچ وحرارة المي المقاسة. الديكور يكدر ينتظر.");
    return { text: notes.join("\n\n"), products };
}
