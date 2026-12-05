import type { Locale } from "./i18n/locales.js";

export type ShrimpLimitCode = "chat_rate_limited" | "provider_rate_limited";

// Retry-After is either seconds or a HTTP date. Do not turn a malformed or
// implausibly long delay into an earlier promise to the customer.
export function shrimpRetryAfter(value: unknown, now = Date.now()): number | undefined {
    if (typeof value !== "string" && typeof value !== "number") return;
    const input = String(value).trim();
    const seconds = /^\d+$/.test(input) ? Number(input)
        : /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun), .+ GMT$/i.test(input)
            ? Math.max(0, Math.ceil((Date.parse(input) - now) / 1000)) : NaN;
    if (Number.isSafeInteger(seconds) && seconds >= 0 && seconds <= Math.floor(2_147_483_647 / 1000)) return seconds;
}

export function shrimpLimitMessage(code: ShrimpLimitCode, locale: Locale, seconds?: number): string {
    const local = code === "chat_rate_limited";
    const count = seconds === undefined ? undefined : new Intl.NumberFormat(locale).format(seconds);
    if (locale === "en") {
        return (local ? "You’ve sent too many chat requests." : "The AI service is temporarily rate-limited.")
            + (count === undefined ? " No retry time is available yet." : ` You can try again after ${count} seconds.`);
    }
    if (locale === "ckb") {
        return (local ? "لە ماوەیەکی کەمدا زۆر پەیامت ناردووە." : "خزمەتگوزاریی زیرەکیی دەستکرد گەیشتووەتە سنووری داواکارییەکان.")
            + (count === undefined ? " کاتی هەوڵدانەوە هێشتا دیار نییە." : ` دوای ${count} چرکە دەتوانیت هەوڵ بدەیتەوە.`);
    }
    return (local ? "أرسلت أسئلة هواية بوقت قصير." : "خدمة الذكاء الاصطناعي وصلت لحد الاستخدام المؤقت.")
        + (count === undefined ? " بعد ما تحدد وقت للمحاولة الجاية." : ` تگدر تعيد المحاولة بعد ${count} ثانية.`);
}
