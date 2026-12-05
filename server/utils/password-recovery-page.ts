import { LOCALES, splitLocaleFromPath, type Locale } from "../../shared/i18n/locales.js";

export const PASSWORD_RECOVERY_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "Pragma": "no-cache",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
} as const;

const COPY: Record<Locale, { title: string; description: string; noScript: string }> = {
  ar: {
    title: "إعادة تعيين كلمة المرور | AQUAVO",
    description: "حدد كلمة مرور جديدة لحسابك في AQUAVO.",
    noScript: "فعّل JavaScript حتى تكمل إعادة تعيين كلمة المرور.",
  },
  en: {
    title: "Reset your password | AQUAVO",
    description: "Choose a new password for your AQUAVO account.",
    noScript: "Enable JavaScript to reset your password.",
  },
  ckb: {
    title: "دانانەوەی وشەی نهێنی | AQUAVO",
    description: "وشەی نهێنی نوێ بۆ هەژمارەکەت لە AQUAVO دابنێ.",
    noScript: "JavaScript چالاک بکە بۆ دانانەوەی وشەی نهێنی.",
  },
};

export function passwordRecoveryLocale(requestPath: string): Locale | null {
  const pathOnly = requestPath.split(/[?#]/, 1)[0] || "/";
  const { locale, path } = splitLocaleFromPath(pathOnly);
  return path.replace(/\/+$/, "") === "/reset-password" ? locale : null;
}

/** New reset secrets travel in a URL fragment, which browsers omit from HTTP requests. */
export function passwordRecoveryUrl(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/reset-password#token=${encodeURIComponent(token)}`;
}

function localAsset(tag: string, attribute: "src" | "href"): boolean {
  const url = new RegExp(`\\b${attribute}=["']([^"']+)["']`, "i").exec(tag)?.[1];
  return Boolean(url?.startsWith("/") && !url.startsWith("//") && !url.includes("\\"));
}

/**
 * Keep only the build's local CSS and module entry. The ordinary storefront
 * document contains analytics, intro scripts and optional third-party fonts;
 * none of those may run while a legacy query-token navigation is in memory.
 * This renderer deliberately never receives the request URL or reset token.
 */
export function renderPasswordRecoveryHtml(template: string, locale: Locale): string {
  const entryScripts = (template.match(/<script\b(?=[^>]*\btype=["']module["'])[^>]*>[\s\S]*?<\/script>/gi) ?? [])
    .filter((tag) => localAsset(tag, "src"));
  if (entryScripts.length === 0) throw new Error("Password recovery entry bundle is unavailable");
  const stylesheets = (template.match(/<link\b(?=[^>]*\brel=["']stylesheet["'])[^>]*>/gi) ?? [])
    .filter((tag) => localAsset(tag, "href"));
  const copy = COPY[locale];
  const direction = LOCALES[locale].dir;
  return `<!DOCTYPE html>
<html lang="${locale}" dir="${direction}" data-locale="${locale}" class="light aq-js">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="referrer" content="no-referrer">
  <meta name="robots" content="noindex, nofollow, noarchive">
  <title>${copy.title}</title>
  <meta name="description" content="${copy.description}">
  <link rel="icon" href="/brand/aquavo-v2-favicon.png">
  ${stylesheets.join("\n  ")}
</head>
<body dir="${direction}">
  <div id="root" dir="${direction}"></div>
  <noscript>${copy.noScript}</noscript>
  ${entryScripts.join("\n  ")}
</body>
</html>`;
}

export function renderPasswordRecoveryMarkdown(locale: Locale): string {
  return `# ${COPY[locale].title}\n\n${COPY[locale].description}\n`;
}
