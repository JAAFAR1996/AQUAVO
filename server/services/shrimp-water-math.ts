import type { Locale } from "../../shared/i18n/locales.js";

type Turn = { role: string; content: string };

export interface WaterChangeCalculation {
    waterLitres: number;
    numerator: number;
    denominator: number;
    changeLitres: number;
    rounded: boolean;
}

function normalize(text: string) {
    return text.normalize("NFKC").toLowerCase().replace(/[أإآ]/gu, "ا").replace(/[\u064b-\u065fـ]/gu, "")
        .replace(/[٠-٩]/gu, d => String(d.charCodeAt(0) - 0x660))
        .replace(/[۰-۹]/gu, d => String(d.charCodeAt(0) - 0x6f0))
        .replace(/٫/gu, ".").replace(/٪/gu, "%").replace(/⁄/gu, "/");
}

const outOfScope = /تنصح|مناسب|خطر|جرع|مزيل|كلور|مكيف المي|سعر|اشتري|سم مكعب|سنتيمتر|دواء|ادوي|علاج|سماد|ملح|مريض|يلهث|تلهث|امونيا|ن[يت]ت?ريت|حصى|ديكور|تزاح|حوضين|حوض ثاني|او يمكن|يمكن يكون|اسمي|\b(?:dos(?:e|es|ing)|medicine|medication|conditioner|safe|recommend|advisable|price|cost|drops?|mg|cm|centimet(?:er|re)s?|fertilizer|salt|sick|ammonia|nitrite|substrate|gravel|decor|displace\w*|nominal|two tanks|another tank|other tank|maybe|possibly|gallons?|millilit(?:er|re)s?)\b|گونجاو|سەلامەت|دەرمان|نەخۆش|دوو حەوز|حەوزێکی تر|بەردەکان|دۆز/u;
const quantity = /شكد|كم لتر|كم اسحب|صح[؟? ]|كمية|يطلع|\bhow (?:much|many)\b|\bamount\b|\bright\?|چەند/u;
const changing = /ابد[لّ]|اغير|اسحب|تبديل|تغيير|\b(?:change|changing|replace|replacing|remove|removing)\b|بگۆڕ|دەگۆڕ|بگور/u;
const continuation = /تصحيح|صححت|قست مرة ثانية|نفس النسب|نفس الكسر|\b(?:correction|actually|same (?:fraction|percentage|proportion)|instead)\b|هەڵەم کرد|هەمان ڕێژە|جارێکی تر/u;
const ambiguous = /يبق[ىهي]|المتبقي|مرتين|مرات|بقي|دەمێنێتەوە|دوو جار|(?:نص|نصف|ربع|ثلث|خمس) لتر|\b(?:left|remaining|twice|times|half (?:a )?lit(?:re|er)|quarter of a lit(?:re|er))\b|\d\s*(?:[-–—]|to|or|او|بۆ)\s*\d|\b(?:between|either|at least|up to|or maybe)\b|ما بين|على الاقل|الى حد|یان/u;
const water = /حوض|المي|الماء|حەوز|ئاو|\b(?:tank|aquarium|water)\b/u;
const unit = "(?:lit(?:re|er)s?\\b|l\\b|لتر|لیتر)";
const amount = "(\\d+(?:\\.\\d+)?)\\s*" + unit;
// Require an actual water quantity; an unqualified tank label can denote nominal capacity.
const volumes = [
    new RegExp("(?:actual water volume|water volume|tank (?:holds|contains)|aquarium (?:holds|contains)|حجم (?:المي|الماء)(?: الفعلي)?|كمية (?:المي|الماء)|بڕی (?:ڕاستەقینەی )?ئاوەکە)\\s*(?:is |= |هو |هسه )?" + amount, "gu"),
    new RegExp("(?:حوضي|الحوض|حەوزەکەم)\\s*(?:بيه |بي |بيها |يحتوي )?" + amount + "(?:ی|ا)?\\s*(?:ئاو|مي|ماء)", "gu"),
    new RegExp(amount + "\\s+(?:of water|مي|ماء)\\s+(?:in (?:my|the) (?:tank|aquarium)|ب(?:ال)?حوضي?)", "gu"),
];

function waterVolume(text: string) {
    const values = new Set(volumes.flatMap(pattern => [...text.matchAll(pattern)].map(match => Number(match[1]))));
    if (values.size !== 1) return;
    const [basis] = values;
    // A proposed result (e.g. "one fifth of that is 18 litres, right?") is
    // checked against the stated basis. Other competing volumes are ambiguous.
    const withoutGuess = text.replace(new RegExp("(?:of that is|would that be|يعني اسحب|يعني ابدل)\\s*" + amount, "gu"), "");
    const otherVolume = [...withoutGuess.matchAll(new RegExp(amount, "gu"))].some(m => Number(m[1]) !== basis);
    return otherVolume ? undefined : basis;
}

const namedFractions: [RegExp, number][] = [
    [/\bhalf\b|(?:^|\s)(?:نصف|نص)(?:ها|ه| المي| الماء|\s|$)|نیوە|نیوی/u, 2],
    [/\b(?:one|a) third\b|ثلث|سێیەک/u, 3],
    [/\b(?:quarter|(?:one|a) fourth)\b|ربع|چارەک/u, 4],
    [/\b(?:one|a) fifth\b|(?:^|\s)خمس(?:ها|ه| المي| الماء|\s|$)|پێنجیەک/u, 5],
    [/\b(?:one|a) tenth\b|(?:^|\s)عشر(?:ها|ه| المي| الماء|\s|$)|دەیەک/u, 10],
];

function requestedFractions(text: string) {
    const percentages = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|percent\b|per cent\b|بالم(?:ئ|ي)[هة]|لە سەد)/gu)];
    if (!percentages.length && /%|percent\b|per cent\b|بالم(?:ئ|ي)[هة]|لە سەد/u.test(text)) return [];
    return [
        ...percentages.map(m => [Number(m[1]), 100]),
        ...[...text.matchAll(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/gu)].map(m => [Number(m[1]), Number(m[2])]),
        ...namedFractions.filter(([word]) => word.test(text)).map(([, divisor]) => [1, divisor]),
    ];
}

export function calculateWaterChange(message: string, history: readonly Turn[] = []): WaterChangeCalculation | undefined {
    const q = normalize(message);
    if (!quantity.test(q) || outOfScope.test(q) || ambiguous.test(q) || /[-−]\s*\d|\d[,٬]\d/u.test(q)) return;
    const previous = normalize(history.filter(turn => turn.role === "user").at(-1)?.content ?? "");
    const linked = continuation.test(q) && water.test(previous) && changing.test(previous)
        && !outOfScope.test(previous) && !ambiguous.test(previous);
    if (!(water.test(q) && changing.test(q)) && !linked) return;
    const waterLitres = waterVolume(q) ?? (linked && !new RegExp(amount, "u").test(q) ? waterVolume(previous) : undefined);
    let fractions = requestedFractions(q);
    if (!fractions.length && linked && /نفس النسب|نفس الكسر|same (?:fraction|percentage|proportion)|هەمان ڕێژە/u.test(q)) {
        fractions = requestedFractions(previous);
    }
    if (!waterLitres || !Number.isFinite(waterLitres) || fractions.length !== 1) return;
    const [numerator, denominator] = fractions[0];
    if (!(numerator > 0 && denominator > 0 && numerator <= denominator)) return;
    const exact = waterLitres * numerator / denominator;
    if (!Number.isFinite(exact)) return;
    const changeLitres = Number(exact.toFixed(3));
    if (!changeLitres) return;
    return { waterLitres, numerator, denominator, changeLitres, rounded: Math.abs(changeLitres - exact) > 1e-10 };
}

export function waterChangeMathReply(result: WaterChangeCalculation, locale: Locale): string {
    const { waterLitres, numerator, denominator, changeLitres, rounded } = result;
    const arithmetic = `${waterLitres} × (${numerator}/${denominator}) ${rounded ? "≈" : "="} ${changeLitres}`;
    if (locale === "en") return arithmetic + " litres.";
    if (locale === "ckb") return arithmetic + " لیتر.";
    return arithmetic + " لتر.";
}
