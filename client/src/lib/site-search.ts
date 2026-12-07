import type { Product } from "@/types";
import { isProductPurchasable } from "@shared/variant-commerce";
import { SHOP_CATEGORY_LINKS } from "@/lib/product-category-links";

export type SiteSearchResultType = "product" | "page";

export interface SiteSearchResult {
  id: string;
  type: SiteSearchResultType;
  title: string;
  subtitle?: string;
  description?: string;
  image?: string;
  price?: number;
  rating?: number;
  purchasable?: boolean;
  url: string;
  category?: string;
  score: number;
  product?: Product;
}

export interface SiteSearchPage {
  id: string;
  title: string;
  description: string;
  url: string;
  keywords: string[];
}

export const SITE_SEARCH_PAGES: SiteSearchPage[] = [
  {
    id: "store",
    title: "كل المنتجات",
    description: "تصفح معدات ومستلزمات أحواض الزينة المتوفرة في AQUAVO.",
    url: "/products",
    keywords: ["متجر", "منتجات", "معدات", "مستلزمات", "shop", "products"],
  },
  {
    id: "journey",
    title: "رتب تجهيز حوضك",
    description: "جاوب على أسئلة الحوض الأساسية ونرتبلك القطع الأنسب حسب احتياجه.",
    url: "/journey",
    keywords: ["حوض", "اختيار", "رحلة", "مساعدة", "wizard", "journey"],
  },
  {
    id: "guides",
    title: "أدلة AQUAVO",
    description: "أدلة عملية عن الفلاتر والماء والحرارة وتجهيز الحوض.",
    url: "/guides",
    keywords: ["دليل", "ادلة", "تعليم", "مقالات", "guide", "learn"],
  },
  {
    id: "tracking",
    title: "تتبع طلبك",
    description: "راجع حالة الطلب باستخدام رقم الطلب ورقم الهاتف.",
    url: "/order-tracking",
    keywords: ["طلب", "تتبع", "شحنة", "tracking", "order"],
  },
  {
    id: "wishlist",
    title: "المفضلة",
    description: "المنتجات التي حفظتها حتى ترجع إلها لاحقاً.",
    url: "/wishlist",
    keywords: ["مفضلة", "محفوظ", "wishlist", "saved"],
  },
  {
    id: "fish-encyclopedia",
    title: "موسوعة الأسماك",
    description: "معلومات عن أنواع أسماك الزينة ومتطلبات العناية بها.",
    url: "/fish-encyclopedia",
    keywords: ["سمك", "اسماك", "موسوعة", "انواع", "fish", "species"],
  },
  {
    id: "faq",
    title: "الأسئلة الشائعة",
    description: "إجابات سريعة عن الطلب والدفع والتوصيل والخدمة.",
    url: "/faq",
    keywords: ["سؤال", "اسئلة", "مساعدة", "faq", "help"],
  },
  {
    id: "shipping",
    title: "التوصيل والدفع",
    description: "تفاصيل أجور التوصيل والدفع عند الاستلام أو إلكترونياً لكل العراق.",
    url: "/shipping",
    keywords: ["توصيل", "شحن", "دفع", "shipping", "delivery", "cod"],
  },
  {
    id: "returns",
    title: "الإرجاع والاستبدال",
    description: "راجع شروط الإرجاع والاستبدال إذا وصل المنتج معيباً.",
    url: "/return-policy",
    keywords: ["ارجاع", "استبدال", "تالف", "معيب", "return", "refund"],
  },
  {
    id: "about",
    title: "منو AQUAVO",
    description: "تعرف على البراند العراقي المتخصص بمستلزمات الأحواض.",
    url: "/about",
    keywords: ["عن", "اكوافو", "براند", "about", "aquavo"],
  },
  {
    id: "contact",
    title: "تواصل ويانا",
    description: "تواصل ويانا إذا تحتاج مساعدة قبل أو بعد الطلب.",
    url: "/contact",
    keywords: ["تواصل", "واتساب", "هاتف", "دعم", "contact", "support"],
  },
];

export const POPULAR_SEARCH_LINKS = [
  { title: "فلاتر المياه", url: SHOP_CATEGORY_LINKS.filters, category: "فلاتر", keywords: ["فلتر", "فلاتر", "تصفية", "filter"] },
  { title: "سخانات الحوض", url: SHOP_CATEGORY_LINKS.heaters, category: "سخانات", keywords: ["سخان", "حرارة", "heater"] },
  { title: "الإضاءة", url: SHOP_CATEGORY_LINKS.lighting, category: "إضاءة", keywords: ["ضوء", "اضاءة", "ليد", "lighting", "led"] },
  { title: "الديكور والأحجار", url: SHOP_CATEGORY_LINKS.decor, category: "ديكور", keywords: ["ديكور", "حجر", "صخور", "زينة", "decor"] },
  { title: "مضخات الهواء", url: SHOP_CATEGORY_LINKS.airPumps, category: "مضخات", keywords: ["مضخة", "هواء", "اكسجين", "air", "pump"] },
  { title: "أغذية الأسماك", url: SHOP_CATEGORY_LINKS.food, category: "أغذية", keywords: ["طعام", "غذاء", "اكل", "food"] },
  { title: "معالجات المياه", url: SHOP_CATEGORY_LINKS.waterTreatment, category: "معالجات", keywords: ["معالج", "ماء", "كلور", "treatment", "conditioner"] },
] as const;

const ARABIC_MARKS = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const SEARCH_SEPARATORS = /[^0-9a-z\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]+/gi;

export function normalizeSearchText(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(ARABIC_MARKS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ة/g, "ه")
    // Sorani writes ی (U+06CC) and ک (U+06A9) where Arabic writes ي (U+064A) and ك
    // (U+0643). Without folding them together, a shopper on an Arabic keyboard — the
    // common input method in Iraq — cannot reach the Kurdish catalogue: 91 of 107
    // product names were unmatchable before this. Folding is safe in both directions
    // because it only ever applies to the search index and the query, never to
    // anything displayed.
    .replace(/ی/g, "ي")
    .replace(/ک/g, "ك")
    .replace(SEARCH_SEPARATORS, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/**
 * Conservative name-only aliases for real product kinds, not chemical effects
 * or cross-category compatibility claims. Only expand a name if it already
 * contains one of the complete phrases; never infer from product descriptions.
 */
const PRODUCT_NAME_ALIASES: readonly (readonly string[])[] = [
  ["فلتر", "فلاتر", "filter"],
  ["فلتر اسفنجي", "سفنجه فلتر", "sponge filter"],
  ["مضخه هواء", "منفاخ هواء", "air pump"],
  ["خرطوم هواء", "لي هواء", "air hose", "airline tubing"],
  ["سخان", "هيتر", "heater"],
  ["شرمب", "روبيان", "shrimp"],
];

function aliasesForProductName(name: string): string {
  const normalizedName = normalizeSearchText(name);
  return PRODUCT_NAME_ALIASES
    .filter((phrases) => phrases.some((phrase) => normalizedName.includes(normalizeSearchText(phrase))))
    .flat()
    .join(" ");
}

export function fuzzySearchMatch(value: unknown, query: string): boolean {
  const text = normalizeSearchText(value);
  const needle = normalizeSearchText(query);
  if (!needle) return true;
  if (text.includes(needle)) return true;

  const tokens = needle.split(" ").filter(Boolean);
  if (tokens.length > 1 && tokens.every((token) => text.includes(token))) return true;

  return false;
}

function searchableProductText(product: Product): string {
  return [
    product.name,
    product.brand,
    product.category,
    product.slug,
    aliasesForProductName(product.name),
  ].join(" ");
}

/** Exact model lookups stay discoverable even after that model sells out. */
export function searchAvailabilityRank(result?: SiteSearchResult, normalizedQuery?: string): number {
  if (!result?.product) return 0;
  if (normalizedQuery && normalizeSearchText(result.product.slug) === normalizedQuery) return -1;
  return result.purchasable ? 0 : 1;
}

function productScore(product: Product, query: string, purchasable: boolean, semanticRank?: number): number {
  const normalizedQuery = normalizeSearchText(query);
  const name = normalizeSearchText(product.name);
  const brand = normalizeSearchText(product.brand);
  const category = normalizeSearchText(product.category);
  const description = normalizeSearchText(product.description);

  const kind = PRODUCT_NAME_ALIASES.find(phrases => phrases.some(phrase => normalizeSearchText(phrase) === normalizedQuery));
  // Synonyms for a product kind have equal relevance: "هيتر" must not bury a
  // stocked "سخان" beneath an unavailable item merely named with the other word.
  if (kind && kind.some(phrase => name.includes(normalizeSearchText(phrase)))) {
    return 100 + (purchasable ? 30 : 0);
  }
  let score = semanticRank == null ? 0 : Math.max(0, 3 - semanticRank);
  if (!normalizedQuery) return score;
  if (name === normalizedQuery) score += 80;
  if (name.startsWith(normalizedQuery)) score += 45;
  if (name.includes(normalizedQuery)) score += 35;
  if (brand.includes(normalizedQuery)) score += 18;
  if (category.includes(normalizedQuery)) score += 16;
  if (description.includes(normalizedQuery)) score += 6;
  if (fuzzySearchMatch(aliasesForProductName(product.name), normalizedQuery)) score += 14;
  if (fuzzySearchMatch(searchableProductText(product), normalizedQuery)) score += 4;
  if (purchasable) score += 20;
  if (normalizeSearchText(product.slug) === normalizedQuery) score += 200;
  return score;
}

function productResult(product: Product, query: string, semanticRank?: number): SiteSearchResult {
  const slug = product.slug || product.id;
  const purchasable = isProductPurchasable(product);
  return {
    id: product.id,
    type: "product",
    title: product.name,
    subtitle: [product.brand, product.category].filter(Boolean).join(" · "),
    description: product.description,
    image: product.image || product.thumbnail || product.images?.[0],
    price: Number(product.price ?? 0),
    rating: Number(product.rating ?? 0),
    purchasable,
    url: `/products/${slug}`,
    category: product.category,
    score: productScore(product, query, purchasable, semanticRank),
    product,
  };
}

function pageScore(page: SiteSearchPage, query: string): number {
  const normalizedQuery = normalizeSearchText(query);
  const title = normalizeSearchText(page.title);
  let score = 0;
  if (title === normalizedQuery) score += 70;
  if (title.startsWith(normalizedQuery)) score += 38;
  if (title.includes(normalizedQuery)) score += 28;
  if (page.keywords.some((keyword) => fuzzySearchMatch(keyword, normalizedQuery))) score += 18;
  if (fuzzySearchMatch(page.description, normalizedQuery)) score += 5;
  return score;
}

export function buildUnifiedSiteSearchResults({
  query,
  semanticProducts = [],
  catalogProducts = [],
  limit = 24,
}: {
  query: string;
  semanticProducts?: Product[];
  catalogProducts?: Product[];
  limit?: number;
}): SiteSearchResult[] {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return [];

  const productMap = new Map<string, SiteSearchResult>();

  semanticProducts.forEach((product, index) => {
    if (fuzzySearchMatch(searchableProductText(product), normalizedQuery)) {
      productMap.set(product.id, productResult(product, normalizedQuery, index));
    }
  });

  catalogProducts.forEach((product) => {
    if (!fuzzySearchMatch(searchableProductText(product), normalizedQuery)) return;
    const candidate = productResult(product, normalizedQuery);
    const existing = productMap.get(product.id);
    if (!existing || candidate.score > existing.score) productMap.set(product.id, candidate);
  });

  const pageResults: SiteSearchResult[] = SITE_SEARCH_PAGES
    .map((page) => ({
      id: page.id,
      type: "page" as const,
      title: page.title,
      description: page.description,
      url: page.url,
      score: pageScore(page, normalizedQuery),
    }))
    .filter((result) => result.score > 0);

  POPULAR_SEARCH_LINKS.forEach((link, index) => {
    const haystack = `${link.title} ${link.category} ${link.keywords.join(" ")}`;
    if (!fuzzySearchMatch(haystack, normalizedQuery)) return;
    if (pageResults.some((result) => result.url === link.url)) return;
    pageResults.push({
      id: `category-${index}`,
      type: "page",
      title: link.title,
      subtitle: link.category,
      description: `افتح قسم ${link.title} وشوف الخيارات المتوفرة.`,
      url: link.url,
      category: link.category,
      score: 24,
    });
  });

  const productResults: SiteSearchResult[] = [];
  productMap.forEach((result) => productResults.push(result));

  return productResults
    .concat(pageResults)
    .sort((a, b) => {
      const availability = searchAvailabilityRank(a, normalizedQuery) - searchAvailabilityRank(b, normalizedQuery);
      if (availability !== 0) return availability;
      if (b.score !== a.score) return b.score - a.score;
      if (a.type !== b.type) return a.type === "product" ? -1 : 1;
      return a.title.localeCompare(b.title, "ar");
    })
    .slice(0, limit);
}
