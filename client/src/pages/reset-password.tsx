import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle, CheckCircle, Eye, EyeOff, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PasswordStrength } from "@/components/auth/password-strength";
import { addCsrfHeader } from "@/lib/csrf";
import { localizePath, splitLocaleFromPath, localeDir } from "@shared/i18n/locales";
import { PASSWORD_MAX_LENGTH, validatePasswordPolicy } from "@shared/password-policy";

export function PasswordReset({ initialToken }: { initialToken: string | null }) {
  const { t } = useTranslation("account");
  const locale = splitLocaleFromPath(window.location.pathname).locale;
  const token = useRef(initialToken);
  const submitting = useRef(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [invalidToken, setInvalidToken] = useState(!initialToken);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");
  const passwordInput = useRef<HTMLInputElement>(null);
  const confirmationInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = `${t("reset-password.title")} | AQUAVO`;
    document.documentElement.lang = locale;
    document.documentElement.dir = localeDir(locale);
    document.body.dir = localeDir(locale);
    document.getElementById("root")?.setAttribute("dir", localeDir(locale));
  }, [locale, t]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!token.current || submitting.current) return;
    setError("");
    if (!validatePasswordPolicy(password).valid) {
      setError(t("register.s2"));
      passwordInput.current?.focus();
      return;
    }
    if (password !== confirmation) {
      setError(t("register.s1"));
      confirmationInput.current?.focus();
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        credentials: "include",
        headers: addCsrfHeader({ "Content-Type": "application/json" }),
        body: JSON.stringify({ token: token.current, newPassword: password }),
        referrerPolicy: "no-referrer",
      });
      if (response.status === 400) {
        token.current = null;
        setInvalidToken(true);
        setPassword("");
        setConfirmation("");
        return;
      }
      if (!response.ok) {
        setError(t(response.status === 429 ? "reset-password.rateLimit" : "reset-password.failure"));
        return;
      }
      // Require the JSON API response; an HTML fallback must not look successful.
      const data: unknown = await response.json();
      if (!data || typeof data !== "object" || !("message" in data) || typeof data.message !== "string") {
        setError(t("reset-password.failure"));
        return;
      }
      token.current = null;
      setPassword("");
      setConfirmation("");
      setComplete(true);
    } catch {
      // Never render raw server/network errors that could contain credentials.
      setError(t("reset-password.failure"));
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <main id="main-content" className="flex min-h-dvh items-center justify-center bg-background px-4 py-8 text-foreground" dir={localeDir(locale)}>
      <div className="w-full max-w-md">
        <div className="mb-6 text-center text-2xl font-bold tracking-widest text-primary">AQUAVO</div>
        <Card>
          <CardHeader className="space-y-3 text-center">
            <h1 className="text-2xl font-bold">{t(complete ? "reset-password.successTitle" : "reset-password.title")}</h1>
            <p className="text-sm leading-7 text-muted-foreground">{t(complete ? "reset-password.successBody" : "reset-password.description")}</p>
          </CardHeader>
          <CardContent className="space-y-6">
            {complete ? (
              <div className="space-y-5 text-center" role="status">
                <CheckCircle className="mx-auto h-12 w-12 text-primary" aria-hidden="true" />
                <a className="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-primary px-4 font-semibold text-primary-foreground" href={localizePath("/login", locale)}>{t("forgot-password.s11")}</a>
              </div>
            ) : invalidToken ? (
              <div className="space-y-5">
                <Alert variant="destructive"><AlertCircle className="h-4 w-4" aria-hidden="true" /><AlertDescription>{t("reset-password.invalidLink")}</AlertDescription></Alert>
                <a className="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-primary px-4 font-semibold text-primary-foreground" href={localizePath("/forgot-password", locale)}>{t("reset-password.requestNewLink")}</a>
              </div>
            ) : (
              <form className="space-y-5" onSubmit={submit} noValidate>
                {error && <Alert variant="destructive"><AlertCircle className="h-4 w-4" aria-hidden="true" /><AlertDescription>{error}</AlertDescription></Alert>}
                <div className="space-y-2">
                  <Label htmlFor="new-password">{t("reset-password.newPassword")}</Label>
                  <div className="relative">
                    <Input ref={passwordInput} id="new-password" name="new-password" type={showPassword ? "text" : "password"} value={password} onChange={event => setPassword(event.target.value)} autoComplete="new-password" maxLength={PASSWORD_MAX_LENGTH} disabled={isSubmitting} required dir="auto" style={localeDir(locale) === "rtl" ? { paddingLeft: "3rem" } : { paddingRight: "3rem" }} />
                    <button type="button" className="absolute inset-y-0 end-0 flex w-11 items-center justify-center rounded-md text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" aria-label={t(showPassword ? "reset-password.hidePassword" : "reset-password.showPassword")} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)}>
                      {showPassword ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
                    </button>
                  </div>
                  <PasswordStrength password={password} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm-password">{t("reset-password.confirmPassword")}</Label>
                  <Input ref={confirmationInput} id="confirm-password" name="confirm-password" type={showPassword ? "text" : "password"} value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="new-password" maxLength={PASSWORD_MAX_LENGTH} disabled={isSubmitting} required dir="auto" />
                </div>
                <Button type="submit" className="min-h-12 w-full gap-2" disabled={isSubmitting}><Lock className="h-4 w-4" aria-hidden="true" />{t(isSubmitting ? "reset-password.submitting" : "reset-password.submit")}</Button>
              </form>
            )}
            {!complete && <a className="block text-center text-sm font-semibold text-primary underline underline-offset-4" href={localizePath("/login", locale)}>{t("forgot-password.s11")}</a>}
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
