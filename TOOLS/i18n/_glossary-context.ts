export interface GlossaryContext {
  specificationValue?: unknown;
}

/** Resolve an ambiguous Arabic term only when its source context is explicit. */
export function sourceForGlossaryConcept(source: string, concept: string, context?: GlossaryContext): string {
  // A charging-port specification uses the same Arabic label as shipping.
  // Only an exact USB value disambiguates this label; shipping prose and UI
  // strings still have to satisfy the delivery glossary.
  if (concept === "delivery" && source.trim() === "الشحن"
    && typeof context?.specificationValue === "string"
    && /^USB(?:-C)?$/i.test(context.specificationValue.trim())) return "";
  // In a sand description the size of its grains is not the size of feed pellets.
  // Keep a separate reference to food or feed in the same description.
  if (concept === "pellet-food" && /^رمل\s/u.test(source.trim())) {
    return source.replace(/حجم الحبيبات|(?<![\p{L}\p{M}])وب?حبيبات(?=\s+(?:ناعمة\s+)?[0-9٠-٩])/gu, "حبات الرمل");
  }
  // "نقاط الربط" are the places where a thread ties a plant, not loyalty points.
  if (concept === "point") return source.replace(/(?<![\p{L}\p{M}])نقاط الربط(?![\p{L}\p{M}])/gu, "");
  if (concept !== "payment") return source;
  // Remove only this physical occurrence. A later payment reference in the
  // same sentence must still be checked against the financial glossary.
  return source.replace(/(?<![\p{L}\p{M}])دفع(?=\s+(?:السلك|العوالق|فرشاة|الفلتر)(?:[^\p{L}\p{M}]|$))/gu, "");
}
