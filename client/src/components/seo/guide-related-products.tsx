import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { guideProductsHeading, productCategoryForGuide, productsAppropriateForGuide } from "@shared/guide-links";
import { ProductCard } from "@/components/products/product-card";
import type { Product } from "@/types";
import { MetaTags } from "@/components/seo/meta-tags";
import { useLocale } from "@/i18n/locale-context";
import { guideSearchMeta } from "@shared/guide-search-meta";
import { canonicalUrlFor } from "@shared/seo-contract";

/**
 * The products a guide is about, under the guide.
 *
 * Guides earn most of the site's search impressions and used to link onward
 * only to a category listing. This shows up to three in-stock products of the
 * guide's category (shared/guide-links.ts decides which category), the same
 * three the server-rendered guide shows a crawler. Nothing when the guide has
 * no category or the category has no stock.
 */
export function GuideRelatedProducts() {
  const [location] = useLocation();
  const { locale } = useLocale();
  const guidePath = location.split("?")[0];
  const meta = guideSearchMeta(guidePath, locale);
  const category = productCategoryForGuide(guidePath);
  const { data: products = [] } = useQuery<Product[]>({
    queryKey: ["/api/products", { category }],
    queryFn: async () => {
      const res = await fetch(`/api/products?category=${encodeURIComponent(category ?? "")}&limit=50`);
      if (!res.ok) throw new Error("Failed to fetch products");
      const data = await res.json();
      return data.products || [];
    },
    enabled: !!category,
  });
  const visible = productsAppropriateForGuide(guidePath, products)
    .filter((p) => Number(p.stock ?? 0) > 0 && Number(p.price ?? 0) > 0)
    .slice(0, 3);
  // Every guide route renders this component, so the guide's title, description
  // and canonical address live here once instead of in some of the guide pages.
  const tags = meta ? (
    <MetaTags title={meta.title} description={meta.description} type="article" canonicalUrl={canonicalUrlFor(guidePath)} />
  ) : null;
  if (!category || visible.length === 0) return tags;

  return (
    <>
    {tags}
    <section className="container mx-auto px-4 pb-12" aria-labelledby="guide-products-title">
      <h2 id="guide-products-title" className="mb-4 text-start text-xl font-semibold text-foreground">{guideProductsHeading(locale)}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        {visible.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>
    </section>
    </>
  );
}
