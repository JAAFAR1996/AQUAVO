import { describe, expect, it } from "vitest";
import { choiceRequest, choiceRow } from "../services/product-choice-event.js";

const body = { clientSessionId: "cs_shop", source: "instagram", variantId: "M", action: "variant_select" };
const parse = (fields = {}) => choiceRequest.safeParse({ productId: "prod", body: { ...body, ...fields } });
const input = choiceRequest.parse({ productId: "prod", body });
const variant = { id: "M", price: 100, stock: 1 };
const product = { id: "prod", hasVariants: true, variants: [variant] };

describe("public product choice contract", () => {
  it.each([
    { clientSessionId: "cs_unavailable" }, { clientSessionId: "invalid" },
    { clientSessionId: "cs_" + "x".repeat(65) }, { variantId: "" }, { variantId: "x".repeat(161) },
    { action: "view" }, { action: "purchase" }, { action: "cart_add" },
    { message: "drop" }, { source: "https://example.invalid" }, { availability: "available" },
    { aq_experiment_id: "X-001" }, { phone: "drop" }, { userId: "drop" },
  ])("rejects forged or unsupported fields %j", (fields) => {
    expect(parse(fields).success).toBe(false);
  });

  it("requires a single live option of the stated product", () => {
    expect(choiceRow(input, undefined)).toBeNull();
    expect(choiceRow(input, { ...product, id: "other" })).toBeNull();
    expect(choiceRow(input, { ...product, hasVariants: false })).toBeNull();
    expect(choiceRow(input, { ...product, variants: [{ ...variant, id: "S" }] })).toBeNull();
    expect(choiceRow(input, { ...product, variants: [{ ...variant, isArchived: true }] })).toBeNull();
    expect(choiceRow(input, { ...product, variants: [variant, variant] })).toBeNull();
  });

  it.each([
    [variant, "available"],
    [{ ...variant, stock: 0 }, "out_of_stock"],
    [{ ...variant, stock: -1 }, "unknown"],
    [{ ...variant, price: null }, "price_pending"],
    [{ ...variant, priceStatus: "pending" }, "price_pending"],
    [{ ...variant, availabilityStatus: "coming_soon" }, "coming_soon"],
  ] as const)("derives the snapshot from the catalogue %j", (option, availability) => {
    expect(choiceRow(input, { ...product, variants: [option] })).toEqual({
      productId: "prod", sessionId: "cs_shop", interactionType: "variant_select",
      metadata: { from: "product_page", source: "instagram", variantId: "M", availability, version: 1 },
    });
  });
  it("keeps product-wide incoming status", () => {
    const row = choiceRow(input, { ...product, stock: 0, variants: [{ ...variant, stock: 0 }],
      specifications: { __availabilityStatus: "coming_soon" } });
    expect(row?.metadata.availability).toBe("coming_soon");
  });
});
