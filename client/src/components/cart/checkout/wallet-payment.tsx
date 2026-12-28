import { Loader2, Wallet } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatIQD } from "@/lib/utils";
import { useLocale } from "@/i18n/locale-context";
import { WalletHelp } from "@/components/wallet/wallet-help";

interface WalletPaymentProps {
    isLoggedIn: boolean;
    isLoading: boolean;
    balance: number;
    /** What the wallet may pay in this order; zero while the products are below the minimum. */
    spendable: number;
    minOrder: number;
    /** Products still needed to reach the minimum. */
    missing: number;
    /** What the wallet pays in this order (already capped to the products). */
    walletAmount: number;
    /** What the customer still pays, after rounding. */
    remaining: number;
    checked: boolean;
    onChange: (checked: boolean) => void;
    disabled?: boolean;
}

/** "Pay from your wallet": the balance comes off the price and the customer pays the rest. */
export function WalletPayment({ isLoggedIn, isLoading, balance, spendable, minOrder, missing, walletAmount, remaining, checked, onChange, disabled = false }: WalletPaymentProps) {
    const { t } = useTranslation("checkout");
    const { href } = useLocale();

    if (!isLoggedIn) {
        return (
            <div className="flex items-center gap-2 rounded-xl border border-border/70 bg-muted/35 px-3 py-1 text-xs leading-6 text-muted-foreground" data-testid="wallet-guest">
                <Wallet className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                <p className="min-w-0 flex-1">
                    {t("wallet.guest")}{" "}
                    <a href={href("/login")} className="font-medium text-primary underline underline-offset-2" data-track="wallet_login">{t("wallet.login")}</a>
                </p>
                <WalletHelp />
            </div>
        );
    }

    const empty = !isLoading && balance <= 0;
    const usable = !isLoading && spendable > 0;
    return (
        <div className={`rounded-2xl border ${checked ? "border-primary/70 bg-primary/[0.055]" : "border-border/80 bg-background"}`} data-testid="wallet-payment">
            <div className="flex items-center ps-1">
            <WalletHelp />
            {/* The whole row is the switch: a bare one is stretched into a circle by the phone tap-size rule. */}
            <button
                type="button"
                id="wallet-toggle"
                role="switch"
                aria-checked={checked}
                aria-labelledby="wallet-toggle-label"
                aria-describedby="wallet-toggle-desc"
                data-track="wallet_toggle"
                disabled={disabled || !usable}
                onClick={() => onChange(!checked)}
                className="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-2xl py-4 pe-4 ps-1 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/45 focus-visible:ring-offset-2"
            >
                <span className="flex min-w-0 items-center gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-primary/15 bg-primary/10 text-primary">
                        <Wallet className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                        <span id="wallet-toggle-label" className="block text-[15px] font-bold leading-6">{t("wallet.title")}</span>
                        <span id="wallet-toggle-desc" className="block text-xs leading-5 text-muted-foreground">
                            {isLoading
                                ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-label={t("loyalty.calculating")} />
                                : empty ? t("wallet.empty")
                                    : missing > 0 ? t("wallet.belowMin", { amount: formatIQD(balance), min: formatIQD(minOrder), missing: formatIQD(missing) })
                                        : balance > spendable ? t("wallet.capped", { amount: formatIQD(balance), max: formatIQD(spendable) })
                                            : t("wallet.balance", { amount: formatIQD(balance) })}
                        </span>
                    </span>
                </span>
                {usable && (
                    <span className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${checked ? "justify-end bg-primary" : "justify-start bg-muted-foreground/35"}`} aria-hidden="true">
                        <span className="h-5 w-5 rounded-full bg-white shadow-sm" />
                    </span>
                )}
            </button>
            </div>
            <div role="status" aria-live="polite" aria-atomic="true">
                {checked && walletAmount > 0 && (
                    <div className="mx-4 space-y-1 border-t border-border/60 pb-4 pt-3 text-sm">
                        <div className="flex justify-between"><span className="text-muted-foreground">{t("wallet.fromWallet")}</span><span className="font-medium text-primary">-{formatIQD(walletAmount)}</span></div>
                        <div className="flex justify-between"><span className="text-muted-foreground">{t("wallet.youPay")}</span><strong>{formatIQD(remaining)}</strong></div>
                    </div>
                )}
            </div>
        </div>
    );
}
