import { choiceSource, type ChoiceAction } from "@shared/product-choice-event";
import { getClientSessionId } from "./client-session";
import { isTrackingAllowed } from "./tracking-environment";
import { recordProductChoice } from "./api";

// Only explicit product page actions call here. React effects, reconciliation,
// prefetch and other surfaces cannot manufacture a choice or an extra view.
export function trackProductChoice(
  recorded: Set<string>,
  productId: string,
  variantId: string | undefined,
  action: ChoiceAction,
): void {
  try {
    if (!productId || !variantId || !isTrackingAllowed() || document.visibilityState !== "visible") return;
    const clientSessionId = getClientSessionId();
    if (!/^cs_[A-Za-z0-9_]{1,64}$/.test(clientSessionId) || clientSessionId === "cs_unavailable") return;
    const source = choiceSource();
    const key = JSON.stringify([productId, variantId, action, source]);
    if (recorded.has(key)) return;
    recorded.add(key);
    void recordProductChoice(productId, { action, clientSessionId, variantId, source })
      .then((accepted) => { if (!accepted) recorded.delete(key); })
      .catch(() => { recorded.delete(key); });
  } catch { /* Measurement must never prevent selection, add or navigation. */ }
}
