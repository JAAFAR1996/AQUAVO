// Closed vocabulary. Never attach a URL, raw UTM string, ad id or message.
export const choiceSources = [
  "facebook", "instagram", "google", "tiktok", "whatsapp", "youtube", "unknown",
] as const;
export type ChoiceSource = (typeof choiceSources)[number];
export const choiceActions = [
  "variant_select", "variant_resolved", "variant_cart_confirmed", "variant_whatsapp_click",
] as const;
export type ChoiceAction = (typeof choiceActions)[number];

export interface ProductChoiceBody {
  action: ChoiceAction;
  clientSessionId: string;
  variantId: string;
  source: ChoiceSource;
}

const channelKey = "aq_choice_tab_channel_v1";

export function captureChoiceSource(raw: string | undefined): void {
  // Update only on a campaign-bearing touch, including an unknown channel.
  // A later campaign must never inherit a previous campaign's source.
  try {
    const value = raw?.trim().toLowerCase();
    const source = value === "fb" ? "facebook" : value === "ig" ? "instagram"
      : value === "wa" ? "whatsapp" : choiceSources.find((s) => s === value) ?? "unknown";
    sessionStorage.setItem(channelKey, source);
  } catch { /* Storage disabled. No fallback to durable attribution. */ }
}

export function choiceSource(): ChoiceSource {
  try {
    const value = sessionStorage.getItem(channelKey);
    return choiceSources.find((s) => s === value) ?? "unknown";
  } catch { return "unknown"; }
}
