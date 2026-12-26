import { DEFAULT_LOCALE, LOCALES, parseLocale, splitLocaleFromPath, type Locale } from "@shared/i18n/locales";

/**
 * Locale for code that runs outside React (formatters, fetch helpers,
 * analytics). The URL prefix is authoritative; `<html lang>` is the cached
 * copy the LocaleProvider keeps in sync. Components should prefer useLocale().
 */
export function currentDocumentLocale(): Locale {
  if (typeof window !== "undefined") {
    const fromUrl = splitLocaleFromPath(window.location.pathname);
    if (fromUrl.explicit) return fromUrl.locale;
  }
  if (typeof document !== "undefined") {
    const fromLang = parseLocale(document.documentElement.getAttribute("lang"));
    if (fromLang) return fromLang;
  }
  return DEFAULT_LOCALE;
}

/**
 * Reading direction for the page's language. Switching language reloads the
 * page, so a value read while rendering never goes stale. Use it where a `dir`
 * is needed on the element itself (portals, Radix selects, dialogs).
 */
export function documentDir(): "rtl" | "ltr" {
  return LOCALES[currentDocumentLocale()].dir;
}
