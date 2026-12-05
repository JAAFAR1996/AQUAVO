import type { Locale } from "../../shared/i18n/locales.js";
import type { ChatMessage } from "./gemini-ai.js";

// Established freshwater tanks. RSPCA Australia, "Why is water quality important
// when setting up a fish aquarium?"
// https://kb.rspca.org.au/categories/companion-animals/fish/why-is-water-quality-important-when-setting-up-a-fish-aquarium
export const routineCleaningReply = "إذا حوضك مي عذب ومستقر، خلّي السمچ بمكانه وامسح الكزاز من الداخل بإسفنجة مخصصة للحوض، بدون صابون. اسحب الوسخ من القاع بصوندة وبدّل تقريباً خُمس المي بالأسبوع. قبل ما تضيف المي الجديد، قرّب حرارته من حرارة الحوض وعالجه بمزيل الكلور والكلورامين حسب تعليمات العبوة.";

const routineCleaningQuestion = /^(?:شلون|كيف) (?:انظف|انضف|انظفلي) (?:الحوض|حوضي|حوض السمك|حوض السمچ)$/u;

function normalizeQuestion(text: string): string {
    return text.normalize("NFKC").replace(/[\u064B-\u065F\u0670ـ]/gu, "")
        .replace(/[إأآ]/gu, "ا").replace(/[؟?!.،]+$/gu, "").trim().replace(/\s+/gu, " ");
}

export function directShrimpReply(message: string, history: ChatMessage[], locale: Locale): string | undefined {
    const question = normalizeQuestion(message.trim()).toLowerCase();
    // Match the whole request so "food for live fish" and fish-care questions
    // still reach the catalog or the care assistant, respectively.
    if (/^(?:do you (?:have|sell|stock)|can i buy|are you selling) (?:any )?(?:live |living )?(?:fish|bettas?|shrimp|aquarium plants|live plants)(?: here| for sale)?$/u.test(question)) {
        return "AQUAVO sells aquarium supplies. We don’t sell live fish, shrimp or plants.";
    }
    if (/^(?:(?:ئایا )?(?:ماسی|ماسیی|ڕووەک|ڕووەکی|شرێمپ|شریمپ)(?: زیندوو)?(?:تان هەیە| هەیە| دەفرۆشن)|(?:ئایا )?ماسی دەفرۆشیت)$/u.test(question)) {
        return "AQUAVO پێداویستییەکانی ئەکواریۆم دەفرۆشێت. ماسی، شریمپ یان ڕووەکی زیندوو نافرۆشین.";
    }
    if (/^(?:تبيعون|عدكم|عندكم|اكو عندكم|هل تبيعون) (?:سمك|سمچ|اسماك|فايتر|روبيان|شريمب|نباتات حية|نباتات حيه|نباتات طبيعية)(?: زينة| زينه| حي| حيه| حية| للبيع)?$/u.test(question)) {
        return "AQUAVO يبيع تجهيزات ولوازم الأحواض فقط. السمچ والروبيان والنبات الحي ما نبيعه.";
    }
    if (locale !== "ar") return;
    if (/^(?:شنو اسمك|منو انت|شسمك|انت منو)$/u.test(question)) {
        return "آني شريمب، مساعد AQUAVO الذكي. أساعدك بالعناية بحوضك واختيار التجهيز المناسب إله.";
    }
    const firstQuestion = history.every(m => m.role !== "user" || /^(?:هلا|مرحبا|السلام عليكم)$/u.test(normalizeQuestion(m.content)));
    if (firstQuestion && question === "شلون اختار فلتر لحوضي") {
        return "اختار فلتر مجال حجم الحوض المكتوب بمواصفاته يشمل حوضك، وانتبه لقوة التيار خصوصاً إذا عندك فايتر أو صغار. شكد حجم حوضك باللتر؟";
    }
    // A previously mentioned marine tank, new setup, or sick fish can change
    // the answer. Leave conversations with substantive context to the model.
    if (routineCleaningQuestion.test(question) && firstQuestion) {
        return routineCleaningReply;
    }
    // Only convert a volume in an explicit follow-up to our own one-fifth advice.
    if (history.at(-1)?.role === "assistant" && history.at(-1)?.content === routineCleaningReply) {
        const digits = question.replace(/[٠-٩]/gu, c => String(c.charCodeAt(0) - 0x660));
        const volume = digits.match(/^(?:حوضي |حجمه |حجم حوضي )?(\d{1,5}(?:[.٫]\d+)?)\s*لتر(?:[ ،,]*(?:شكد|كم) (?:ابدل|اغير|اسحب)(?: منه)?)?$/u);
        if (volume) {
            const litres = Number(volume[1].replace("٫", "."));
            if (litres > 0) return `إذا كمية المي الفعلية بحوضك ${litres} لتر، خُمسها تقريباً ${Number((litres / 5).toFixed(2))} لتر بكل تبديل أسبوعي.`;
        }
    }
}

// Fluval's filtration guide distinguishes biological porous ceramic rings from
// solid ceramic prefilter rings; both types are sold as "ceramic rings".
const mediaRoles = {
    ar: {
        sponge: "إسفنجة الفلتر تمسك الوسخ العالق بالمي، وهم تعيش عليها بكتيريا نافعة.",
        ceramic: "حلقات السيراميك المسامية توفّر سطح للبكتيريا اللي تحوّل الأمونيا إلى نتريت وبعدين إلى نترات، وأكو حلقات صلبة مخصصة لحجز الوسخ قبل باقي الفلتر، فشوف النوع المكتوب على العبوة.",
    },
    en: {
        sponge: "Filter sponge traps suspended debris and can also host beneficial bacteria.",
        ceramic: "Porous ceramic rings provide a surface for bacteria that convert ammonia to nitrite and then nitrate, while solid ceramic prefilter rings are designed to catch debris, so check the label for the type.",
    },
    ckb: {
        sponge: "ئیسفەنجی فلتەر پاشماوە هەڵواسراوەکانی ئاو دەگرێت و بەکتریای بەسوودیش لەسەری دەژی.",
        ceramic: "بازنە سیرامیکییە کوندارەکان شوێن بۆ ئەو بەکتریایانە دابین دەکەن کە ئەمۆنیا دەگۆڕن بۆ نیتریت و پاشان نیترات، بەڵام بازنە ڕەقەکانی پێش‌فلتەر بۆ گرتنی پاشماوەن، بۆیە جۆرەکە لەسەر پاکەتەکە بخوێنەوە.",
    },
} satisfies Record<Locale, { sponge: string; ceramic: string }>;

export function filterMediaGuidance(locale: Locale): string {
    return mediaRoles[locale].sponge + " " + mediaRoles[locale].ceramic;
}

// Match the whole requested definition. Product choice, cleaning and combination
// questions still need an answer adapted to those circumstances.
export function filterMediaDefinition(message: string, locale: Locale): string | undefined {
    const text = normalizeQuestion(message.trim()).toLowerCase().replace(/[؟?!.،,]/gu, " ").replace(/\s+/gu, " ").trim();
    let matches = false;
    if (locale === "ar") {
        const question = text.replace(/ (?:اشرحلي|وضحلي) الفرق (?:بجملتين|باختصار)$/u, "")
            .replace(/ (?:بالحوض|بالفلتر)$/u, "")
            .replace(/(?:ال)?اسفنج(?:ة|ه)?(?: الفلتر)?/gu, "اسفنج")
            .replace(/(?:حلقات )?(?:ال)?سيراميك/gu, "سيراميك");
        if (/(?:حلقات|فلتر|حوض)/u.test(text) && /^(?:شنو|ما) (?:وظيف[ةه]|دور|فايد[ةه]|فائد[ةه]) سيراميك$/u.test(question)) return mediaRoles.ar.ceramic;
        const pair = /^(?:(?:شنو|ما|ما هو) الفرق بين|(?:شنو|ما) (?:وظيف[ةه]|دور|فايد[ةه]|فائد[ةه])) (اسفنج|سيراميك) و\s*(?:(?:شنو|ما) (?:وظيف[ةه]|دور|فايد[ةه]|فائد[ةه]) )?(اسفنج|سيراميك)$/u.exec(question);
        matches = !!pair && pair[1] !== pair[2];
    } else if (locale === "en") {
        const question = text.replace(/ (?:in (?:my|the|an) (?:filter|aquarium)|in (?:two|2) sentences)$/u, "");
        if (/^what (?:do ceramic rings do|are ceramic rings (?:for|used for))$/u.test(question)) return mediaRoles.en.ceramic;
        const pair = /^(?:what(?:'s| is) the difference between|what do|what are the roles of|compare) (?:the )?(?:filter )?(sponge|foam|ceramic rings) and (?:the )?(?:filter )?(sponge|foam|ceramic rings)(?: do)?$/u.exec(question);
        matches = !!pair && [pair[1], pair[2]].includes("ceramic rings") && pair[1] !== pair[2];
    } else {
        const question = text.replace(/(?:ئیسفەنج|ئیسپۆنج|سفەنج)(?:ی فلتەر)?/gu, "ئیسفەنج")
            .replace(/(?:بازنە(?:کانی)? |ئەڵقە(?:کانی)? )?س[یێ]رامیک(?:ییەکان|ەکان|ی)?/gu, "سیرامیک");
        const pair = /^(?:جیاوازی نێوان|جیاوازی) (ئیسفەنج|سیرامیک) و (ئیسفەنج|سیرامیک) چییە$/u.exec(question);
        matches = !!pair && pair[1] !== pair[2];
    }
    return matches ? filterMediaGuidance(locale) : undefined;
}

export const temporaryFailure: Record<Locale, string> = {
    ar: "ما كدرت أكمّل الجواب هسه. جرّب ترسل سؤالك مرة ثانية.",
    en: "I couldn’t finish that reply. Please send your question again.",
    ckb: "ئێستا نەمتوانی وەڵامەکە تەواو بکەم. تکایە پرسیارەکەت دووبارە بنێرەوە.",
};
