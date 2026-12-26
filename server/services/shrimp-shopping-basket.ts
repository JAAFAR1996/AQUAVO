import { deliveryFeeForOrder } from "../../shared/store-policy.js";
import type { Locale } from "../../shared/i18n/locales.js";
import type { AssistantOffer, CatalogRequest } from "./assistant-catalog.js";
import { shrimpQuestionLanguage } from "./shrimp-replies.js";

interface Turn {
    role: "user" | "assistant";
    content: string;
}
interface Sources {
    search: (request: CatalogRequest) => Promise<{ success: boolean; data?: AssistantOffer[] }>;
    shippingFee: () => Promise<number | undefined>;
}

// A quote is an example order for identifiable accessories. Equipment selection,
// diagnosis and requests with unknown additional items belong to the conversation.
const accessories = [
    {
        query: "خرطوم هواء",
        full: /(?:صونده|خرطوم|انبوب(?:ه)?|بوري) (?:ال)?هوا(?:ء)?|\b(?:airline(?: tubing| hoses?)?|air (?:hoses?|tubing))\b/,
        short: /صونده|خرطوم|\b(?:hose|tubing)\b/,
    },
    {
        query: "حجر هواء",
        full: /(?:حجر(?:ين|ان)?|احجار) (?:ال)?هوا(?:ء)?|\bair ?stones?\b/,
        short: /حجر(?:ين|ان)?|احجار|\bstones?\b/,
    },
    { query: "ميزان حرارة", full: /(?:ميزان|مقياس) (?:ال)?حراره|ترمومتر|\bthermometers?\b/ },
    { query: "سيفون", full: /سيفون|\bsiphons?\b/ },
    { query: "قطن فلترة", full: /قطن (?:ال)?فلتر(?:ه)?|\bfilter (?:wool|floss)\b/ },
] as const;

type Accessory = (typeof accessories)[number];
interface Line {
    item: Accessory;
    quantity: number;
    metres?: number;
    qualifiers: string[];
}
interface State {
    lines: Map<string, Line>;
    shipping: boolean;
    budget?: { amount: number; exclusive: boolean };
    previousQuantity?: number;
}
interface Selected {
    offer: AssistantOffer;
    option: AssistantOffer["options"][number];
    line: Line;
}

const moneyFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const amount = (val: number) => moneyFormat.format(val);
const numberWords: Record<string, number> = {
    واحد: 1,
    وحده: 1,
    واحده: 1,
    اثنين: 2,
    ثنين: 2,
    ثلاث: 3,
    ثلاثه: 3,
    اربعه: 4,
    خمس: 5,
    خمسه: 5,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    a: 1,
    an: 1,
};
const digits = "[0-9]+(?:[٬,][0-9]{3})*";
const integerOrWord = "(?:[0-9]+|" + Object.keys(numberWords).join("|") + ")";
const beforeQuantity = new RegExp("(?:^| )(" + integerOrWord + ")\\s*(?:x|×)?\\s*$");
const afterQuantity = new RegExp("^\\s*(?:عدد\\s+|[×x]\\s*)?(" + integerOrWord + ")(?=\\s|$)");
const budgetPattern = new RegExp(
    "(?:ميزاني(?:تي|تنا|ه)|حدي|سقفي|ضمن|اقل من|تحت|ما يتجاوز|عندي|budget(?: is| of)?|under|less than|up to)\\s+(?:طلعت\\s+|صارت\\s+)?(" +
        digits +
        ")\\s*(الف|الاف|k\\b|دينار|iqd\\b)?",
    "i",
);
const accounting =
    /مجموع|شكد (?:يط(?:لع|لعن)|تصير|يصير|الكل|اوفر)|كلها بشكد|احسب|الحسبه|ميزاني|توصيل|بدل (?:اثنين|واحد)|\b(?:total|delivery|budget|cost altogether|how much|save|instead)\b/;
const unrelated =
    /طلباتي|حاله طلبي|طلبيتي|رقم الطلب|كوبون|خصم|خارج العراق|دولي|للخارج|شحن سريع|سعر خاص|شحن مجاني|شلون انظف|شلون اركب|تلهث|مريض|يناسب|حراره المي|\b(?:my order|order status|overseas|international|coupon|discount|free shipping|express delivery|how (?:do|to)|sick|compatible)\b/;
// A price question after an unrecognized product name does not turn that clause
// into delivery metadata. Drop the quote unless every requested item is accounted for.
const basketMetadata =
    /^(?:و)?(?:ال)?(?:غلطت|تذكرت|غيرت رايي|تصحيح|تمام|زين|عندي|حدي|شنو المتوفر|مو |يبقى|اذا السعر|مجموع|ميزاني|احسب|حسبه|شكد|كم|بسعر|توصيل|شحن|تحت|اقل من|ضمن|بافتراض|بدون (?:ال)?توصيل)|^(?:what|okay|now|actually|total|budget|only|under|less than|including|excluding|without|how much|my (?:budget|limit)|if the price)\b/;
const colors = [
    ["اسود", "black"],
    ["ابيض", "white"],
    ["ازرق", "blue"],
    ["احمر", "red"],
    ["رقمي", "digital"],
    ["زجاجي", "glass"],
] as const;

function normalized(raw: string): string {
    return raw
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
        .replace(/[أإآ]/g, "ا")
        .replace(/ة/g, "ه")
        .replace(/[ـ\u064B-\u065F]/g, "")
        .replace(/د\s*\.\s*ع/g, "دينار")
        .replace(/٫/g, ".")
        .replace(/\s+/g, " ")
        .trim();
}

function readBudget(text: string) {
    const match = budgetPattern.exec(text);
    if (!match || (!match[2] && match[0].startsWith("عندي"))) return;
    const value = Number(match[1].replace(/[٬,]/g, "")) * (/^(?:الف|الاف|k)$/.test(match[2] || "") ? 1000 : 1);
    if (Number.isSafeInteger(value) && value > 0)
        return { amount: value, exclusive: /اقل من|تحت|under|less than/.test(match[0]) };
}

function quantityOf(word: string): number {
    return numberWords[word] ?? Number(word);
}
function lengthInMetres(text: string): number | undefined {
    if (/مترين|متران|two met(?:res|ers)/.test(text)) return 2;
    const measure = /(\d+(?:\.\d+)?)\s*(?:متر|امتار|met(?:re|er)s?\b|m\b)/.exec(text);
    return measure ? Number(measure[1]) : undefined;
}

function basketTurn(raw: string, prior?: State): State | undefined {
    const text = normalized(raw);
    if (/دبي|تركيا|لندن|اوربا|السعوديه|للامارات|\b(?:dubai|turkey|kuwait|riyadh|london)\b/.test(text)) return;
    if (unrelated.test(text) || /\$|€|دولار|يورو|\b(?:usd|eur|dollars?|euros?)\b/.test(text)) return;
    const reconsidering =
        /بدل|غلطت|بس |بدون|عندي |بقي|اخر اختيار|مترين|\b(?:only|instead|already|now|remaining)\b/.test(text);
    if (!accounting.test(text) && !(prior && reconsidering)) return;

    const freshItem = accessories.some((item) => item.full.test(text) && !prior?.lines.has(item.query));
    const repeatsItem = accessories.some(
        (item) => prior?.lines.has(item.query) && (item.full.test(text) || ("short" in item && item.short.test(text))),
    );
    if (
        freshItem &&
        !repeatsItem &&
        !/اضف|ضيف|زيد|بعد (?:اكو|احتاج)|عليهم|وياهن|\b(?:add|also|in addition)\b/.test(text)
    )
        prior = undefined;
    const lines = new Map(prior?.lines);
    if (/(?:خلي|اريد|احتاج) بس|\b(?:only want|just want|only keep)\b/.test(text)) lines.clear();
    const state: State = { lines, shipping: prior?.shipping ?? false, budget: readBudget(text) ?? prior?.budget };
    if (/توصيل|الشحن|\b(?:delivery|shipping)\b/.test(text))
        state.shipping =
            !/بدون (?:ال)?(?:توصيل|شحن)|قبل (?:ال)?(?:توصيل|شحن)|\b(?:before|without|excluding) (?:delivery|shipping)\b/.test(
                text,
            );

    let recognized = false;
    if (/(?:ماركه|براند|موديل|حصرا|\b(?:brand|model|must be)\b)|[a-z][a-z-]*\d/i.test(text)) return;
    // Separate distinct merchandise, quantities and corrections while keeping "واحد" and "ويا" intact.
    const clauses = text.split(
        /(?<!\d)[.،,؛;!?؟]|[.،,؛;!?؟](?!\d)|\s+و(?!(?:احد|حده|اط|ات|يا))(?=[\p{L}])|\s+(?:and|plus|مع)\s+|\+/u,
    );
    for (const rawClause of clauses) {
        const clause = rawClause.trim();
        if (!clause) continue;
        let matched = false;
        for (const item of accessories) {
            const previous = prior?.lines.get(item.query);
            const hit = item.full.exec(clause) ?? (previous && "short" in item ? item.short.exec(clause) : undefined);
            if (!hit) continue;
            matched = true;
            recognized = true;
            const before = clause.slice(0, hit.index),
                after = clause.slice(hit.index + hit[0].length);
            if (
                /(?:ما (?:اريد|احتاج)|استبعد|شيل|احذف|بدون|\b(?:already have|remove|without|drop))\s*(?:اشتري\s+|the\s+|ال)?$/.test(
                    before,
                ) ||
                (/(?:عندي|عدي|عندنا)\s*(?:ال)?$/.test(before) && /بالبيت|كافي|موجود/.test(clause))
            ) {
                lines.delete(item.query);
                continue;
            }
            const afterHit = afterQuantity.exec(after);
            const afterIsSize =
                afterHit &&
                /^\s*(?:دينار|الف|iqd|ملم|سم|متر|امتار|mm|cm|met(?:res?|ers?)|m\b)/.test(
                    after.slice(afterHit[0].length),
                );
            const beforeHit = beforeQuantity.exec(before);
            const quantityWord = (afterIsSize ? undefined : afterHit?.[1]) ?? beforeHit?.[1];
            const quantity = quantityWord
                ? quantityOf(quantityWord)
                : /حجرين|حجران/.test(hit[0])
                  ? 2
                  : (previous?.quantity ?? 1);
            if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 100) return;
            const qualifiers: string[] = colors
                .filter((group) => group.some((c) => clause.includes(c)))
                .map((group) => group[0]);
            const dimensions = clause.match(/\d+\s*[×x]\s*\d+\s*(?:ملم|mm)|\d+(?:\.\d+)?\s*(?:ملم|mm|سم|cm)/g) ?? [];
            const typed = qualifiers.concat(dimensions);
            const line: Line = { item, quantity, qualifiers: typed.length ? typed : (previous?.qualifiers ?? []) };
            if (item.query === "خرطوم هواء") line.metres = lengthInMetres(clause) ?? previous?.metres;
            if (previous && previous.quantity !== quantity) state.previousQuantity = previous.quantity;
            lines.set(item.query, line);
        }
        if (!matched && !basketMetadata.test(clause) && !/^(?:اريد|احتاج|i need|i want)\s/.test(clause)) return;
        if (!matched && /^(?:اريد|احتاج|i need|i want)\s/.test(clause) && lengthInMetres(clause) === undefined) return;
        // An additional requested article must never disappear from a "complete" total.
        if (
            !matched &&
            /فلتر|سخان|هوائيه|مضخ|رمل|تربه|صمام|ديكور|اناره|سماد|معالج|فحص|شبك|\b(?:heater|filter|pump|substrate|valve|food|lamp|net)\b/.test(
                clause,
            )
        )
            return;
    }
    if (
        !recognized &&
        !(prior && /ميزاني|المجموع|احسب|الحسبه|اخر اختيار|ضمنها|مترين|\b(?:budget|total|metres|meters)\b/.test(text))
    )
        return;
    if (!lines.size) return;
    const tube = lines.get("خرطوم هواء");
    const metres = lengthInMetres(text);
    if (tube && metres !== undefined) lines.set("خرطوم هواء", { ...tube, metres });
    return state;
}

function matchesOption(line: Line, offer: AssistantOffer, option: AssistantOffer["options"][number]): boolean {
    if (
        !Number.isSafeInteger(option.price) ||
        option.price <= 0 ||
        !Number.isFinite(option.stock) ||
        option.stock < line.quantity
    )
        return false;
    const material = normalized(option.label ?? offer.name)
        .replace(/\s+/g, "")
        .replace(/mm/g, "ملم")
        .replace(/cm/g, "سم")
        .replace(/x/g, "×");
    if (line.metres !== undefined) {
        const length = lengthInMetres(normalized(option.label ?? "")) ?? lengthInMetres(normalized(offer.name));
        if (length === undefined || line.metres <= 0 || length < line.metres) return false;
    }
    return line.qualifiers.every((q) => {
        const aliases = colors.find((group) => group[0] === q);
        if (aliases) return aliases.some((word) => material.includes(word));
        const size = q.replace(/\s+/g, "").replace(/mm/g, "ملم").replace(/cm/g, "سم").replace(/x/g, "×");
        return new RegExp("(?<![\\d.×-])" + size.replaceAll(".", "\\.") + "(?![\\d.×-])").test(material);
    });
}

async function select(line: Line, sources: Sources): Promise<Selected | undefined> {
    const r = await sources.search({ query: line.item.query, cheapest: true });
    if (!r.success) return;
    const candidates = (r.data ?? []).flatMap((offer) =>
        offer.options.filter((o) => matchesOption(line, offer, o)).map((option) => ({ offer, option, line })),
    );
    return candidates.sort((a, b) => a.option.price - b.option.price)[0];
}

/** Read-only example basket, priced again from sellable individual options on every turn. */
export async function quoteShoppingBasket(
    message: string,
    history: Turn[],
    locale: Locale,
    sources: Sources,
): Promise<{ text: string; products: AssistantOffer[] } | undefined> {
    const language = shrimpQuestionLanguage(message, locale);
    if (language === "ckb") return;
    let previous: State | undefined;
    for (const turn of history.slice(-20)) {
        if (turn.role === "user") previous = basketTurn(turn.content, previous);
    }
    const state = basketTurn(message, previous);
    if (!state) return;
    const english = language === "en";
    const lines = Array.from(state.lines.values());
    const [chosen, fee] = await Promise.all([
        Promise.all(lines.map((line) => select(line, sources))),
        state.shipping ? sources.shippingFee() : Promise.resolve(undefined),
    ]);
    const confirmed = chosen.filter((s): s is Selected => s !== undefined);
    const money = (n: number) => amount(n) + (english ? " IQD" : " د.ع");
    const parts = confirmed.map(({ line, offer, option }) => {
        const label = option.label ? " (" + option.label + ")" : "";
        return `• **${offer.name}**${label} × ${line.quantity} = ${money(line.quantity * option.price)}`;
    });
    const products = confirmed.map(({ offer, option }) => ({
        ...offer,
        options: [option],
        price: String(option.price),
        maxPrice: option.price,
        priceDisplay: money(option.price),
        stock: option.stock,
    }));
    const missing = lines.filter((_, i) => !chosen[i]);
    if (missing.length) {
        const list = missing.map((l) => l.item.query).join(english ? ", " : "، ");
        parts.push(
            english
                ? `I couldn’t verify a priced option for the requested quantity or size of: ${list}. The basket total is still unknown.`
                : `ما كدرت أتحقق من خيار بالعدد أو القياس المطلوب لـ ${list}. بعد ما نكدر نحسب مجموع السلة كلها.`,
        );
        return { text: parts.join("\n"), products };
    }
    const length = state.lines.get("خرطوم هواء")?.metres;
    if (length !== undefined)
        parts.push(
            english
                ? `For ${length} m, this price is for the full listed pack.`
                : `حتى لو تحتاج ${length} متر، الحسبة على عبوة الصوندة الكاملة بالقياس المذكور.`,
        );
    const subtotal = confirmed.reduce((total, { option, line }) => total + option.price * line.quantity, 0);
    if (state.shipping && (fee === undefined || !Number.isSafeInteger(fee) || fee < 0)) {
        parts.push(
            english
                ? `Items: ${money(subtotal)}. I couldn’t verify the delivery fee or the delivered total.`
                : `القطع ${money(subtotal)}. أجرة التوصيل ما تأكدت منها حتى أحسب المجموع وياه.`,
        );
        return { text: parts.join("\n"), products };
    }
    const delivery = state.shipping ? deliveryFeeForOrder(subtotal, fee!) : 0;
    const total = subtotal + delivery;
    if (state.shipping) parts.push(delivery === 0 && fee! > 0
        ? (english ? "Delivery: free, the products are over 100,000 IQD" : "التوصيل مجاني لأن المنتجات أكثر من 100,000 د.ع")
        : (english ? "Base delivery once: " : "التوصيل الأساسي مرة وحدة ") + money(delivery));
    parts.push(
        (english
            ? state.shipping
                ? "Delivered total: "
                : "Items total: "
            : state.shipping
              ? "المجموع ويا التوصيل "
              : "مجموع القطع قبل التوصيل ") + money(total),
    );
    if (state.budget) {
        const ok = state.budget.exclusive ? total < state.budget.amount : total <= state.budget.amount;
        parts.push(
            english
                ? (ok ? "Fits" : "Does not meet") + ` your ${money(state.budget.amount)} budget.`
                : (ok ? "يدخل ضمن" : "ما يدخل ضمن") + ` ميزانيتك ${money(state.budget.amount)}.`,
        );
    }
    const only = confirmed.length === 1 ? confirmed[0] : undefined;
    if (
        only &&
        state.previousQuantity &&
        state.previousQuantity > only.line.quantity &&
        /اوفر|فرق|\bsav(?:e|ing)/.test(normalized(message)) &&
        only.option.stock >= state.previousQuantity
    ) {
        const savings = only.option.price * (state.previousQuantity - only.line.quantity);
        parts.push(english ? `You save ${money(savings)} on the same option.` : `لنفس الخيار توفر ${money(savings)}.`);
    }
    return { text: parts.join("\n"), products };
}
