import { describe, expect, it, vi } from "vitest";

import { SHOP_CATEGORY_LINKS } from "@/lib/product-category-links";

// Simulate a non-Arabic translation context: category query values must never be translated.
vi.mock("@/i18n", () => ({
  i18next: { t: (key: string) => `translated:${key}` },
}));

describe("shop category links", () => {
  it("use exact public API category values regardless of translation context", () => {
    expect(Object.values(SHOP_CATEGORY_LINKS).map((href) => new URL(href, "https://aquavoiq.com").searchParams.get("category")))
      .toEqual([
        "الفلترة والتنقية",
        "التحكم بالحرارة",
        "الإضاءة",
        "معالجة المياه",
        "طعام الأسماك",
        "تربة وديكور",
        "التهوية والأكسجين",
      ]);
  });
});
