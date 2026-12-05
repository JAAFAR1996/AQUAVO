import type { Locale } from "../../shared/i18n/locales.js";
import { formatOfferPrice, type AssistantOffer } from "./assistant-catalog.js";

const digits = (s: string) => s.replace(/[٠-٩۰-۹]/gu, c => String(c.charCodeAt(0) - (c < "۰" ? 0x660 : 0x6f0)))
    .replace(/[,٬](?=\d{3}(?:\D|$))/gu, "").replace(/٫/gu, ".");
const numberWithUnit = /(?:\d+(?:\.\d+)?)\s*(?:ألف|الف|آلاف|الاف|هەزار|thousand|[kK]\b)?\s*(?:د\s*\.?\s*ع|دينار|دینار|IQD|Iraqi dinars?)/giu;
const roughPrice = /(?:السعر|بسعر|سعر(?:ه|ها)?|يكلف|ثمن|المجموع|total|costs?|price)\s*[:=]?\s*(?:تقريبا[ً]?|حوالي|about)?\s*[\d٠-٩۰-۹]/iu;
const bareThousands = /\d+(?:[.,]\d+)?\s*(?:ألف|الف|آلاف|الاف|هەزار|thousand\b)/iu;
const moneyTable = /\|[^\n]*(?:السعر|دينار|د\.ع|price|IQD|نرخ)[^\n]*\|/iu;
const shopping = /ميزانيت|ميزانيتي|اريد.*(?:شي|قطعه)|ميتوفّر|بضاعة|السلة|الشراء|تبيعون|موجود بالمتجر|اكو.*متوفر|اشتر[يى]|أشتري|أشتريه|اشتريه|شنو آخذ|شتنصح.*آخذ|رشح|رشّح|ترش[يّ]ح|ميزاني|سعر|بشكد|بالسلة|التوصيل|عندكم|عدكم|بالمتجر|\b(?:buy|purchase|budget|price|available|in stock|delivery)\b|بەردەست|بکڕم|نرخ/iu;

export function isShoppingTurn(message: string): boolean {
    return shopping.test(message);
}

export interface ShoppingReview {
    text: string;
    products: AssistantOffer[];
}

// The model chooses and explains. Only the server interpolates an offer or an option price.
// A missing marker produces no card, irrespective of which candidates were retrieved.
export function renderShoppingReply(draft: string, offers: AssistantOffer[], locale: Locale): ShoppingReview | undefined {
    const selected = new Map<string, AssistantOffer>();
    let unknown = false;
    const text = draft.replace(/\[\[item:(\d+)(?:\/(\d+))?\]\]/gu, (_, item: string, option: string | undefined) => {
        const offer = offers[Number(item) - 1];
        const variant = option === undefined ? undefined : offer?.options[Number(option) - 1];
        if (!offer || (option !== undefined && !variant)) {
            unknown = true;
            return "";
        }
        const listing = variant ? { ...offer, options: [variant], price: String(variant.price), maxPrice: variant.price,
            originalPrice: variant.originalPrice, stock: variant.stock,
            priceDisplay: formatOfferPrice(variant.price, variant.price, locale) } : offer;
        const existing = selected.get(offer.id);
        // Where two variants are compared, the common card must cover both prices.
        selected.set(offer.id, existing && existing.options !== listing.options ? offer : listing);
        const label = variant?.label ? " (" + variant.label + ")" : "";
        return "**" + offer.name + "**" + label + " — " + formatOfferPrice(Number(listing.price), listing.maxPrice, locale);
    });
    // Never treat a partially generated or unknown reference as a real SKU.
    if (unknown || /\[\[\s*item\b/i.test(text)) return;
    // Quotes and totals are rendered by the application, never taken from model memory.
    const plain = digits(draft.replace(/\[\[item:\d+(?:\/\d+)?\]\]/gu, ""));
    if (!selected.size && /هواي[هة].{1,45}(?:عدنا|عندنا)|(?:متوفر|موجود)[هة]? (?:عدنا|عندنا|بمتجرنا)|(?:نوفر|متوفرين|عدنا|عندنا) (?:منه|منها|العديد|هواي|عدة موديلات)|\bwe (?:stock|have in stock|carry|currently sell)\b/iu.test(plain)
        && !/مو (?:متوفر|موجود)|ما (?:عدنا|عندنا|متوفر)|not in stock|do not carry/iu.test(plain)) return;
    if (Array.from(plain.matchAll(numberWithUnit)).length || roughPrice.test(plain) || moneyTable.test(plain) || bareThousands.test(plain)
        || /(?:^|\s)بـ?\s*\d+(?:\.\d+)?\s*(?:ألف|الف|آلاف|الاف)/u.test(plain)) return;
    return { text, products: [...selected.values()] };
}
