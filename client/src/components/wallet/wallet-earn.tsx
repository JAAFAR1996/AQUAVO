import { ArrowLeft, Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useLocale } from "@/i18n/locale-context";
import { formatIQD } from "@/lib/utils";
import { useEarnOptions } from "@/hooks/use-loyalty";
import { isolateNumericRanges as bidi } from "@shared/i18n/bidi";

/** Received products the customer can review for money right now, each one tap away from its review form. */
export function WalletEarn() {
    const { t } = useTranslation("account");
    const { href } = useLocale();
    const { data } = useEarnOptions();
    if (!data || data.rewards.review <= 0 || data.reviewsLeft <= 0 || data.products.length === 0) return null;

    const each = data.rewards.review + data.rewards.reviewPhoto;
    const total = each * Math.min(data.reviewsLeft, data.products.length);
    return (
        <section className="rounded-2xl border border-primary/30 bg-primary/[0.055] p-4" aria-labelledby="wallet-earn-heading" data-testid="wallet-earn">
            <h3 id="wallet-earn-heading" className="text-base font-bold">{t("wallet-earn.title", { amount: formatIQD(total) })}</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{t("wallet-earn.text", { review: formatIQD(data.rewards.review), photo: formatIQD(each) })}</p>
            <ul className="mt-3 list-none divide-y divide-border/60 !p-0">
                {data.products.map((product) => (
                    <li key={product.id}>
                        <a href={href(`/products/${product.slug}#product-info-reviews`)} data-track="wallet_earn_review" className="flex min-h-14 items-center gap-3 py-2">
                            {product.image
                                ? <img src={product.image} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-lg bg-background object-contain" />
                                : <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-background text-primary"><Star className="h-4 w-4" aria-hidden="true" /></span>}
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">{bidi(product.name)}</span>
                            <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-primary">{t("wallet-earn.cta")}<ArrowLeft className="h-4 w-4 ltr:rotate-180" aria-hidden="true" /></span>
                        </a>
                    </li>
                ))}
            </ul>
        </section>
    );
}
