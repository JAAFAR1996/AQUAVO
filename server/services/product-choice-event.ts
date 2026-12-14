import { z } from "zod";
import { choiceActions, choiceSources } from "../../shared/product-choice-event.js";
import { isProductComingSoon } from "../../shared/product-availability.js";
import { isVariantActive, isVariantComingSoon, isVariantPurchasable, positiveVariantPrice, type VariantCommerceSource } from "../../shared/variant-commerce.js";

export const choiceRequest = z.object({
  productId: z.string().min(1).max(200),
  body: z.object({
    clientSessionId: z.string().regex(/^cs_[A-Za-z0-9_]{1,64}$/).refine((s) => s !== "cs_unavailable"),
    variantId: z.string().min(1).max(160),
    action: z.enum(choiceActions),
    source: z.enum(choiceSources),
  }).strict(),
});

type ChoiceProduct = {
  id: string;
  stock?: unknown;
  specifications?: unknown;
  hasVariants?: boolean | null;
  variants?: readonly (VariantCommerceSource & { id: string })[] | null;
};

export function choiceRow(input: z.infer<typeof choiceRequest>, product: ChoiceProduct | undefined) {
  if (!product?.hasVariants || product.id !== input.productId || !Array.isArray(product.variants)) return null;
  const options = product.variants.filter((v) => isVariantActive(v) && v.id === input.body.variantId);
  if (options.length !== 1) return null;
  const variant = options[0];
  // Snapshot on receipt. A signed-in cart may have reserved the last piece
  // already. Never infer the shopper's earlier availability from the cart event.
  const availability = isProductComingSoon(product) || isVariantComingSoon(variant)
    ? "coming_soon"
    : variant.priceStatus === "pending" || positiveVariantPrice(variant.price) === null
      ? "price_pending"
      : isVariantPurchasable(variant) ? "available"
        : variant.stock === 0 || variant.stock === "0" ? "out_of_stock" : "unknown";
  return {
    productId: product.id,
    sessionId: input.body.clientSessionId,
    interactionType: input.body.action,
    metadata: {
      from: "product_page", source: input.body.source,
      variantId: variant.id, availability, version: 1,
    },
  };
}
