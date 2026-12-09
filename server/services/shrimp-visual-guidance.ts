import type { Locale } from "../../shared/i18n/locales.js";
import { shrimpCareSources } from "../../shared/shrimp-care-sources.js";

type Turn = { role: "user" | "assistant"; content: string };

const depth = {
    ar: "من جهة الكزاز الأمامي، حط الصخرة الكبيرة أقرب إلك وعلى جنب، والصغيرة وراها وأبعد بشوي بحيث تبقى باينة. فرق الحجم والمسافة يخلي العين تشوف الصغيرة أبعد ويعطي الحوض عمق أكثر.",
    en: "From the front, place the larger rock nearer to you and off to one side, then put the smaller one farther back where it stays visible. The difference in size and distance makes the smaller rock seem farther away.",
    ckb: "لە پێشەوەی حەوزەکەوە، بەردە گەورەکە نزیکتر بە خۆت و کەمێک لە لایەک دابنێ. ئەوەی بچووکترە لە پشتەوە و دوورتر دابنێ بە جۆرێک دیار بێت. جیاوازیی قەبارە و دووری وای دەکات حەوزەکە قووڵتر دیار بێت.",
};
const camera = {
    ar: "ثبّت الموبايل بنفس المكان والزاوية، وطفّي الفلاش والفلاتر. إذا الكاميرا بيها وضع يدوي، ثبّت توازن الأبيض (WB) والتعريض بنفس القيم بالصورتين، وغيّر بس لون ضو الحوض. إذا توازن الأبيض يبقى تلقائي، ممكن الموبايل يغيّر اللون من عنده.",
    en: "Keep the phone in the same place at the same angle. Turn off flash and filters. If the camera app has manual controls, keep white balance and exposure the same for both photos and change only the tank light. Automatic white balance may change how the colors look between shots.",
    ckb: "مۆبایلەکە لە هەمان شوێن و گۆشە دابنێ و فلاش و فیلتەرەکان بکوژێنەوە. ئەگەر کامێراکەت ڕێکخستنی دەستی هەیە، هاوسەنگیی سپی (WB) و بڕی ڕووناکیی وێنەکە لە هەردوو وێنەکەدا یەکسان بگرە و تەنها ڕەنگی ڕووناکیی حەوزەکە بگۆڕە. هاوسەنگیی سپیی خۆکار دەکرێت ڕەنگەکان بگۆڕێت.",
};

function normalize(text: string): string {
    return text.toLowerCase().normalize("NFKC").replace(/[أإآ]/gu, "ا").replace(/[\u064b-\u065fـ]/gu, "").replace(/\s+/gu, " ").trim();
}

const rock = /صخر|حجر|حجار|\b(?:rocks?|stones?)\b|بەرد/u;
const frontView = /من (?:ال)?(?:قدام|كدام|امام|واجه[ةه])|\bfrom the front\b|لە پێشەوە/u;
const otherView = /(?:من|ومن) (?:ال)?(?:جنب|فوك|فوق|خلف|جانبين|جهتين)|جانبي|\b(?:side|top|above|back view|both directions)\b|لە سەرەوە|لە لاتەنیشت/u;
const fish = /سم[چك]|اسماك|\bfish\b|ماسی/u;
const light = /ضو|اضاء|\blight(?:ing|s)?\b|ڕووناکی/u;

export function reviewedVisualReply(message: string, history: readonly Turn[], locale: Locale) {
    const q = normalize(message);
    // Leave mixed care, shopping and other viewing goals on their usual routes.
    if (/يلهث|يموت|مات|نفوق|مريض|انجرح|دواء|علاج|تسرب|انكسر|بشكد|بكم|سعر|اشتري|ما اريد|\b(?:injured|sick|died|cracked|leak|price|buy|don't want)\b|نەخۆش|نرخ/u.test(q)) return;
    const language = /[ەێڕۆڵ]/u.test(q) ? "ckb" : /[\u0621-\u064aچگ]/u.test(q) ? "ar" : /[a-z]/u.test(q) ? "en" : locale;
    if (rock.test(q) && frontView.test(q) && !otherView.test(q)
        && /كبير|\b(?:large|larger|big|bigger)\b|گەورە/u.test(q) && /صغير|\bsmall(?:er)?\b|بچووک/u.test(q)
        && /يب(?:ين|ان).*اعمق|عمق بصري|احساس بالعمق|\b(?:look deeper|sense of depth|appears? deeper)\b|قووڵتر/u.test(q)
        && /احط|ارتب|اخلي|اضع|\b(?:place|arrange|put)\b|دابنێ/u.test(q)) {
        return { text: depth[language], sources: [shrimpCareSources.depthPerspective] };
    }

    const phone = /موبايل|هاتف|ايفون|\b(?:phone|smartphone|iphone)\b|مۆبایل/u.test(q);
    const compare = /اقارن|مقارن[ةه]|\bcompar(?:e|ing|ison)\b|بەراورد/u.test(q);
    const settings = /اثبت|اعدادات|\b(?:lock|settings|keep fixed)\b|ڕێکخستن/u.test(q);
    if (!phone || !compare || !settings || !/اصور|صورتين|كامير|\b(?:photos?|pictures?|camera)\b|وێنە/u.test(q)) return;
    const prior = normalize(history.filter(turn => turn.role === "user").at(-1)?.content ?? "");
    const referring = /هذني اللونين|هاللونين|هذين اللونين|الضوين|\b(?:these|those) (?:two )?(?:lights|colors|colours)\b|ئەم دوو ڕەنگە/u.test(q);
    const scene = referring ? prior + " " + q : q;
    if (fish.test(scene) && light.test(scene) && /ابيض|white|سپی/u.test(scene) && /ازرق|\bblue\b|شین/u.test(scene)) {
        return { text: camera[language], sources: [shrimpCareSources.phoneCamera] };
    }
}
