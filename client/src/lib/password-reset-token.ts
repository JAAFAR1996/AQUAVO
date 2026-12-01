import { splitLocaleFromPath } from "@shared/i18n/locales";

export function isPasswordResetPath(pathname: string): boolean {
  return splitLocaleFromPath(pathname).path.replace(/\/+$/, "") === "/reset-password";
}

/** Keep the bearer token in memory only and remove it before loading page modules. */
export function takePasswordResetToken(): string | null {
  const url = new URL(window.location.href);
  const tokens = [
    ...url.searchParams.getAll("token"),
    ...new URLSearchParams(url.hash.slice(1)).getAll("token"),
  ];
  // Do not copy the original URL or its token into history.state, DOM or storage.
  window.history.replaceState(null, "", url.pathname);
  return tokens.length === 1 && /^[a-f0-9]{64}$/i.test(tokens[0]) ? tokens[0] : null;
}
