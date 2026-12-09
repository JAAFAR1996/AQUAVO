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

const namedFractions: [string, number, number][] = [
    ["three[- ]quarters?|ثلاث[هة] ارباع|سێ چارەک", 3, 4],
    ["two[- ]thirds?|ثلثين|ثلثان|دوو سێیەک", 2, 3],
    ["(?:one[- ]|a )?half|نصف(?:ها|ه)?|نص(?:ها|ه)?|نیوەی?|نیوی", 1, 2],
    ["(?:one[- ]|a )third|ثلث(?:ها|ه)?|سێیەک", 1, 3],
    ["(?:(?:one[- ]|a )?quarter|(?:one[- ]|a )fourth)|(?:ال)?ربع(?:ها|ه)?|چارەک(?:ێکی?|ەکەی|ەکە|ەی|ی)?", 1, 4],
    ["(?:one[- ]|a )fifth|خمس(?:ها|ه)?|پێنجیەک", 1, 5],
    ["(?:one[- ]|a )tenth|عشر(?:ها|ه)?|دەیەک", 1, 10],
];
const namedPatterns = namedFractions.map(([name, numerator, denominator]) => ({
    pattern: new RegExp("(?<![\\p{L}\\p{N}-])(?:" + name + ")(?![\\p{L}\\p{N}-])", "gu"),
    numerator, denominator,
}));
const sameFraction = /نفس النسب|نفس الكسر|same (?:fraction|percentage|proportion)|هەمان ڕێژە/u;
const pastOrDeclined = /البارح|امس|سابق|جنت|كنت|متعود|عاده|عادة|دائما|بدلت|غيرت|سحبت|ما (?:راح |دا )?(?:اريد|ابدل|اغير|اسحب)|مو |لا (?:اريد|ابدل|اغير|اسحب)|\b(?:yesterday|previously|last time|last week|used to|was going to|usually|normally|routinely|always|no need|changed|replaced|removed|did|not|never|don['’]?t|instead of|rather than)\b|هەمیشە|زۆرجار|دوێنێ|جارێکی پێشوو|گۆڕیم|گۆڕیومە|ناگۆڕ|نامەوێ|مەگۆڕ/u;
const otherMeasurement = /(?:\b(?:ph|gh|kh|ppm|nitrate|salinity|temperature|flow|oxygen|hardness|concentration)\b|حموض|ملوح|حرار[هة]|تركيز|گەرمی|تفتی|چڕی)/u;

function portionIn(text: string, correctedQuantity: boolean) {
    const fractions: number[][] = [];
    const remember = (numerator: number, denominator: number) => {
        fractions.push([numerator, denominator]);
        return "§";
    };
    // Consume longer compound fractions before bare words. Any second fraction
    // or leftover percentage marker makes the requested operation ambiguous.
    if (text.includes("§")) return;
    let marked = text.replace(/(\d+(?:\.\d+)?)\s*(?:%|percent\b|per cent\b|بالم(?:ئ|ي)[هة]|لە سەد)/gu,
        (_, n: string) => remember(Number(n), 100));
    marked = marked.replace(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/gu,
        (_, n: string, d: string) => remember(Number(n), Number(d)));
    for (const { pattern, numerator, denominator } of namedPatterns) {
        marked = marked.replace(pattern, () => remember(numerator, denominator));
    }
    if (fractions.length !== 1 || /%|percent\b|per cent\b|بالم(?:ئ|ي)[هة]|لە سەد/u.test(marked)) return;
    // The portion must be the direct object of a planned water change, or the
    // explicitly queried result of the preceding water-change calculation.
    const bound = /\b(?:i (?:will|want to|plan to|intend to|am going to)|if i|how (?:much|many)(?: water| litres| liters)? (?:do i|would i|to)) (?:replace|remove|change)(?: (?:the )?water)? (?:for )?(?:a )?§(?=\s*(?:[.,;?!]|$)| (?:of (?:the |my |tank )?water|of it|of that|water change|change)\b)|\b(?:how much (?:is|for)|i (?:want|plan)|(?:change|remove) for) (?:a )?§ (?:water )?change\b/u.test(marked)
        || /(?:ابدل|اغير|اسحب) §(?=$|[،,.؟?!;؛]| (?:المي|الماء|من (?:المي|الماء)|شكد|كم|يطلع|هسه))/u.test(marked)
        || /(?:^|[.،,؟?]\s*|ئەگەر |دەمەوێت )§ (?:بگۆڕم|دەگۆڕم|بگورم)/u.test(marked)
        || (correctedQuantity && /§ of (?:that|it) (?:is|would be)|(?:^|[.؟?،,]\s*|ئێستا )§ چەند|§ (?:منها |منه )?(?:شكد|كم)/u.test(marked));
    return bound ? fractions[0] : undefined;
}

export function calculateWaterChange(message: string, history: readonly Turn[] = []): WaterChangeCalculation | undefined {
    const q = normalize(message);
    if (!quantity.test(q) || outOfScope.test(q) || pastOrDeclined.test(q) || otherMeasurement.test(q) || ambiguous.test(q) || /[-−]\s*\d|\d[,٬]\d/u.test(q)) return;
    const previous = normalize(history.filter(turn => turn.role === "user").at(-1)?.content ?? "");
    const linked = continuation.test(q) && water.test(previous) && changing.test(previous)
        && !outOfScope.test(previous) && !pastOrDeclined.test(previous) && !otherMeasurement.test(previous) && !ambiguous.test(previous);
    if (!(water.test(q) && changing.test(q)) && !linked) return;
    const waterLitres = waterVolume(q) ?? (linked && !new RegExp(amount, "u").test(q) ? waterVolume(previous) : undefined);
    // Inherit a fraction only for a literal “same fraction” follow-up. A new
    // supplied share, even if it cannot be parsed, must never be replaced by history.
    const same = linked && sameFraction.test(q) && !/[٪%/]|\b(?:half|third|fourth|quarter|fifth|tenth|percent)\b|ثلث|ربع|نصف|خمس|چارەک|نیوە/u.test(q);
    const fraction = same ? portionIn(previous, false) : portionIn(q, linked);
    if (!waterLitres || !Number.isFinite(waterLitres) || !fraction) return;
    const [numerator, denominator] = fraction;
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

/** Read a conditioner dilution from the owner's label and the volume actually being added.
 * Tank capacity, assistant guesses and medication directions are never inputs. */
export function conditionerLabelMath(message: string, history: readonly Turn[]) {
    const q = normalize(message);
    if (!/كلور|dechlorinat|chloramin/u.test(q) || !/مكتوب|ملصق|عبو[هة]|label|bottle/u.test(q) ||
        !/شكد|اشكد|كم |how much/u.test(q) || /علاج|دواء|سماد|تسمم|medicine|medication|fertiliz/u.test(q)) return;
    const ratio = /(?<![\d.-])(\d+(?:\.\d+)?)\s*(?:مل(?:لتر)?|ml)\s*(?:لكل|per|for each)\s*(\d+(?:\.\d+)?)\s*(?:لتر|litres?|liters?|l\b)\s*(?:من )?(?:المي الجديد|مي جديد|ماء جديد|الماء الجديد|(?:of )?(?:new|replacement) water)/giu;
    if (/جرعتين|مضاعف|\bdouble\b|او يمكن|\d\s*[-–−]\s*\d|\d[٬,]\d|سعر|بشكد|بكم|فلتر|سخان|ميزاني|مشخّص|price|budget|heater|filter/u.test(q)) return;
    const ratios = [...q.matchAll(ratio)];
    if (ratios.length !== 1) return;
    // Remove the label ratio before looking for the customer's separate replacement volume.
    const withoutRatio = q.replace(ratio, "");
    const volumeTurn = /\d\s*(?:لتر|litres?|liters?|l\b)/iu.test(withoutRatio)
        ? withoutRatio : normalize(history.filter(turn => turn.role === "user").at(-1)?.content ?? "");
    if (/تقريبا|يمكن|يمكنه|بين|بدل من|مو |حوضين|حوض ثاني|\d\s*[-–−]|\b(?:maybe|between|not|another tank|instead of)\b/u.test(volumeTurn)) return;
    const volumes = [...volumeTurn.matchAll(/(?<![\d.\-])(\d+(?:\.\d+)?)\s*(?:لتر|litres?|liters?|l\b)\s*(?:من )?(?:مي جديد|ماء جديد|المي الجديد|الماء الجديد|(?:of )?(?:new|replacement) water)/gu)];
    if (volumes.length !== 1) return;
    const ml = Number(ratios[0][1]), labelLitres = Number(ratios[0][2]), newLitres = Number(volumes[0][1]);
    if (!ml || !labelLitres || !newLitres) return;
    const exact = newLitres * ml / labelLitres;
    const result = Number(exact.toFixed(3));
    if (!Number.isFinite(result) || !result) return;
    const equation = `${newLitres} × ${ml} ÷ ${labelLitres} ${Math.abs(exact - result) > 1e-10 ? "≈" : "="} ${result}`;
    const english = /label|bottle/iu.test(q) && !/كلور/u.test(q);
    const enough = /(?:بعد ما منتهي|مو منتهي|صالحة|صالحه|unexpired|not expired)/u.test(q) && /(?:الكلور والكلورامين|chlorine and chloramine)/u.test(q);
    const answer = english ? `For the ${newLitres} L of replacement water, the label you quoted gives ${equation} mL.`
        + (enough ? " The conditioner you already have covers both chlorine and chloramine." : "")
        : `للتبديلة مال ${newLitres} لتر مي جديد، حسب النسبة اللي نقلتها من العبوة تحتاج ${result} مل. الحسبة ${equation} مل.`
        + (enough ? " العبوة اللي عندك تكفي لهالغرض دامها صالحة وتزيل الكلور والكلورامين." : "");
    return { ml: result, equation, newLitres, answer };
}
