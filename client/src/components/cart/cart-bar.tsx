import { useEffect, useRef, useState } from "react";
import { Check, ShoppingCart } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { phTrackCartBarShown } from "@/lib/posthog";

const CONFIRMATION_MS = 6000;

/** Text fields bring up the phone keyboard; a fixed bar would sit on top of what is being typed. */
function isTyping(): boolean {
  const el = document.activeElement;
  return el instanceof HTMLTextAreaElement
    || (el instanceof HTMLInputElement && !/^(checkbox|radio|button|submit|range)$/.test(el.type));
}

export function useIsTyping(): boolean {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const update = () => setTyping(isTyping());
    // focusout fires before the next field takes focus.
    const later = () => window.setTimeout(update, 50);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", later);
    return () => {
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", later);
    };
  }, []);
  return typing;
}

/**
 * Phones only. Stays while the cart has something in it, with the full price including delivery and one
 * clear way forward. It replaces the "added" message, which disappeared after about five seconds and left
 * only a small icon: in store data most visits that added a product never reached checkout.
 *
 * It never opens by itself, never counts down and never covers a dialog.
 */
export function CartBar({ ready, totalItems, payable, freeDelivery = false, formatPrice, onOpenCart, onCheckout }: {
  /** False until the saved cart is loaded, so returning visitors are not told they just added something. */
  ready: boolean;
  totalItems: number;
  payable: number;
  freeDelivery?: boolean;
  formatPrice: (value: number) => string;
  onOpenCart: () => void;
  onCheckout: () => void;
}) {
  const { t } = useTranslation("nav");
  const typing = useIsTyping();
  const previousItems = useRef<number | null>(null);
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const grew = previousItems.current !== null && totalItems > previousItems.current;
    previousItems.current = totalItems;
    if (!grew) return;
    setJustAdded(true);
    const timer = window.setTimeout(() => setJustAdded(false), CONFIRMATION_MS);
    return () => window.clearTimeout(timer);
  }, [ready, totalItems]);

  const visible = ready && totalItems > 0 && !typing;
  useEffect(() => {
    if (visible) phTrackCartBarShown({ numItems: totalItems, payable });
    // Once per appearance, not on every quantity change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!visible) return null;

  return (
    <section
      className="aq-cart-bar fixed inset-x-0 z-40 flex items-center gap-2 border-t border-border bg-background/95 px-3 py-2 backdrop-blur-md md:hidden print:hidden"
      aria-label={t("cart.barLabel")}
      data-testid="cart-bar"
    >
      <button
        type="button"
        data-track="cart_bar_open"
        onClick={onOpenCart}
        aria-haspopup="dialog"
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${justAdded ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary"}`}>
          {justAdded ? <Check className="h-5 w-5" aria-hidden="true" /> : <ShoppingCart className="h-5 w-5" aria-hidden="true" />}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-bold text-foreground" role="status">
            {justAdded ? t("cart.barAdded") : t("cart.barItems", { count: totalItems })}
          </span>
          <span className="block truncate text-xs text-muted-foreground">{t(freeDelivery ? "cart.barTotalFree" : "cart.barTotal", { total: formatPrice(payable) })}</span>
        </span>
      </button>
      <Button type="button" data-track="cart_bar_checkout" className="h-11 shrink-0 px-5 text-base font-bold" onClick={onCheckout}>
        {t("cart.barCheckout")}
      </Button>
    </section>
  );
}
