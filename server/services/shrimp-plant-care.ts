import type { Locale } from "../../shared/i18n/locales.js";
import { shrimpCareSources } from "../../shared/shrimp-care-sources.js";
import type { ChatMessage } from "./gemini-ai.js";
import type { reviewedCareFor } from "./shrimp-care.js";
import { shrimpQuestionLanguage } from "./shrimp-replies.js";

const anubias = /انوبيا|ئەنوبیا|ئانوبیا|\banubias\b/u;
const plantPart = /ريزوم|رايزوم|جذ[ور]|جذر|ساق|اوراق|ورق|خيوط|جذع|ڕەگ|ڕیزۆم|قەد|گەڵا|\b(?:rhizomes?|stems?|roots?|leaves)\b/u;
const growth = /نمو|طحلب|طحالب|ضو|اضاء|ظل|گونجاو|ڕووناکی|گەشە|\b(?:lights?|lighting|grow(?:th|ing)?|algae|shade)\b/u;
const planting = /رمل|حصى|دفن|ادفن|مغطي|اربط|خشب|مدفون|بچێن|بەرد|بەستن|\b(?:bury|buried|planting|gravel|wood|tie|attach|substrate)\b/u;
const otherSubject = /نبت[ةه] (?:ثاني|اخرى)|نبات (?:ثاني|اخر)|فالسنيريا|فاليسنيريا|امازون سورد|نبات سيف|كريبتوكورين|\b(?:other plant|different plant|sword plant|amazon sword|vallisneria|cryptocoryne)\b|ڕووەکێکی تر/u;
const commerce = /اشتري|عدكم|عندكم|متوفر|بشكد|سعر|\b(?:buy|stock|sell|price)\b|بەردەست|نرخ/u;

function normalized(text: string) {
    return text.toLowerCase().normalize("NFKC").replace(/[أإآ]/gu, "ا").replace(/[\u064b-\u065fـ]/gu, "");
}

const facts = {
    ar: "أنوبياس نانا نموها بطيء وتناسبها إضاءة قليلة. ورقها القديم يعيش مدة طويلة وممكن يتجمع عليه الطحلب. هالملاحظات وحدها ما تثبت نقص سماد أو ضو، ولا تبرر زيادة الإضاءة أو تحديد واط لكل لتر. الريزوم هو الساق السميكة الأفقية اللي يطلع منها الورق والجذور. تبقى هاي الساق فوق الرمل أو تتثبت بخشبة أو حجر، لأن دفنها قد يسبب تعفّنها. الجذور الرفيعة ممكن تبقى داخل الحصى. إذا الساق انكشفت وتثبتت بالفعل، ما يحتاج يطلع الجذور.",
    en: "Anubias nana grows slowly in low light. Its long-lived older leaves can collect algae. Slow growth and algae alone do not establish a lighting or fertilizer deficiency and do not justify increasing light or specifying watts per litre. The rhizome is the thick horizontal stem that bears the leaves and fine roots. Keep that stem exposed above the substrate or mount it on wood or rock. Burial can make the rhizome rot. The thin roots can stay in the gravel when the rhizome is exposed.",
    ckb: "ئەنوبیاس نانا بە هێواشی گەشە دەکات و ڕووناکیی کەم بەسە. گەڵا کۆنەکان زۆر دەمێننەوە و ئەڵگا لەسەریان کۆ دەبێتەوە. ئەمانە بە تەنیا بەڵگەی کەمی پەین یان ڕووناکی نین. ڕیزۆمەکە قەدە ئەستوورە ئاسۆییەکەیە کە گەڵا و ڕەگە باریکەکانی لێ دەردەچن. قەدەکە لە سەر لمەکە بە ئاشکرا بهێڵەوە یان بە دار یان بەردەوە بیبەستە، چونکە ناشتنی دەکرێت ببێتە هۆی ڕزینی. ڕەگە باریکەکان دەتوانن لە ناو چەودا بمێننەوە.",
};

// Use a named plant or a short chain of user clarifications about its parts.
// The model still writes the answer. Prior assistant guesses cannot identify the plant.
export function reviewedPlantCare(message: string, history: ChatMessage[], locale: Locale): ReturnType<typeof reviewedCareFor> {
    const current = normalized(message);
    if (otherSubject.test(current) || commerce.test(current)) return;
    if (!plantPart.test(current) && !growth.test(current) && !planting.test(current)) return;
    if (!anubias.test(current)) {
        if (!plantPart.test(current)) return;
        const users = history.filter(turn => turn.role === "user").slice(-2).reverse();
        let matchedPlant = false;
        for (const turn of users) {
            const prior = normalized(turn.content);
            if (otherSubject.test(prior) || commerce.test(prior)) break;
            if (anubias.test(prior)) { matchedPlant = true; break; }
            if (!plantPart.test(prior)) break;
        }
        if (!matchedPlant) return;
    }
    const language = shrimpQuestionLanguage(message, locale);
    return {
        guidance: facts[language],
        sources: [shrimpCareSources.anubiasNana, shrimpCareSources.rhizomePlanting],
        urgent: false, canFallback: false,
    };
}
