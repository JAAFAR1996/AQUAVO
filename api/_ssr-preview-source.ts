import { storefrontVisible, availabilityRank } from "../server/storage/catalog-availability.js";
import { getProductPriceDisplay } from "../shared/public-price.js";
import { buildProductSocialImage } from "../shared/social-image.js";
import "../server/suppress.js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { and, asc, desc, eq, gt, isNotNull, isNull, ne } from "drizzle-orm";
import { drizzle } from "drizzle-orm/neon-serverless";
import { products } from "../shared/schema.js";
import { isProductComingSoon } from "../shared/product-availability.js";
import ws from "ws";
import { HTML_TEMPLATE } from "./_html-template.js";
import originalSsrHandler from "./ssr-meta.js";
import {
  cleanText,
  formatMoney,
  formatPrice,
  getActiveVariants,
  productStockLabel,
  renderSeoPreviewShell,
  SEO_FAQ_ITEMS,
  type SeoPreviewPage,
  type SeoPreviewBlogPost,
  type SeoPreviewFish,
  type SeoPreviewProduct,
  type SeoPreviewReview,
} from "./_seo-preview-shell.js";
import { articlePlainText, cloudinaryHeroUrl } from "./_blog-article.js";
import { articleReadingTimeLabel, articleWordCount } from "../shared/article-reading.js";
import { articleDatePublished } from "../shared/article-dates.js";
import {
  buildCollectionStructuredData,
  buildFaqStructuredData,
  buildHomeStructuredData,
  buildProductStructuredData,
  withSiteEntities,
} from "./_seo-structured-data.js";
import { productCategoryForGuide, productsAppropriateForGuide } from "../shared/guide-links.js";
import type { GuideProduct } from "./_guides-content.js";
import {
  canonicalGuidePath,
  guideProductsFromRows,
  renderCanonicalGuideHtml,
  renderCanonicalGuideMarkdown,
  renderCanonicalGuidesIndexHtml,
  renderCanonicalGuidesIndexMarkdown,
  resolveGuidePage,
} from "./_canonical-guides.js";
import {
  AQUAVO_BASE_URL,
  AQUAVO_ENTITY,
  PUBLIC_INDEXABLE_PATHS,
  canonicalProductCategory,
  isNoindexPath,
  productListingSeo,
} from "../shared/seo-contract.js";
import { isKnownSitePath } from "../shared/site-routes.js";
import { toPublicVariant } from "../shared/public-product.js";
import { buildProductSeoMeta } from "../shared/product-seo.js";
import { buildArticleSeoMeta } from "../shared/article-seo.js";
import { blogPostSourceFields, productSourceFields } from "../shared/i18n/content.js";
import { indexableLocalesForEntity } from "../shared/i18n/indexability.js";
import { loadEntityTranslationRecords } from "./_translation-records.js";
import { authorBylineText } from "../shared/editorial-author.js";
import { categoryContent } from "../shared/category-content.js";
import { articleAuthorEntity } from "../shared/editorial-author.js";
import { PRERENDERED_PAGES } from "./_prerendered-pages.js";
import {
  DEFAULT_LOCALE,
  LOCALES,
  localizePath,
  splitLocaleFromPath,
  type Locale,
} from "../shared/i18n/locales.js";
import { directAnswer } from "../shared/article-answer.js";
import { articleFaqSchema } from "../shared/article-faq.js";
import { productCategoryForArticle, relatedProductsForArticle } from "../shared/article-links.js";
import { categoryFaqSchema, categorySearch } from "../shared/category-search.js";
import { applyLocaleToHtml, SHELL_META } from "./_locale-meta.js";
import { getStaticSearchMeta } from "./_static-search-meta.js";
import { getLocalizedStaticMeta } from "./_static-meta-i18n.js";
import { passwordRecoveryLocale } from "../server/utils/password-recovery-page.js";

neonConfig.webSocketConstructor = ws;

const DEFAULT_TITLE = "متجر مستلزمات أحواض الزينة في العراق | AQUAVO";
const DEFAULT_DESCRIPTION = "AQUAVO متجر إلكتروني عراقي متخصص في معدات ومستلزمات أحواض الزينة والمياه العذبة، مع أدلة اختيار وتوصيل لجميع محافظات العراق.";
const DEFAULT_KEYWORDS = "مستلزمات أحواض الزينة العراق، AQUAVO، فلاتر، سخانات، أغذية، معالجة المياه";

type Meta = {
  title: string;
  description: string;
  canonicalPath?: string;
  image?: string;
  ogType?: "website" | "article" | "product";
  jsonLd?: object | object[];
  notFound?: boolean;
  indexableLocales?: readonly Locale[];
};

type ResolvedPage = {
  page: SeoPreviewPage;
  meta: Meta;
  status: number;
  /** Exactly the fee already used by the page's merchant structured data. */
  shippingFee?: number;
};

function headingFromLocalizedTitle(title: string): string {
  return title
    .replace(/\s*\|\s*AQUAVO(?:\s+Iraq)?\s*$/i, "")
    .replace(/^AQUAVO\s*[—-]\s*/i, "")
    .trim() || title;
}

function localizedPageGraph(locale: Locale, logicalPath: string, title: string, description: string): object[] {
  const canonicalPath = localizePath(logicalPath, locale);
  const pageUrl = `${AQUAVO_BASE_URL}${canonicalPath}`;
  const nodes: object[] = [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: headingFromLocalizedTitle(title),
      description,
      url: pageUrl,
      inLanguage: LOCALES[locale].languageTag,
      isPartOf: { "@id": `${AQUAVO_BASE_URL}/#website` },
    },
  ];
  if (logicalPath !== "/") {
    nodes.push({
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: SHELL_META[locale].homeName,
          item: `${AQUAVO_BASE_URL}${localizePath("/", locale)}`,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: headingFromLocalizedTitle(title),
          item: pageUrl,
        },
      ],
    });
  }
  return nodes;
}

/**
 * Static/released locale pages need a crawler-visible localized H1 and metadata
 * before React runs. Entity pages (product/blog) stay on ssr-meta, where the
 * reviewed-vs-machine translation policy is enforced against the DB row.
 */
async function localizedStaticPage(locale: Locale, pathname: string, rawCategory?: string): Promise<ResolvedPage | null> {
  if (locale === DEFAULT_LOCALE) return null;
  if (!(PUBLIC_INDEXABLE_PATHS as readonly string[]).includes(pathname)) return null;

  const localized = getLocalizedStaticMeta(locale, pathname);
  if (!localized) return null;
  const searchMeta = getStaticSearchMeta(locale, pathname, rawCategory) ?? localized;

  // A category listing is the same document in every language: the buyer's
  // heading, the three questions and the product links, from
  // shared/category-search.ts. It used to be a templated title over an empty
  // static shell here, which is the thin page Google folds into /products.
  if (pathname === "/products" && rawCategory) {
    const category = canonicalProductCategory(rawCategory);
    const search = category ? categorySearch(category, locale) : undefined;
    if (category && search) {
      const canonicalPath = localizePath(productListingSeo(category).canonicalPath, locale);
      // A released static locale page must cold-start without the database
      // (TOOLS/i18n/ssr-cold-start-smoke.ts): the heading, the questions and
      // the canonical are the document; the product links are a bonus.
      let products: SeoPreviewProduct[] = [];
      try {
        products = await loadProducts(category);
      } catch (err) {
        console.error("[semantic-v3] localized listing products unavailable", err instanceof Error ? err.message : err);
      }
      const faq = categoryFaqSchema(category, locale);
      return {
        page: { kind: "products", products, category },
        meta: {
          title: search.title,
          description: search.description ?? localized.description,
          canonicalPath,
          jsonLd: [...buildCollectionStructuredData(products, canonicalPath, search.heading), ...(faq ? [faq] : [])],
        },
        status: 200,
      };
    }
  }

  const title = localized.title;
  const description = localized.description;
  const logicalCanonical = pathname;

  const canonicalPath = localizePath(logicalCanonical, locale);
  return {
    page: {
      kind: "static",
      heading: headingFromLocalizedTitle(title),
      summary: description,
      path: canonicalPath,
    },
    meta: {
      title: searchMeta.title,
      description: searchMeta.description,
      canonicalPath,
      jsonLd: localizedPageGraph(locale, logicalCanonical, title, description),
    },
    status: 200,
  };
}

// Exported so seo-footer-orphan-links.test.ts can pin every anchor label in
// FOOTER_EXPLORE_LINKS to the heading of the page it points at. This module
// imports _seo-preview-shell, so the dependency has to run in this direction.
export const STATIC_COPY: Record<string, { heading: string; summary: string; paragraphs?: string[] }> = {
  "/contact": {
    heading: "تواصل مع AQUAVO",
    summary: "تواصل للاستفسار عن الطلبات أو اختيار معدات متوافقة مع حجم الحوض.",
    paragraphs: [`البريد الرسمي: ${AQUAVO_ENTITY.email}. الدعم متوفر ${AQUAVO_ENTITY.supportAvailability}.`],
  },
  "/shipping": {
    heading: "الشحن والتوصيل",
    summary: "AQUAVO يوصّل الطلبات إلى جميع محافظات العراق خلال 24 إلى 48 ساعة.",
    paragraphs: [
      "رسوم التوصيل الحالية تظهر بوضوح قبل تأكيد الطلب وتُحتسب من إعدادات المتجر.",
      "الدفع عند الاستلام أو إلكترونياً، وتظهر تفاصيل الطلب قبل التأكيد.",
    ],
  },
  "/return-policy": {
    heading: "سياسة الاسترجاع والاستبدال",
    summary: "راجع الشروط والإجراءات المنشورة لطلبات الاسترجاع أو الاستبدال قبل إرسال الطلب.",
  },
  "/privacy-policy": {
    heading: "سياسة الخصوصية",
    summary: "توضح هذه الصفحة كيفية جمع بيانات المستخدم واستخدامها وحمايتها عند استعمال موقع AQUAVO.",
  },
  "/terms": {
    heading: "الشروط والأحكام",
    summary: "الشروط المنظمة لاستخدام الموقع والطلبات والخدمات المقدمة عبر AQUAVO.",
  },
  "/why-aquavo": {
    heading: "ليش تختار AQUAVO؟",
    summary: "متجر عراقي متخصص بمعلومات أوضح قبل الشراء ومنتجات موجهة لاحتياجات أحواض الزينة.",
  },
  "/beginner-guide": {
    heading: "دليل المبتدئ لأحواض الزينة",
    summary: "خطوات تأسيس الحوض واختيار المعدات الأساسية وتجنب الأخطاء الشائعة.",
  },
  "/calculators": {
    heading: "حاسبات أحواض الزينة",
    summary: "أدوات مساعدة لحساب حجم الحوض واحتياجات الفلتر والسخان والمعدات المرتبطة.",
  },
  "/fish-encyclopedia": {
    heading: "موسوعة أسماك الزينة",
    summary: "معلومات تعليمية عن أنواع أسماك الزينة واحتياجاتها والتوافق والعناية.",
  },
  "/fish-finder": {
    heading: "مساعد اختيار أسماك الزينة",
    summary: "أداة تعليمية لترشيح الأنواع حسب حجم الحوض والظروف والتوافق، ولا تمثل عرضاً لبيع أسماك حية.",
  },
  "/fish-compatibility": {
    heading: "توافق أسماك الزينة",
    summary: "معلومات مساعدة لمقارنة احتياجات الأنواع وسلوكها وحجم الحوض قبل الجمع بينها.",
  },
  "/fish-health": {
    heading: "صحة أسماك الزينة",
    summary: "معلومات أولية تساعد على ملاحظة الأعراض والمشاكل الشائعة، ولا تغني عن تشخيص مختص للحالات الخطرة.",
  },
  "/fish-health-diagnosis": {
    heading: "مساعد تنظيم أعراض الأسماك",
    summary: "أداة إرشادية لتنظيم الأعراض والمعلومات قبل اتخاذ إجراء أو مراجعة مختص.",
  },
  "/fish-breeding-calculator": {
    heading: "حاسبة تفريخ أسماك الزينة",
    summary: "أداة تعليمية لتنظيم بيانات التفريخ والمتابعة بحسب النوع والظروف المسجلة.",
  },
  "/journey": {
    heading: "رحلة بناء حوضك",
    summary: "خطة منظمة تساعدك على الانتقال من اختيار الحوض إلى التشغيل والصيانة.",
  },
  "/sustainability": {
    heading: "الاستدامة في أحواض الزينة",
    summary: "ممارسات تقلل الهدر وتحسن استهلاك الماء والطاقة والعناية طويلة الأمد بالحوض.",
  },
  "/community-gallery": {
    heading: "مجتمع أحواض الزينة",
    summary: "مساحة لعرض تجارب الأحواض ومشاركة الأفكار مع مراعاة صحة المعلومات وحقوق الصور.",
  },
  "/aquarium-wizard": {
    heading: "مساعد تجهيز الحوض",
    summary: "خطوات منظمة لاختيار المعدات الأساسية حسب حجم الحوض والاحتياج.",
  },
  "/tank-builder": {
    heading: "مخطط تجهيز الحوض",
    summary: "أداة تخطيط تساعد على ترتيب حجم الحوض والمعدات الأساسية قبل الشراء.",
  },
  "/deals": {
    heading: "عروض AQUAVO",
    summary: "العروض المتوفرة حسب المخزون مع أسعار واضحة وروابط مباشرة للمنتجات.",
  },
  "/designs": {
    heading: "اختار شكل حوضك",
    summary: "أكثر من 300 تصميم لترتيب الخشب والصخر داخل الحوض، مقسمة على 6 أشكال. اختار لحد 3 ودزهم إلنا بالواتساب.",
  },
  "/blog": {
    heading: "مدونة AQUAVO لأحواض الزينة",
    summary: "مقالات ونصائح عملية عن المعدات والماء والصيانة والعناية بأحواض الزينة.",
  },
};

let pool: Pool | null = null;
function getPool(): Pool {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is unavailable for semantic rendering");
  if (!pool) pool = new Pool({ connectionString: process.env.DATABASE_URL });
  return pool;
}

async function loadShippingFee(): Promise<number> {
  try {
    const { rows } = await getPool().query(
      `SELECT value FROM settings WHERE key='shipping_fee' LIMIT 1`,
    );
    const value = Number(rows[0]?.value ?? AQUAVO_ENTITY.deliveryFee);
    return Number.isFinite(value) && value > 0 ? value : AQUAVO_ENTITY.deliveryFee;
  } catch (err) {
    console.error("[semantic-v3] shipping setting unavailable", err instanceof Error ? err.message : err);
    return AQUAVO_ENTITY.deliveryFee;
  }
}

/**
 * The calendar day of a timestamp, or null if there isn't one.
 *
 * Mirrors what the HTML shell puts in its <time dateTime> attributes, so the
 * markdown cannot claim a different date than the page.
 */
function isoDay(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function numberValue(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

/**
 * A meta description cut to fit, at a word boundary.
 *
 * These were sliced at exactly 160 characters, which lands wherever it lands.
 * Every product description long enough to be cut was therefore cut mid-word,
 * with nothing to signal the cut. Verified on production before this change:
 *
 *   $ curl -A Googlebot .../products/houyi-blue-dragon-stone | grep description
 *   ...وتفاصيل صخرية داخل الأ      # "الأحواض", cut after two letters
 *   $ curl -A Googlebot .../products/yxl-003 | grep description
 *   ...أنظف للأكواسكيب. التصم      # "التصميم", cut after four
 *
 * All six products sampled came back at exactly 160 characters with no
 * ellipsis. Backing up to the last space and marking the elision is what
 * CLAUDE.md already documents for `api/ssr-meta.ts`, which is the other path
 * that builds these tags; this keeps the crawler path to the same rule.
 *
 * Nothing here invents text — a shortened description is a strict prefix of
 * the real one.
 */
const META_DESCRIPTION_LIMIT = 160;
const META_DESCRIPTION_ELLIPSIS = "...";

function metaDescription(text: string): string {
  if (text.length <= META_DESCRIPTION_LIMIT) return text;
  const budget = META_DESCRIPTION_LIMIT - META_DESCRIPTION_ELLIPSIS.length;
  const cut = text.slice(0, budget);
  const boundary = cut.lastIndexOf(" ");
  // A description with no space inside the budget (a single very long token)
  // still has to be cut somewhere, so fall back to the hard edge.
  const kept = boundary > 0 ? cut.slice(0, boundary) : cut;
  return `${kept.replace(/[\s،,.]+$/, "")}${META_DESCRIPTION_ELLIPSIS}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function safeJson(value: object): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function productImage(product: SeoPreviewProduct): string {
  const candidate = product.thumbnail ||
    (Array.isArray(product.images)
      ? product.images.find((item): item is string => typeof item === "string" && item.length > 0)
      : undefined);
  if (!candidate) return AQUAVO_ENTITY.logoUrl;
  if (/^https?:\/\//i.test(candidate)) return candidate;
  return `${AQUAVO_BASE_URL}${candidate.startsWith("/") ? "" : "/"}${candidate}`;
}

const seoProductListColumns = {
  id: products.id,
  slug: products.slug,
  name: products.name,
  description: products.description,
  price: products.price,
  originalPrice: products.originalPrice,
  currency: products.currency,
  brand: products.brand,
  category: products.category,
  stock: products.stock,
  thumbnail: products.thumbnail,
  images: products.images,
  hasVariants: products.hasVariants,
  variants: products.variants,
  rating: products.rating,
  reviewCount: products.reviewCount,
  specifications: products.specifications,
};

async function loadProducts(category?: string): Promise<SeoPreviewProduct[]> {
  // Include display metadata for listings, with the same bounded public column
  // projection. Reuse the existing pool; this remains a read-only query.
  const rows = await drizzle(getPool()).select(seoProductListColumns)
    .from(products)
    .where(and(
      isNull(products.deletedAt), storefrontVisible,
      isNotNull(products.slug),
      ne(products.slug, ""),
      category ? eq(products.category, category) : undefined,
    ))
    .orderBy(desc(availabilityRank), asc(isNull(products.updatedAt)), desc(products.updatedAt), asc(products.name), products.id)
    .limit(250);
  // Same reasoning as ssr-meta: strip the internal keys hidden in the variants jsonb before this data
  // reaches any renderer. These rows are turned into HTML and markdown for crawlers and LLM fetchers.
  return rows.map(sanitizeSeoProductVariants) as SeoPreviewProduct[];
}

/** Rebuild a row's `variants` from the public allowlist, dropping the internal cost keys. */
function sanitizeSeoProductVariants<T extends { variants?: unknown }>(row: T): T {
  if (!Array.isArray(row?.variants)) return row;
  return { ...row, variants: row.variants.map(toPublicVariant) } as T;
}

async function loadProduct(slug: string): Promise<SeoPreviewProduct | null> {
  const { rows } = await getPool().query(
    `SELECT id, slug, name, description, price, original_price AS "originalPrice",
            currency, brand, category, subcategory, stock, thumbnail, images,
            has_variants AS "hasVariants", variants, rating,
            review_count AS "reviewCount", specifications, updated_at AS "updatedAt"
       FROM products
      WHERE slug = $1
        AND deleted_at IS NULL
      LIMIT 1`,
    [slug],
  );
  return (rows[0] ? (sanitizeSeoProductVariants(rows[0]) as SeoPreviewProduct) : null);
}

/**
 * Approved reviews for a product, for the crawler-visible page.
 *
 * Deliberately narrow: no `user_id`, no `ip_address`, no moderation `status`.
 * The public reviews API leaked the first two by spreading the row (see
 * shared/public-product.ts `toPublicReview`), and this renders into HTML that
 * is served to the whole internet, so the projection is the boundary.
 *
 * Only `status = 'approved'` is selected — a pending or rejected review must
 * never reach a page — and the author's display name comes from the review's
 * own guest name or the user's full name, never their email.
 */
async function loadProductReviews(productId: string | undefined): Promise<SeoPreviewReview[]> {
  if (!productId) return [];
  try {
    const { rows } = await getPool().query(
      // Columns are named against shared/schema.ts `reviews`. There is no
      // guest_name column — an earlier draft referenced one, the query threw,
      // and the catch below silently rendered a product page with no reviews.
      // A signed-out reviewer has no name to show, so they are "عميل"; the
      // user's email is never used as a display name.
      `SELECT r.rating, r.title, r.comment, r.created_at AS "createdAt",
              COALESCE(NULLIF(u.full_name, ''), 'عميل') AS author
         FROM reviews r
         LEFT JOIN users u ON u.id = r.user_id
        WHERE r.product_id = $1
          AND r.status = 'approved'
          AND r.comment IS NOT NULL
          AND r.comment <> ''
        ORDER BY r.created_at DESC
        LIMIT 5`,
      [productId],
    );
    return rows as SeoPreviewReview[];
  } catch (error) {
    // A product page must render even if the reviews table shape changes. The
    // aggregateRating is built from the product row, not from here, so the
    // worst case is a page without its review list — never a 500.
    console.error("[ssr-preview] review lookup failed", error);
    return [];
  }
}


const BLOG_COLUMNS = `id, slug, title, excerpt, content, category, author,
            read_time AS "readTime", image_url AS "imageUrl",
            published_at AS "publishedAt", created_at AS "createdAt"`;

async function loadBlogPost(slug: string): Promise<SeoPreviewBlogPost | null> {
  const { rows } = await getPool().query(
    `SELECT ${BLOG_COLUMNS}
       FROM blog_posts
      WHERE slug = $1
        AND is_published = TRUE
      LIMIT 1`,
    [slug],
  );
  return (rows[0] as SeoPreviewBlogPost | undefined) ?? null;
}

/**
 * The blog index, in full and without the article bodies.
 *
 * /blog listed 60 of 81 published posts and has no pagination, so 21 posts had
 * no inbound link from anywhere — /products renders all 112 of its products and
 * /guides all 12 of its guides; only the blog truncated. Raising the cap on
 * loadBlogPosts would have pulled 81 full `content` bodies through a function
 * with a 10s ceiling to render a list that uses only slug, title and excerpt
 * (see BlogIndexPage/BlogLinks in _seo-preview-shell.tsx), so the index gets its
 * own projection instead: every post, none of the bodies. `content` is selected
 * as an empty string to keep SeoPreviewBlogPost's shape intact.
 */
/**
 * The species a crawler is shown come from the same table /api/fish reads, at
 * request time, so the encyclopedia cannot drift from the application and new
 * rows appear without a rebuild.
 *
 * Only columns that are printed are selected. There is deliberately no fallback
 * to shared/initial-fish-data.ts here: that file is the API's emergency copy,
 * and publishing it to a crawler could announce species the live database no
 * longer has. An empty or failing query degrades to the page's summary instead.
 */
/**
 * The offers a crawler sees are the rows the database marks as discounted --
 * original_price above price -- which is the same rule the deals page applies
 * to the products it fetches. No price is recomputed here; the row's own
 * values are printed.
 */
async function loadDealProducts(): Promise<SeoPreviewProduct[]> {
  const rows = await drizzle(getPool()).select(seoProductListColumns)
    .from(products)
    .where(and(
      isNull(products.deletedAt), storefrontVisible,
      isNotNull(products.slug),
      ne(products.slug, ""),
      isNotNull(products.originalPrice),
      gt(products.originalPrice, products.price),
    ))
    .orderBy(desc(availabilityRank), asc(isNull(products.updatedAt)), desc(products.updatedAt), asc(products.name), products.id)
    .limit(250);
  return rows.map(sanitizeSeoProductVariants) as SeoPreviewProduct[];
}

async function loadFishSpecies(): Promise<SeoPreviewFish[]> {
  const { rows } = await getPool().query<SeoPreviewFish>(
    `SELECT id, common_name AS "commonName", arabic_name AS "arabicName",
            scientific_name AS "scientificName", family, origin,
            min_tank_size AS "minTankSize", description
       FROM fish_species
      ORDER BY arabic_name`,
  );
  return rows;
}

async function loadBlogIndexPosts(): Promise<SeoPreviewBlogPost[]> {
  const { rows } = await getPool().query(
    `SELECT slug, title, excerpt, '' AS content, category, author,
            read_time AS "readTime", image_url AS "imageUrl",
            published_at AS "publishedAt", created_at AS "createdAt"
       FROM blog_posts
      WHERE is_published = TRUE
      ORDER BY published_at DESC NULLS LAST`,
  );
  return rows as SeoPreviewBlogPost[];
}

async function loadBlogPosts(limit = 60, excludeSlug?: string): Promise<SeoPreviewBlogPost[]> {
  const { rows } = await getPool().query(
    `SELECT ${BLOG_COLUMNS}
       FROM blog_posts
      WHERE is_published = TRUE
        AND ($2::text IS NULL OR slug <> $2)
      ORDER BY published_at DESC NULLS LAST
      LIMIT $1`,
    [limit, excludeSlug ?? null],
  );
  return rows as SeoPreviewBlogPost[];
}

function blogImage(post: SeoPreviewBlogPost): string {
  const candidate = typeof post.imageUrl === "string" ? post.imageUrl.trim() : "";
  if (!candidate) return AQUAVO_ENTITY.logoUrl;
  const absolute = /^https?:\/\//i.test(candidate)
    ? candidate
    : `${AQUAVO_BASE_URL}${candidate.startsWith("/") ? "" : "/"}${candidate}`;
  return cloudinaryHeroUrl(absolute, 1200);
}

function breadcrumbSchema(name: string, path: string): object {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "الرئيسية", item: AQUAVO_BASE_URL },
      { "@type": "ListItem", position: 2, name, item: `${AQUAVO_BASE_URL}${path}` },
    ],
  };
}

function webPageSchema(name: string, description: string, path: string): object[] {
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name,
      description,
      url: `${AQUAVO_BASE_URL}${path}`,
      inLanguage: "ar-IQ",
      isPartOf: { "@id": `${AQUAVO_BASE_URL}/#website` },
    },
    breadcrumbSchema(name, path),
  ];
}

/** Bots send broken escapes such as "%E0%A4". They are an address that does not exist, not a server error. */
function decodeSlug(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

async function resolvePage(pathname: string, rawCategory?: string): Promise<ResolvedPage | null> {
  if (pathname === "/" || pathname === "/ar") {
    const products = await loadProducts();
    if (products.length === 0) throw new Error("No products returned for homepage semantic rendering");
    return {
      page: { kind: "home", products },
      meta: {
        title: DEFAULT_TITLE,
        description: DEFAULT_DESCRIPTION,
        canonicalPath: "/",
        jsonLd: buildHomeStructuredData(products, { shippingFee: await loadShippingFee() }),
      },
      status: 200,
    };
  }

  if (pathname === "/products") {
    const category = canonicalProductCategory(rawCategory);
    const products = await loadProducts(category);
    if (!category && products.length === 0) throw new Error("No products returned for product collection");
    if (category && products.length === 0) {
      return {
        page: { kind: "not-found", path: pathname },
        meta: {
          title: "فئة المنتجات غير موجودة | AQUAVO",
          description: "فئة المنتجات المطلوبة غير موجودة أو لا تحتوي منتجات منشورة.",
          notFound: true,
        },
        status: 404,
      };
    }
    const listingSeo = productListingSeo(category);
    const { canonicalPath } = listingSeo;
    // Buyer vocabulary for the title and the collection name; the taxonomy
    // name stays as the fallback for anything outside the eleven.
    const search = categorySearch(category);
    const name = search?.heading ?? (category ? `منتجات ${category}` : "مستلزمات أحواض الزينة في العراق");
    const faq = categoryFaqSchema(category);
    return {
      page: { kind: "products", products, category },
      meta: {
        title: search?.title ?? listingSeo.title,
        // Each category carries its own description. All eleven previously
        // shared one templated sentence with the name substituted, so eleven
        // indexable listings went to Google with an identical snippet.
        description:
          search?.description ??
          categoryContent(category)?.metaDescription ??
          (category
            ? `تصفح منتجات ${category} المتوفرة من AQUAVO مع السعر وحالة المخزون.`
            : "تصفح مستلزمات أحواض الزينة المتوفرة من AQUAVO مع روابط مباشرة لكل منتج."),
        canonicalPath,
        jsonLd: [...buildCollectionStructuredData(products, canonicalPath, name), ...(faq ? [faq] : [])],
      },
      status: 200,
    };
  }

  const productMatch = pathname.match(/^\/products\/([^/]+)\/?$/);
  if (productMatch) {
    const slug = decodeSlug(productMatch[1]);
    const product = await loadProduct(slug);
    if (!product) {
      return {
        page: { kind: "not-found", path: pathname },
        meta: {
          title: "المنتج غير موجود | AQUAVO",
          description: "المنتج المطلوب غير متوفر أو تم نقل رابطه.",
          notFound: true,
        },
        status: 404,
      };
    }
    const [relatedProducts, reviews, translations, shippingFee] = await Promise.all([
      loadProducts(canonicalProductCategory(product.category)),
      loadProductReviews(product.id),
      loadEntityTranslationRecords(getPool(), "product", product.id ? [product.id] : []),
      loadShippingFee(),
    ]);
    const related = relatedProducts
      .filter((item) => item.slug !== product.slug)
      .slice(0, 6);
    const productPath = `/products/${encodeURIComponent(product.slug)}`;
    // The Product schema carries an aggregateRating whenever the product has
    // real reviews, but this page rendered none of them, so a crawler was shown
    // a rating with nothing behind it. Google asks that a review snippet be
    // backed by a review the visitor can actually see on the page.
    const sourceFields = productSourceFields(product as Parameters<typeof productSourceFields>[0]);
    const productMeta = buildProductSeoMeta(product as Parameters<typeof buildProductSeoMeta>[0]);
    return {
      page: { kind: "product", product, related, reviews },
      meta: {
        title: productMeta.title,
        description: productMeta.description,
        indexableLocales: indexableLocalesForEntity("product", sourceFields, translations),
        canonicalPath: productPath,
        image: productImage(product),
        ogType: "product",
        jsonLd: buildProductStructuredData(product, { shippingFee }),
      },
      shippingFee,
      status: 200,
    };
  }

  if (pathname === "/blog") {
    const posts = await loadBlogIndexPosts();
    const copy = STATIC_COPY["/blog"];
    return {
      page: { kind: "blog-index", posts, heading: copy.heading, summary: copy.summary },
      meta: {
        title: `${copy.heading} | AQUAVO`,
        description: copy.summary,
        canonicalPath: "/blog",
        jsonLd: webPageSchema(copy.heading, copy.summary, "/blog"),
      },
      status: 200,
    };
  }

  const blogMatch = pathname.match(/^\/blog\/([^/]+)\/?$/);
  if (blogMatch) {
    const slug = decodeSlug(blogMatch[1]);
    const post = await loadBlogPost(slug);
    if (!post) {
      return {
        page: { kind: "not-found", path: pathname },
        meta: {
          title: "المقال غير موجود | AQUAVO",
          description: "المقال المطلوب غير متوفر أو تم نقل رابطه.",
          notFound: true,
        },
        status: 404,
      };
    }
    const [related, translations] = await Promise.all([
      loadBlogPosts(6, post.slug),
      loadEntityTranslationRecords(getPool(), "blog_post", post.id ? [post.id] : []),
    ]);
    const sourceFields = blogPostSourceFields(post as Parameters<typeof blogPostSourceFields>[0]);
    // Products of the category the article is about, in stock and priced,
    // so the post links into the catalogue the way products link into the
    // guides. One query only when a category clearly leads.
    const productCategory = productCategoryForArticle(post);
    const products = productCategory ? relatedProductsForArticle(post, await loadProducts(productCategory)) : [];
    const abstract = directAnswer(post.content) ?? undefined;
    const faq = articleFaqSchema(post.content);
    const blogPath = `/blog/${encodeURIComponent(post.slug)}`;
    const image = blogImage(post);
    const description = metaDescription(cleanText(post.excerpt, articlePlainText(post.content)));
    const searchMeta = buildArticleSeoMeta(post);
    const published = articleDatePublished(post);
    return {
      page: { kind: "blog-post", post, related, products },
      meta: {
        title: searchMeta.title,
        description: searchMeta.description,
        indexableLocales: indexableLocalesForEntity("blog_post", sourceFields, translations),
        canonicalPath: blogPath,
        image,
        ogType: "article",
        jsonLd: [
          {
            "@context": "https://schema.org",
            "@type": "Article",
            headline: post.title,
            description,
            image,
            author: articleAuthorEntity(post.author),
            publisher: {
              "@type": "Organization",
              name: AQUAVO_ENTITY.brandName,
              logo: { "@type": "ImageObject", url: AQUAVO_ENTITY.logoUrl },
            },
            datePublished: published,
            wordCount: articleWordCount(post.content) || undefined,
            articleSection: post.category || undefined,
            // The visible "الجواب باختصار" passage, verbatim.
            abstract,
            inLanguage: "ar-IQ",
            mainEntityOfPage: { "@type": "WebPage", "@id": `${AQUAVO_BASE_URL}${blogPath}` },
            isPartOf: { "@id": `${AQUAVO_BASE_URL}/#website` },
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "الرئيسية", item: AQUAVO_BASE_URL },
              { "@type": "ListItem", position: 2, name: "المدونة", item: `${AQUAVO_BASE_URL}/blog` },
              { "@type": "ListItem", position: 3, name: post.title, item: `${AQUAVO_BASE_URL}${blogPath}` },
            ],
          },
          // Only the question headings the body already shows. See shared/article-faq.ts.
          ...(faq ? [faq] : []),
        ],
      },
      status: 200,
    };
  }

  if (pathname === "/faq") {
    return {
      page: { kind: "faq" },
      meta: {
        title: "الأسئلة الشائعة | AQUAVO",
        description: "إجابات مباشرة عن الشحن والدفع والدعم واختيار معدات أحواض الزينة.",
        canonicalPath: "/faq",
        jsonLd: [buildFaqStructuredData(SEO_FAQ_ITEMS), breadcrumbSchema("الأسئلة الشائعة", "/faq")],
      },
      status: 200,
    };
  }

  if (pathname === "/about") {
    return {
      page: { kind: "about", prerendered: PRERENDERED_PAGES["/about"] },
      meta: {
        title: "عن AQUAVO | متجر أحواض الزينة في العراق",
        description: "AQUAVO متجر إلكتروني عراقي لمعدات ومستلزمات أحواض الزينة، يعمل عبر الموقع وواتساب ولا يبيع كائنات حية.",
        canonicalPath: "/about",
        jsonLd: webPageSchema("عن AQUAVO", "هوية AQUAVO وخدمات المتجر الإلكتروني في العراق.", "/about"),
      },
      status: 200,
    };
  }

  if (pathname === "/community-gallery") {
    const copy = STATIC_COPY[pathname];
    return {
      page: { kind: "community-gallery", heading: copy.heading, summary: copy.summary },
      meta: {
        title: `${copy.heading} | AQUAVO`,
        description: copy.summary,
        canonicalPath: pathname,
        jsonLd: [
          webPageSchema(copy.heading, copy.summary, pathname),
          breadcrumbSchema(copy.heading, pathname),
        ].flat(),
      },
      status: 200,
    };
  }

  if (pathname === "/journey") {
    const copy = STATIC_COPY[pathname];
    return {
      page: { kind: "journey", heading: copy.heading, summary: copy.summary },
      meta: {
        title: `${copy.heading} | AQUAVO`,
        description: copy.summary,
        canonicalPath: pathname,
        jsonLd: [
          webPageSchema(copy.heading, copy.summary, pathname),
          breadcrumbSchema(copy.heading, pathname),
        ].flat(),
      },
      status: 200,
    };
  }

  if (pathname === "/deals") {
    const copy = STATIC_COPY[pathname];
    // Nothing on sale must not become "0 offers": fall through to the summary.
    let deals: SeoPreviewProduct[] = [];
    try {
      deals = await loadDealProducts();
    } catch {
      deals = [];
    }
    if (deals.length > 0) {
      return {
        page: { kind: "deals", products: deals, heading: copy.heading, summary: copy.summary },
        meta: {
          title: `${copy.heading} | AQUAVO`,
          description: copy.summary,
          canonicalPath: pathname,
          jsonLd: [
            webPageSchema(copy.heading, copy.summary, pathname),
            breadcrumbSchema(copy.heading, pathname),
          ].flat(),
        },
        status: 200,
      };
    }
  }

  if (pathname === "/fish-encyclopedia") {
    const copy = STATIC_COPY[pathname];
    // A failed or empty read must not turn into "0 species": fall through to the
    // summary, which is thin but true. server/__tests__/fish-encyclopedia-crawler
    // pins both directions.
    let species: SeoPreviewFish[] = [];
    try {
      species = await loadFishSpecies();
    } catch {
      species = [];
    }
    if (species.length > 0) {
      return {
        page: { kind: "fish-encyclopedia", species, heading: copy.heading, summary: copy.summary },
        meta: {
          title: `${copy.heading} | AQUAVO`,
          description: copy.summary,
          canonicalPath: pathname,
          jsonLd: [
            webPageSchema(copy.heading, copy.summary, pathname),
            breadcrumbSchema(copy.heading, pathname),
          ].flat(),
        },
        status: 200,
      };
    }
  }

  const copy = STATIC_COPY[pathname];
  if (copy) {
    return {
      page: { kind: "static", path: pathname, ...copy, prerendered: PRERENDERED_PAGES[pathname] },
      meta: {
        title: `${copy.heading} | AQUAVO`,
        description: copy.summary,
        canonicalPath: pathname,
        // The picture WhatsApp and Instagram show when the link is sent to a customer.
        image: pathname === "/designs" ? `${AQUAVO_BASE_URL}/images/designs/og.jpg` : undefined,
        jsonLd: webPageSchema(copy.heading, copy.summary, pathname),
      },
      status: 200,
    };
  }

  return null;
}

function isProductionRequest(req: VercelRequest): boolean {
  const hostHeader = Array.isArray(req.headers.host) ? req.headers.host[0] : req.headers.host;
  const host = (hostHeader || "").split(":")[0].toLowerCase();
  return process.env.VERCEL_ENV === "production" || host === "www.aquavoiq.com" || host === "aquavoiq.com";
}

function robotsValue(indexable: boolean, status: number, pathname: string): string {
  if (status === 404) return "noindex, follow";
  if (!indexable || isNoindexPath(pathname)) return "noindex, nofollow, noarchive";
  return "index, follow, max-image-preview:large";
}

function injectDocument(template: string, meta: Meta, shell: string, robots: string): string {
  const canonical = meta.canonicalPath ? `${AQUAVO_BASE_URL}${meta.canonicalPath}` : undefined;
  const rawJsonLd = meta.notFound || !meta.jsonLd ? [] : Array.isArray(meta.jsonLd) ? meta.jsonLd : [meta.jsonLd];
  // Every route that references #organization or #website now also defines
  // them. A 404 stays bare on purpose: it describes no page and no business.
  const jsonLdItems = rawJsonLd.length > 0 ? withSiteEntities(rawJsonLd) : rawJsonLd;
  const jsonLd = jsonLdItems.map((item) => `<script type="application/ld+json">${safeJson(item)}</script>`).join("\n  ");
  const sourceImage = meta.image || AQUAVO_ENTITY.logoUrl;
  const socialImage: ReturnType<typeof buildProductSocialImage> = meta.ogType === "product"
    ? buildProductSocialImage(sourceImage)
    : { url: sourceImage };

  let html = template
    .replace(/__META_TITLE__/g, escapeHtml(meta.title))
    .replace(/__META_DESCRIPTION__/g, escapeHtml(meta.description))
    .replace(/__META_KEYWORDS__/g, DEFAULT_KEYWORDS)
    .replace(/__META_URL__/g, escapeHtml(canonical || AQUAVO_BASE_URL))
    .replace(/__META_IMAGE__/g, escapeHtml(socialImage.url))
    .replace(/__META_OG_TYPE__/g, meta.ogType || "website")
    .replace(/<!--__JSON_LD__-->/g, jsonLd)
    .replace(/__JSON_LD__/g, jsonLd);

  if (meta.ogType === "product") {
    html = html.replace(/\s*<meta\b[^>]*\bproperty=["']og:image:(?:secure_url|type|width|height)["'][^>]*>/gi, "");
    if (socialImage.type && socialImage.width && socialImage.height) {
      html = html.replace(/<meta\b[^>]*\bproperty=["']og:image["'][^>]*>/i, (tag) => `${tag}
  <meta property="og:image:secure_url" content="${escapeHtml(socialImage.url)}">
  <meta property="og:image:type" content="${socialImage.type}">
  <meta property="og:image:width" content="${socialImage.width}">
  <meta property="og:image:height" content="${socialImage.height}">`);
    }
  }

  if (/<meta\b[^>]*\bname=["']robots["'][^>]*>/i.test(html)) {
    html = html.replace(/<meta\b[^>]*\bname=["']robots["'][^>]*>/i, `<meta name="robots" content="${robots}">`);
  } else {
    html = html.replace("</head>", `  <meta name="robots" content="${robots}">\n</head>`);
  }

  if (!canonical || meta.notFound) {
    html = html
      .replace(/\s*<link\b[^>]*\brel=["']canonical["'][^>]*>/gi, "")
      .replace(/\s*<meta\b[^>]*\bproperty=["']og:url["'][^>]*>/gi, "");
  }
  if (meta.notFound) {
    html = html
      .replace(/\s*<meta\b[^>]*\bproperty=["']og:[^"']+["'][^>]*>/gi, "")
      .replace(/\s*<meta\b[^>]*\bname=["']twitter:[^"']+["'][^>]*>/gi, "");
  }

  const root = /<div\s+id=["']root["']([^>]*)><\/div>/i;
  if (!root.test(html)) throw new Error("Client root outlet missing");
  return html.replace(
    root,
    `<div id="seo-root" data-aq-server-rendered="semantic-v3">${shell}</div><div id="root"$1></div>`,
  );
}

/**
 * The `Accept: text/markdown` representation of a page.
 *
 * This exists for LLM fetchers, and it used to be strictly worse than the HTML
 * it stands in for: a product's markdown carried availability and category but
 * **no price**, `/faq` returned a title and one line with none of its six
 * questions, and articles returned no article. An agent that preferred this
 * representation got less than one that ignored it.
 *
 * Every fact below is read from the same page object the HTML shell renders,
 * through the same helpers (`formatPrice`, `productStockLabel`, `articlePlainText`),
 * so the two cannot state different prices or a different stock status. There
 * is nothing here that is not also on the page.
 */
function markdown(page: SeoPreviewPage, meta: Meta, shippingFee: number = AQUAVO_ENTITY.deliveryFee): string {
  const heading = page.kind === "blog-post" ? page.post.title : meta.title;
  const lines = [`# ${heading}`, "", meta.description, ""];
  if (meta.canonicalPath) lines.push(`Canonical: ${AQUAVO_BASE_URL}${meta.canonicalPath}`, "");

  const productUrl = (slug: string) => `${AQUAVO_BASE_URL}/products/${encodeURIComponent(slug)}`;

  if (page.kind === "home" || page.kind === "products") {
    // Price and availability inline, so a listing is usable without following
    // every link.
    for (const product of page.products) {
      const stock = productStockLabel(product);
      lines.push(`- [${product.name}](${productUrl(product.slug)}) — ${formatPrice(product)} — ${stock}`);
    }
  } else if (page.kind === "product") {
    const product = page.product;
    const category = canonicalProductCategory(product.category);
    lines.push("## المواصفات", "");
    lines.push(`- السعر: ${formatPrice(product)}`);
    lines.push(`- التوفر: ${productStockLabel(product)}`);
    if (product.brand) lines.push(`- العلامة: ${product.brand}`);
    if (category) lines.push(`- الفئة: ${category}`);
    lines.push(`- التوصيل: ${formatMoney(shippingFee, AQUAVO_ENTITY.currency)} لكل العراق`);

    const variants = getActiveVariants(product);
    if (variants.length > 0) {
      lines.push("", "## الخيارات المتاحة", "");
      for (const variant of variants) {
        const amount = getProductPriceDisplay(product, variant).price;
        const price = amount === null ? "السعر غير منشور حالياً" : formatMoney(amount, product.currency || AQUAVO_ENTITY.currency);
        const stock = isProductComingSoon(product) ? "قريبًا" : (numberValue(variant.stock) ?? 0) > 0 ? "متوفر" : "غير متوفر حالياً";
        lines.push(`- ${variant.label}: ${price} — ${stock}`);
      }
    }

    // The full description, not the ~155-character meta snippet above it.
    const description = cleanText(product.description, "");
    if (description) lines.push("", "## الوصف", "", description);

    // The reviews behind the aggregateRating the Product schema publishes.
    // The HTML shell renders these; the markdown dropped them, so an agent
    // that preferred this representation saw a rating with nothing behind it.
    const reviews = page.reviews ?? [];
    if (reviews.length > 0) {
      lines.push("", "## آراء الزبائن", "");
      for (const review of reviews) {
        const rating = numberValue(review.rating);
        const parts = [review.author || "عميل"];
        if (rating !== null) parts.push(`${rating} من 5`);
        const written = isoDay(review.createdAt);
        if (written) parts.push(written);
        lines.push(`- ${parts.join(" · ")}`);
        if (review.title) lines.push(`  - ${cleanText(review.title, "")}`);
        const comment = cleanText(review.comment, "");
        if (comment) lines.push(`  - ${comment}`);
      }
    }

    if (page.related.length > 0) {
      lines.push("", "## منتجات مرتبطة", "");
      for (const related of page.related.slice(0, 6)) {
        lines.push(`- [${related.name}](${productUrl(related.slug)})`);
      }
    }
  } else if (page.kind === "faq") {
    lines.push("## الأسئلة الشائعة", "");
    for (const [question, answer] of SEO_FAQ_ITEMS) {
      lines.push(`### ${question}`, "", answer, "");
    }
  } else if (page.kind === "blog-post") {
    const post = page.post;
    const meta2: string[] = [];
    if (post.author) meta2.push(`الكاتب: ${authorBylineText(post.author)}`);
    if (post.category) meta2.push(`القسم: ${post.category}`);
    // Derived from the article, matching the HTML and the schema wordCount,
    // rather than the overstated blog_posts.read_time column.
    const readTime = articleReadingTimeLabel(post.content);
    if (readTime) meta2.push(readTime);
    // The publication date, validated against the row's own creation. No
    // update date: updated_at records maintenance writes, not rewrites, so
    // stating one would invent a revision. See shared/article-dates.ts.
    const publishedDay = isoDay(articleDatePublished(post));
    if (publishedDay) meta2.push(`تاريخ النشر: ${publishedDay}`);
    if (meta2.length > 0) lines.push(meta2.join(" · "), "");
    const body = articlePlainText(post.content);
    if (body) lines.push(body, "");
    if (page.related.length > 0) {
      lines.push("## مقالات ذات صلة", "");
      for (const related of page.related.slice(0, 6)) {
        lines.push(`- [${related.title}](${AQUAVO_BASE_URL}/blog/${encodeURIComponent(related.slug)})`);
      }
    }
  } else if (page.kind === "blog-index") {
    lines.push("## المقالات", "");
    for (const post of page.posts) {
      const excerpt = cleanText(post.excerpt, "");
      const suffix = excerpt ? ` — ${excerpt}` : "";
      lines.push(`- [${post.title}](${AQUAVO_BASE_URL}/blog/${encodeURIComponent(post.slug)})${suffix}`);
    }
  } else if (page.kind === "about") {
    lines.push(
      `AQUAVO، المشغّل قانونياً باسم ${AQUAVO_ENTITY.legalName}، متجر إلكتروني عراقي متخصص في معدات ومستلزمات أحواض الزينة.`,
      "",
      "العمل بالكامل عبر الموقع وواتساب، ولا يوجد محل لاستقبال الزبائن حالياً. AQUAVO لا يبيع أسماكاً أو كائنات أو نباتات حية، لكنه يوفرها عند الطلب من مصادر موثوقة.",
      "",
      "التوصيل متاح لكل العراق، وتظهر رسومه الحالية قبل تأكيد الطلب، والدعم متوفر 24/7.",
    );
  } else if (page.kind === "static") {
    for (const paragraph of page.paragraphs ?? []) lines.push(paragraph, "");
  }

  return lines.join("\n");
}

function setResponseHeaders(res: VercelResponse, robots: string, mode: string): void {
  res.setHeader("X-Robots-Tag", robots);
  res.setHeader("X-AQUAVO-SSR-Mode", mode);
  res.setHeader("Vary", "Accept");
}

function semanticCacheControl(production: boolean, pathname: string): string {
  if (!production) return "private, no-store";
  if (pathname === "/products" || pathname.startsWith("/products/")) {
    return "private, no-store, max-age=0";
  }
  return "public, s-maxage=300, stale-while-revalidate=3600";
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (passwordRecoveryLocale(req.url || "/")) {
    await Promise.resolve(originalSsrHandler(req, res));
    return;
  }
  const production = isProductionRequest(req);
  const requestUrl = new URL(req.url || "/", AQUAVO_BASE_URL);
  const requestPath = requestUrl.pathname.replace(/\/+$/, "") || "/";
  const { locale, path: pathname } = splitLocaleFromPath(requestPath);
  const acceptsMarkdown = (req.headers.accept || "").toLowerCase().includes("text/markdown");

  res.setHeader("Content-Language", LOCALES[locale].languageTag);

  try {
    const rawCategory = requestUrl.searchParams.get("category") || undefined;
    const canonicalCategory = canonicalProductCategory(rawCategory);
    // hreflang alternates name a listing by its canonical query only: a tracking
    // parameter on the request must not be echoed into the alternates.
    const hreflangSearch = pathname === "/products" && canonicalCategory ? `?category=${encodeURIComponent(canonicalCategory)}` : "";

    // Released static locale pages are rendered semantically in their own
    // language. This runs before the Arabic-only guide/product special cases.
    const localizedStatic = await localizedStaticPage(locale, pathname, rawCategory);
    if (localizedStatic) {
      if (pathname === "/products" && rawCategory && canonicalCategory && rawCategory !== canonicalCategory) {
        const destination = localizePath(`/products?category=${encodeURIComponent(canonicalCategory)}`, locale);
        res.setHeader("Cache-Control", "public, max-age=3600");
        res.status(308).setHeader("Location", destination).end();
        return;
      }

      const robots = robotsValue(production, localizedStatic.status, pathname);
      setResponseHeaders(res, robots, "semantic-v3");
      res.setHeader("Cache-Control", semanticCacheControl(production, pathname));

      if (acceptsMarkdown) {
        res.status(200).setHeader("Content-Type", "text/markdown; charset=utf-8");
        res.send(markdown(localizedStatic.page, localizedStatic.meta));
        return;
      }

      let html = injectDocument(
        HTML_TEMPLATE,
        localizedStatic.meta,
        renderSeoPreviewShell(localizedStatic.page, locale),
        robots,
      );
      html = applyLocaleToHtml(
        html,
        locale,
        pathname,
        hreflangSearch,
        { indexable: robots.startsWith("index") },
      );
      res.status(200).setHeader("Content-Type", "text/html; charset=utf-8").send(html);
      return;
    }

    // Dynamic/non-indexable locale routes are handled by the stable SSR path,
    // which already loads product/blog translations and enforces the rule that
    // machine or outdated translations stay noindex. Never turn them into a
    // semantic 404 just because the URL has a language prefix.
    if (locale !== DEFAULT_LOCALE) {
      // The stable handler can restrict an unreviewed translation. Starting
      // every production request with noindex would also block reviewed pages
      // because successful stable responses deliberately retain this header.
      setResponseHeaders(res, robotsValue(production, 200, pathname), "localized-delegate-v3");
      await Promise.resolve(originalSsrHandler(req, res));
      return;
    }

    if (pathname === "/guides") {
      const robots = robotsValue(production, 200, pathname);
      setResponseHeaders(res, robots, "guide-index-v3");
      res.setHeader("Cache-Control", production ? "public, s-maxage=3600, stale-while-revalidate=86400" : "private, no-store");
      res.status(200).setHeader("Content-Type", acceptsMarkdown ? "text/markdown; charset=utf-8" : "text/html; charset=utf-8");
      res.send(acceptsMarkdown
        ? renderCanonicalGuidesIndexMarkdown(AQUAVO_BASE_URL)
        : renderCanonicalGuidesIndexHtml(AQUAVO_BASE_URL, AQUAVO_ENTITY.logoUrl));
      return;
    }

    if (pathname.startsWith("/guides/")) {
      const canonicalPath = canonicalGuidePath(pathname);
      const resolvedGuide = resolveGuidePage(pathname);
      if (!resolvedGuide) {
        const robots = robotsValue(production, 404, pathname);
        setResponseHeaders(res, robots, "guide-404-v3");
        const notFound: ResolvedPage = {
          page: { kind: "not-found", path: pathname },
          meta: { title: "الدليل غير موجود | AQUAVO", description: "الدليل المطلوب غير موجود أو تم نقل رابطه.", notFound: true },
          status: 404,
        };
        const html = injectDocument(HTML_TEMPLATE, notFound.meta, renderSeoPreviewShell(notFound.page), robots);
        res.status(404).setHeader("Content-Type", "text/html; charset=utf-8").send(html);
        return;
      }
      if (canonicalPath !== pathname) {
        res.setHeader("Cache-Control", "public, max-age=3600");
        res.status(308).setHeader("Location", canonicalPath).end();
        return;
      }
      const robots = robotsValue(production, 200, pathname);
      setResponseHeaders(res, robots, "guide-content-v3");
      // Same three products the browser path shows under this guide. A guide
      // never needed the database before; if it is unreachable the guide
      // still renders in full, just without the block.
      const guideCategory = productCategoryForGuide(resolvedGuide.canonicalPath);
      let guideProducts: GuideProduct[] = [];
      if (guideCategory) {
        try {
          guideProducts = guideProductsFromRows(
            productsAppropriateForGuide(resolvedGuide.canonicalPath, await loadProducts(guideCategory)),
          );
        } catch (err) {
          console.error("[semantic-v3] guide products unavailable", err instanceof Error ? err.message : err);
        }
      }
      res.setHeader("Cache-Control", production ? "public, s-maxage=3600, stale-while-revalidate=86400" : "private, no-store");
      res.status(200).setHeader("Content-Type", acceptsMarkdown ? "text/markdown; charset=utf-8" : "text/html; charset=utf-8");
      res.send(acceptsMarkdown
        ? renderCanonicalGuideMarkdown(resolvedGuide.canonicalPath, resolvedGuide.page, AQUAVO_BASE_URL, guideProducts)
        : renderCanonicalGuideHtml(resolvedGuide.canonicalPath, resolvedGuide.page, AQUAVO_BASE_URL, AQUAVO_ENTITY.logoUrl, guideProducts));
      return;
    }

    // One spelling per listing. An alias (?category=heaters) and a differently
    // encoded query (the "+" that URLSearchParams.toString() produced in guide
    // links) both reached Google as separate URLs; URL Inspection showed the
    // "+" variant crawled and unindexed next to its canonical.
    if (pathname === "/products" && rawCategory && canonicalCategory) {
      const canonicalSearch = `?category=${encodeURIComponent(canonicalCategory)}`;
      const onlyCategory = [...requestUrl.searchParams.keys()].every((key) => key === "category");
      if (rawCategory !== canonicalCategory || (onlyCategory && requestUrl.search !== canonicalSearch)) {
        res.setHeader("Cache-Control", "public, max-age=3600");
        res.status(308).setHeader("Location", `/products${canonicalSearch}`).end();
        return;
      }
    }

    const resolved = await resolvePage(pathname, rawCategory);
    if (!resolved) {
      if (!isKnownSitePath(pathname)) {
        const notFound: ResolvedPage = {
          page: { kind: "not-found", path: pathname },
          meta: { title: "الصفحة غير موجودة | AQUAVO", description: "الرابط المطلوب غير موجود أو تم نقله.", notFound: true },
          status: 404,
        };
        const robots = robotsValue(production, 404, pathname);
        setResponseHeaders(res, robots, "semantic-404-v3");
        const html = injectDocument(HTML_TEMPLATE, notFound.meta, renderSeoPreviewShell(notFound.page), robots);
        res.status(404).setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", production ? "public, s-maxage=60" : "private, no-store");
        res.send(html);
        return;
      }

      const delegatedRobots = robotsValue(
        production && (PUBLIC_INDEXABLE_PATHS as readonly string[]).includes(pathname),
        200,
        pathname,
      );
      setResponseHeaders(res, delegatedRobots, "stable-delegate-v3");
      await Promise.resolve(originalSsrHandler(req, res));
      return;
    }

    const staticSearch = resolved.status === 200 ? getStaticSearchMeta(locale, pathname, rawCategory) : undefined;
    if (staticSearch) resolved.meta = { ...resolved.meta, ...staticSearch };

    const robots = robotsValue(production, resolved.status, pathname);
    setResponseHeaders(res, robots, "semantic-v3");
    res.setHeader("Cache-Control", semanticCacheControl(production, pathname));

    if (acceptsMarkdown) {
      res.status(resolved.status).setHeader("Content-Type", "text/markdown; charset=utf-8");
      res.send(markdown(resolved.page, resolved.meta, resolved.shippingFee));
      return;
    }

    // Arabic pages carry the hreflang set too. Until 2026-09-23 only the
    // localized branch above passed through applyLocaleToHtml, so Googlebot
    // (which is routed here, unlike a browser) never saw the English and
    // Kurdish alternates on any Arabic page: not the home, not a product, not
    // a listing. The set has to be on every version to be reciprocal.
    const html = applyLocaleToHtml(
      injectDocument(HTML_TEMPLATE, resolved.meta, renderSeoPreviewShell(resolved.page), robots),
      locale,
      pathname,
      hreflangSearch,
      { indexable: robots.startsWith("index"), indexableLocales: resolved.meta.indexableLocales },
    );
    res.status(resolved.status).setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(html);
  } catch (error) {
    console.error("[semantic-v3] falling back to stable handler", error);
    const fallbackRobots = robotsValue(false, 200, pathname);
    setResponseHeaders(res, fallbackRobots, "stable-fallback-v3");
    res.setHeader("X-AQUAVO-SSR-Fallback", "1");
    await Promise.resolve(originalSsrHandler(req, res));
  }
}
