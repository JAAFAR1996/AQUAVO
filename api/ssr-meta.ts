import "../server/suppress.js";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";
import { HTML_TEMPLATE } from "./_html-template.js";
import { GUIDE_CONTENT_PAGES, renderGuidesIndexHtml, renderGuidesIndexMarkdown } from "./_guides-content.js";
import { guideProductsFromRows, renderCanonicalGuideHtml, renderCanonicalGuideMarkdown, resolveGuidePage } from "./_canonical-guides.js";
import type { GuideProduct } from "./_guides-content.js";
import { approvedProductSlugsForGuide, productCategoryForGuide, productsAppropriateForGuide } from "../shared/guide-links.js";
import { SPA_GUIDE_PAGES } from "./_guides-content-spa.js";
import { HOME_HERO_HTML } from "./_home-hero-html.js";
import { HOME_SHELL_HTML } from "./_home-shell-html.js";
import { injectHomeStyles } from "./_home-styles.js";
import { getSeoMetaOverride } from "./_seo-content.js";
import { AQUAVO_FAQ_ITEMS } from "../shared/faq-content.js";
import { toPublicProduct, toPublicVariant } from "../shared/public-product.js";
import { buildProductSeoMeta } from "../shared/product-seo.js";
import { buildProductSocialImage } from "../shared/social-image.js";
import { buildArticleSeoMeta } from "../shared/article-seo.js";
export { buildProductMetaTitle, buildProductMetaDescription } from "../shared/product-seo.js";
import { buildEntityStructuredData, buildProductStructuredData, withSiteEntities } from "./_seo-structured-data.js";
import { isKnownSitePath } from "../shared/site-routes.js";
import { AQUAVO_ENTITY, AQUAVO_PRODUCT_CATEGORIES, canonicalProductCategory, canonicalUrlFor, categoryProductsPath, isNoindexPath, productListingSeo } from "../shared/seo-contract.js";
import { categoryContent } from "../shared/category-content.js";
import { categoryFaqSchema, categorySearch } from "../shared/category-search.js";
import { displayAuthorName } from "../shared/author-name.js";
import { articleWordCount } from "../shared/article-reading.js";
import { directAnswer } from "../shared/article-answer.js";
import { articleFaqSchema } from "../shared/article-faq.js";
import { articleDatePublished } from "../shared/article-dates.js";
import { articleAuthorEntity } from "../shared/editorial-author.js";
import { DEFAULT_LOCALE, LOCALES, splitLocaleFromPath, localizePath, type Locale } from "../shared/i18n/locales.js";
import { isLocaleReleased } from "../shared/i18n/release.js";
import {
  applyBlogPostTranslation,
  applyProductTranslation,
  blogPostSourceFields,
  coverageOf,
  isIndexableCoverage,
  productSourceFields,
  sourceHash,
  type BlogPostTranslationData,
  type ProductTranslationData,
} from "../shared/i18n/content.js";
import { indexableLocalesForEntity } from "../shared/i18n/indexability.js";
import { loadEntityTranslationRecords } from "./_translation-records.js";
import { applyLocaleToHtml, SHELL_META } from "./_locale-meta.js";
import { getLocalizedStaticMeta } from "./_static-meta-i18n.js";
import { getStaticSearchMeta } from "./_static-search-meta.js";
import { guideExistsIn, guideSearchMeta } from "../shared/guide-search-meta.js";
import { isPageTranslated } from "./_page-i18n.js";
import { PASSWORD_RECOVERY_HEADERS, passwordRecoveryLocale, renderPasswordRecoveryHtml, renderPasswordRecoveryMarkdown } from "../server/utils/password-recovery-page.js";

// ─── DB Setup (lightweight, no Drizzle overhead) ────────────────────────────
neonConfig.webSocketConstructor = ws;
let pool: Pool | null = null;
function getPool(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) pool = new Pool({ connectionString: process.env.DATABASE_URL });
  return pool;
}

async function loadShippingFee(): Promise<number> {
  const db = getPool();
  if (!db) return AQUAVO_ENTITY.deliveryFee;
  try {
    const { rows } = await db.query(
      `SELECT value FROM settings WHERE key='shipping_fee' LIMIT 1`,
    );
    const value = Number(rows[0]?.value ?? AQUAVO_ENTITY.deliveryFee);
    return Number.isFinite(value) && value > 0 ? value : AQUAVO_ENTITY.deliveryFee;
  } catch (err) {
    console.error("SSR meta: shipping setting query error", err);
    return AQUAVO_ENTITY.deliveryFee;
  }
}

// ─── HTML template (imported from build-generated file) ─────────────────────
function getTemplate(): string {
  return HTML_TEMPLATE;
}

// ─── Constants ──────────────────────────────────────────────────────────────
const BASE = "https://www.aquavoiq.com";
const DEFAULT_IMAGE = `${BASE}/brand/aquavo-v2-horizontal.png`;
const DEFAULT_TITLE = "AQUAVO — مستلزمات أحواض الزينة في العراق | فلاتر، سخانات، أغذية";
const DEFAULT_DESC = "AQUAVO متجر عراقي لمعدات ومستلزمات أحواض الزينة: فلاتر، سخانات، أغذية، ديكور ومعالجات مياه، مع توصيل لكل العراق ودفع عند الاستلام أو إلكترونياً.";
const DEFAULT_KEYWORDS = "مستلزمات احواض الزينة العراق، فلاتر احواض بغداد، سخانات احواض، معدات الحوض YEE العراق، احواض زجاجية العراق، علاجات مياه احواض، اغذية احواض الزينة، توصيل العراق";

// ─── Static page metadata ───────────────────────────────────────────────────
export interface PageMeta {
  title: string;
  description: string;
  keywords?: string;
  ogType?: string;
  ogTitle?: string;
  jsonLd?: object | object[];
  notFound?: boolean;
  noIndex?: boolean;
  /** Released, reviewed, current translations eligible for this document's alternates. */
  indexableLocales?: readonly Locale[];
  /**
   * The product this page is about, already reduced to its public shape, for
   * the client to hydrate from instead of re-fetching what the server just
   * read. Exactly what `GET /api/products/:slug` returns — same
   * `toPublicProduct` boundary, so it can carry no cost fields.
   */
  embeddedProduct?: EmbeddedProduct;
  /** Non-Arabic locale requested but no translation exists: page is served in Arabic and kept out of the index. */
  translationMissing?: boolean;
  /**
   * Non-Arabic locale served from a translation that is machine output or
   * outdated against the Arabic source. The copy is shown but the URL stays
   * noindex until an editor marks it reviewed (rule: presence of a record is
   * not completeness).
   */
  translationUnreviewed?: boolean;
}

/**
 * A product payload embedded in the HTML, stamped with the moment the server
 * built it.
 *
 * `renderedAt` is the whole safety mechanism: the client hands it to TanStack
 * Query as `initialDataUpdatedAt`, so the payload ages like any other cached
 * query. If this HTML is ever served from an edge cache, the data is treated
 * as exactly as old as it really is and refetched once past `staleTime` —
 * a visitor never sees a price that is stale without the client knowing it.
 */
export interface EmbeddedProduct {
  slug: string;
  renderedAt: number;
  product: Record<string, unknown>;
}

/** The id of the <script type="application/json"> block carrying the above. */
export const EMBEDDED_PRODUCT_SCRIPT_ID = "__AQUAVO_PRODUCT__";

// The eleven real listings at their one canonical URL each. This list used
// to point at English aliases (?category=heaters) and at "starter-kits",
// which is not a category, so /products told Google about eleven URLs of
// which none was a listing's canonical and one was a 404.
const PRODUCT_CATEGORY_ITEMS = AQUAVO_PRODUCT_CATEGORIES.map((category, index) => ({
  "@type": "ListItem",
  position: index + 1,
  name: categorySearch(category)?.heading ?? category,
  url: `${BASE}${categoryProductsPath(category)}`,
}));

const STATIC_PAGES: Record<string, PageMeta> = {
  "/": {
    title: "متجر مستلزمات أحواض الزينة في العراق | AQUAVO",
    ogTitle: "AQUAVO Iraq — متجر مستلزمات أحواض الزينة",
    description: "AQUAVO متجر إلكتروني عراقي متخصص في معدات ومستلزمات أحواض الزينة والمياه العذبة: فلاتر، سخانات، أغذية، إضاءة، ديكور ومعالجة مياه، مع توصيل لجميع محافظات العراق.",
    keywords: "متجر احواض سمك العراق، مستلزمات احواض السمك العراق، معدات احواض السمك، فلاتر احواض بغداد، سخانات احواض، اغذية اسماك زينة، اكوافوا، AQUAVO Iraq",
    ogType: "website",
    // One canonical entity graph for browsers, crawlers and product pages.
    // Keeping this in the shared builder prevents the homepage from drifting
    // into physical-store claims or retired SearchAction markup.
    jsonLd: buildEntityStructuredData({ includeMerchantPolicies: true }),
  },
  "/products": {
    title: "مستلزمات أحواض الزينة في العراق — فلاتر، سخانات، أغذية | AQUAVO",
    description: "تسوق جميع مستلزمات أحواض الزينة في العراق: فلاتر، سخانات، أغذية، علاجات، إضاءة LED، ديكورات وأكثر. ماركة YEE وغيرها. أسعار منافسة وتوصيل لكل المحافظات.",
    keywords: "مستلزمات احواض الزينة العراق، فلاتر احواض بغداد، سخانات احواض، اغذية احواض، معدات YEE العراق، احواض زجاجية، علاجات مياه",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: "جميع مستلزمات أحواض الزينة",
        description: "تصفح جميع مستلزمات أحواض الزينة في العراق",
        url: `${BASE}/products`,
        inLanguage: "ar",
        isPartOf: { "@id": `${BASE}/#website` },
      },
      {
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: "فئات منتجات AQUAVO",
        description: "جميع فئات مستلزمات أحواض الزينة المتوفرة في العراق",
        url: `${BASE}/products`,
        numberOfItems: PRODUCT_CATEGORY_ITEMS.length,
        itemListElement: PRODUCT_CATEGORY_ITEMS,
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "الرئيسية", item: BASE },
          { "@type": "ListItem", position: 2, name: "المنتجات", item: `${BASE}/products` },
        ],
      },
    ],
  },
  "/deals": {
    title: "عروض وتخفيضات مستلزمات أحواض الزينة في العراق | AQUAVO",
    description: "تابع عروض AQUAVO على معدات ومستلزمات أحواض الزينة المتوفرة حسب المخزون، مع أسعار واضحة وتوصيل لكل العراق.",
    keywords: "عروض مستلزمات احواض العراق، تخفيضات احواض بغداد، خصومات فلاتر سخانات، عروض يومية AQUAVO",
  },
  "/blog": {
    title: "مدونة أحواض الزينة — نصائح العناية والمعدات في العراق | AQUAVO",
    description: "مقالات ونصائح متخصصة عن أحواض الزينة في العراق: العناية بالمعدات، معالجة مياه الحوض، الفلاتر والسخانات، وممارسات عملية للمبتدئين والمحترفين.",
    keywords: "نصائح احواض الزينة العراق، مدونة احواض بغداد، عناية فلاتر سخانات، معلومات احواض",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "الرئيسية", item: BASE },
        { "@type": "ListItem", position: 2, name: "المدونة", item: `${BASE}/blog` },
      ],
    },
  },
  "/fish-encyclopedia": {
    title: "موسوعة اسماك الزينة - أنواع الأسماك المتوفرة في العراق | AQUAVO",
    description: "موسوعة تعليمية لأنواع اسماك الزينة المتوفرة في العراق مع معلومات عن كل نوع: التغذية، درجة الحرارة، التوافق، والعناية.",
    keywords: "انواع اسماك زينة العراق، موسوعة اسماك بغداد، جوبي، نيون تيترا، بيتا، سيكلد، اسماك عراق",
  },
  "/journey": {
    title: "جهّز حوضك - احسب معدات حوض السمك بأربع خطوات | AQUAVO",
    description: "دخّل قياس حوضك وشنو تربي ومكانه، ونحسبلك الفلتر والسخان والتربة وكل شي يحتاجه من منتجات AQUAVO مع السعر الكامل وتضيفها للسلة بضغطة.",
    keywords: "تجهيز حوض سمك العراق، حاسبة معدات حوض، بناء حوض سمك، حوض سمك للمبتدئين بغداد، تأسيس حوض زينة",
  },
  "/calculators": {
    title: "حاسبات احواض السمك - احسب حجم الحوض والفلتر والسخان مجاناً | AQUAVO",
    description: "حاسبات ذكية مجانية لهواة اسماك الزينة في العراق: احسب حجم الحوض المناسب، قوة الفلتر المطلوبة، حجم السخان، كمية الماء، وعدد الأسماك المثالي لحوضك.",
    keywords: "حاسبة حوض سمك، حساب حجم حوض، حاسبة فلتر احواض، حاسبة سخان، حاسبة اسماك زينة، ادوات مجانية",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "حاسبات احواض السمك - AQUAVO",
      url: `${BASE}/calculators`,
      applicationCategory: "UtilityApplication",
      operatingSystem: "Web",
      offers: { "@type": "Offer", price: "0", priceCurrency: "IQD" },
      description: "حاسبات ذكية مجانية لحساب حجم الحوض وقوة الفلتر وحجم السخان وعدد الأسماك",
      inLanguage: "ar",
    },
  },
  "/fish-finder": {
    title: "البحث عن اسماك زينة مناسبة لحوضك في العراق | AQUAVO",
    description: "أداة ذكية للبحث عن اسماك الزينة المناسبة لحوضك حسب الحجم ودرجة الحرارة والتوافق. اعثر على السمكة المثالية من AQUAVO العراق.",
    keywords: "بحث اسماك زينة، اسماك مناسبة لحوضي، اختيار اسماك، توافق اسماك العراق",
  },
  "/fish-health": {
    title: "تشخيص وعلاج أمراض اسماك الزينة في العراق | AQUAVO",
    description: "شخّص أمراض اسماك الزينة واحصل على خطة علاج مناسبة. دليل شامل لأمراض الأسماك الشائعة في العراق: النقطة البيضاء، الفطريات، تعفن الزعانف وأكثر.",
    keywords: "امراض اسماك زينة العراق، علاج اسماك بغداد، تشخيص مرض سمكة، فطريات اسماك، نقطة بيضاء، تعفن زعانف",
  },
  "/beginner-guide": {
    title: "دليل المبتدئين لتربية اسماك الزينة في العراق | AQUAVO",
    description: "دليل شامل للمبتدئين في تربية اسماك الزينة في العراق. من اختيار الحوض والفلتر إلى إضافة الأسماك والعناية اليومية. كل ما تحتاجه لبدء هوايتك في بغداد.",
    keywords: "دليل مبتدئين اسماك زينة العراق، بداية هواية اسماك بغداد، نصائح اول حوض سمك، تربية اسماك للمبتدئين",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "الرئيسية", item: BASE },
          { "@type": "ListItem", position: 2, name: "دليل المبتدئين", item: `${BASE}/beginner-guide` },
        ],
      },
    ],
  },
  "/guides/filter-choice": {
    title: "كيف تختار الفلتر المناسب لحوضك في العراق | دليل AQUAVO",
    description: "دليل عملي لاختيار الفلتر المناسب لحوض اسماك الزينة في العراق. مقارنة بين الفلاتر الداخلية، الخارجية، والإسفنجية لتصل إلى تصفية مستقرة لماء حوضك.",
    keywords: "اختيار فلتر حوض، دليل فلاتر احواض زينة، فلاتر خارجية بغداد، فلاتر داخلية، تنظيف ماء الحوض",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "الرئيسية", item: BASE },
          { "@type": "ListItem", position: 2, name: "كيف تختار الفلتر", item: `${BASE}/guides/filter-choice` }
        ]
      }
    ]
  },
  "/fish-compatibility": {
    title: "توافق اسماك الزينة - أي الأسماك تعيش مع بعض | AQUAVO",
    description: "تعرف على توافق اسماك الزينة مع بعضها في العراق. دليل شامل: أي الأسماك تعيش بسلام وأيها يجب فصلها. جوبي، بيتا، سيكلد، نيون تيترا والمزيد.",
    keywords: "توافق اسماك زينة، اسماك تعيش مع بعض، خلط اسماك حوض، توافق جوبي، توافق بيتا",
  },
  "/tank-builder": {
    title: "مصمم احواض السمك - صمم حوضك المثالي اونلاين | AQUAVO",
    description: "صمم حوض اسماك الزينة المثالي خطوة بخطوة اونلاين. اختر الحجم والفلتر والسخان والديكور مع مصمم الأحواض الذكي من AQUAVO العراق.",
    keywords: "تصميم حوض سمك، مصمم احواض اونلاين، بناء حوض زينة، تجهيز حوض سمك العراق",
  },
  "/community-gallery": {
    title: "معرض أحواض اسماك الزينة - صور عملاء AQUAVO في العراق",
    description: "شاهد أجمل أحواض اسماك الزينة من عملاء AQUAVO في العراق. شارك صور حوضك وألهم هواة الأسماك الآخرين في بغداد والعراق.",
  },
  "/faq": {
    title: "أسئلة شائعة عن اسماك الزينة واحواض السمك في العراق | AQUAVO",
    description: "إجابات على أكثر الأسئلة شيوعاً حول تربية اسماك الزينة في العراق، العناية بالأحواض، التوصيل، والطلب من AQUAVO. كل ما يسأله المبتدئين والهواة.",
    keywords: "اسئلة احواض زينة، مستلزمات احواض الزينة العراق، توصيل مستلزمات احواض، AQUAVO",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        name: "الأسئلة الشائعة - AQUAVO",
        description: "إجابات شاملة على أكثر الأسئلة شيوعاً حول اسماك الزينة ومستلزمات الأحواض في العراق",
        url: `${BASE}/faq`,
        inLanguage: "ar",
        // The eleven-plus questions the /faq page actually renders, from
        // shared/faq-content.ts. This list used to be 31 hand-written
        // questions — spare parts, delivery zones and more — none of which
        // the page rendered. FAQPage schema describing Q&As a visitor cannot
        // find on the page is the mismatch Google asks you not to publish, so
        // the schema now follows the page instead of leading it.
        mainEntity: AQUAVO_FAQ_ITEMS.map((item) => ({
          "@type": "Question",
          name: item.question,
          acceptedAnswer: { "@type": "Answer", text: item.answer },
        })),
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "الرئيسية", item: BASE },
          { "@type": "ListItem", position: 2, name: "الأسئلة الشائعة", item: `${BASE}/faq` },
        ],
      },
    ],
  },
  "/shipping": {
    title: "شحن وتوصيل مستلزمات الأحواض لكل العراق | AQUAVO",
    description: "خدمة شحن وتوصيل مستلزمات الأحواض لجميع محافظات العراق، وتظهر رسوم التوصيل الحالية بوضوح قبل تأكيد الطلب.",
    keywords: "توصيل مستلزمات احواض العراق، شحن مستلزمات احواض بغداد، توصيل البصرة، توصيل اربيل",
  },
  "/terms": {
    title: "الشروط والأحكام - AQUAVO مستلزمات أحواض الزينة",
    description: "شروط وأحكام الاستخدام والشراء من متجر AQUAVO لمستلزمات احواض اسماك الزينة في العراق.",
  },
  "/privacy-policy": {
    title: "سياسة الخصوصية - AQUAVO مستلزمات أحواض الزينة",
    description: "سياسة الخصوصية وحماية بيانات العملاء في متجر AQUAVO لمستلزمات احواض اسماك الزينة.",
  },
  "/alexa-privacy": {
    title: "AQUAVO Home AI — Alexa Privacy Notice | إشعار خصوصية Alexa",
    description: "Privacy notice for the AQUAVO Home AI private Alexa Smart Home integration (single authorized household). | إشعار الخصوصية لتكامل AQUAVO Home AI الخاص مع Amazon Alexa لمنزل واحد مصرح له.",
  },
  "/return-policy": {
    title: "سياسة الإرجاع والاستبدال - AQUAVO العراق",
    description: "سياسة إرجاع واستبدال المنتجات في متجر AQUAVO. ضمان رضا العملاء وحقوق المستهلك في العراق.",
  },
  "/about": {
    title: "عن AQUAVO | متجر مستلزمات أحواض الزينة في العراق",
    description: "AQUAVO متجر إلكتروني عراقي متخصص في معدات ومستلزمات أحواض الزينة والمياه العذبة، مع توصيل لجميع محافظات العراق ومحتوى عملي للهواة.",
    keywords: "AQUAVO، أكوافو، اكوافو، متجر مستلزمات أحواض الزينة في العراق، معدات أحواض السمك",
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "AboutPage",
        "@id": `${BASE}/about#page`,
        name: "عن AQUAVO",
        description: "AQUAVO متجر إلكتروني عراقي متخصص في معدات ومستلزمات أحواض الزينة والمياه العذبة.",
        url: `${BASE}/about`,
        mainEntity: { "@id": `${BASE}/#organization` },
        isPartOf: { "@id": `${BASE}/#website` },
        inLanguage: "ar-IQ",
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "الرئيسية", item: BASE },
          { "@type": "ListItem", position: 2, name: "عن AQUAVO", item: `${BASE}/about` },
        ],
      },
    ],
  },
  "/why-aquavo": {
    title: "لماذا AQUAVO؟ | متجر مستلزمات أحواض الزينة في العراق",
    description: "تعرف على طريقة AQUAVO في عرض معدات ومستلزمات أحواض الزينة بمعلومات واضحة، مع توصيل لكل العراق ودفع عند الاستلام أو إلكترونياً.",
    keywords: "لماذا AQUAVO، متجر مستلزمات احواض العراق، مستلزمات احواض السمك، اكوافو",
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "الرئيسية", item: BASE },
        { "@type": "ListItem", position: 2, name: "لماذا AQUAVO", item: `${BASE}/why-aquavo` },
      ],
    },
  },

  // These three are in sitemap-pages.xml and were the only entries missing
  // here, so resolveMetadata's fallback handed each of them DEFAULT_TITLE —
  // which is the homepage title verbatim. Four indexed URLs therefore shared
  // one title and one description, and all four ran 63 characters, the only
  // over-length titles on the browser path. The crawler path already resolved
  // these correctly; the wording below is taken from it so the two paths agree
  // rather than inventing a third variant, and each matches the page's own H1.
  "/contact": {
    title: "تواصل مع AQUAVO | AQUAVO",
    description: "تواصل للاستفسار عن الطلبات أو اختيار معدات متوافقة مع حجم الحوض.",
    keywords: "تواصل مع AQUAVO، خدمة العملاء، استفسار طلب، دعم اسماك الزينة",
  },
  "/fish-health-diagnosis": {
    title: "مساعد تنظيم أعراض الأسماك | AQUAVO",
    description: "أداة إرشادية لتنظيم الأعراض والمعلومات قبل اتخاذ إجراء أو مراجعة مختص.",
    keywords: "اعراض اسماك الزينة، تنظيم اعراض السمك، صحة الاسماك، مساعد ارشادي",
  },
  "/fish-breeding-calculator": {
    title: "حاسبة تفريخ أسماك الزينة | AQUAVO",
    description: "أداة تعليمية لتنظيم بيانات التفريخ والمتابعة بحسب النوع والظروف المسجلة.",
    keywords: "تفريخ اسماك الزينة، حاسبة تفريخ، تكاثر الاسماك، متابعة التفريخ",
  },
};

// ─── Guide pages (educational — high AEO value) ─────────────────────────────
// Real routes are /guides/<slug> (slash). These power rich SSR meta + Article
// + BreadcrumbList JSON-LD; without them guide pages fall back to generic meta.
const GUIDE_META: Array<{ slug: string; title: string; description: string; keywords: string }> = [
  { slug: "heater-choice", title: "كيف تختار سخان الحوض المناسب وحساب الواط في العراق", description: "دليل عملي لاختيار سخان الحوض المناسب وحساب عدد الواط حسب حجم الحوض ودرجة حرارة الغرفة، مع نصائح للتثبيت الآمن والحفاظ على ثبات الحرارة.", keywords: "سخان حوض سمك، حساب واط السخان، اختيار سخان الحوض، درجة حرارة الحوض العراق" },
  { slug: "water-change-schedule", title: "جدول تغيير ماء الحوض — كل متى وكم النسبة | دليل AQUAVO", description: "تعرف على الجدول الصحيح لتغيير ماء حوض اسماك الزينة: كم نسبة الماء التي تغيرها وكل متى، وكيف تتجنب الأخطاء التي تربك توازن الحوض.", keywords: "تغيير ماء الحوض، جدول تغيير الماء، صيانة حوض السمك، نسبة تبديل الماء" },
  { slug: "feeding-table", title: "كم مرة تطعم سمك الزينة؟ جدول الكمية والتوقيت | AQUAVO", description: "اعرف شكد مرة تطعم أسماك الزينة حسب النوع والعمر وحجم الحبة، وشلون تقلل بقايا الطعام وتحافظ على جودة الماء.", keywords: "تغذية اسماك الزينة، كم مرة اطعم السمك، جدول طعام الحوض، غذاء اسماك" },
  { slug: "quarantine", title: "كيف تجهّز حوض حجر صحي للأسماك الجديدة | دليل AQUAVO", description: "دليل تجهيز حوض الحجر الصحي للأسماك الجديدة قبل إدخالها للحوض الرئيسي، لحماية بقية الأسماك من الأمراض ولتقليل الإجهاد.", keywords: "حوض حجر صحي، عزل اسماك جديدة، حماية الحوض من الامراض، quarantine اسماك" },
  { slug: "algae-control", title: "السيطرة على الطحالب ومنعها في حوض السمك | دليل AQUAVO", description: "أسباب نمو الطحالب في حوض اسماك الزينة وطرق السيطرة عليها ومنع عودتها: ضبط الإضاءة، التغذية، والصيانة الدورية.", keywords: "طحالب الحوض، التخلص من الطحالب، منع الطحالب، تنظيف زجاج الحوض" },
  { slug: "aquarium-salt", title: "متى وكيف تستخدم ملح الحوض بأمان | دليل AQUAVO", description: "متى يكون ملح الحوض مفيداً وكيف تستخدمه بالجرعة الصحيحة بأمان، ومتى يجب تجنّبه مع أنواع معينة من الأسماك أو النباتات.", keywords: "ملح الحوض، استخدام ملح اسماك، علاج بالملح، aquarium salt" },
  { slug: "white-scale", title: "إزالة ترسبات الكلس البيضاء عن زجاج الحوض | دليل AQUAVO", description: "كيف تزيل ترسبات الكلس والبقع البيضاء عن زجاج حوض السمك بأمان دون خدش الزجاج أو إيذاء الأسماك.", keywords: "ترسبات بيضاء على الحوض، كلس زجاج الحوض، تنظيف بقع الحوض، limescale" },
  { slug: "5-mistakes", title: "5 أخطاء شائعة عند المبتدئين بأحواض الزينة | دليل AQUAVO", description: "أبرز 5 أخطاء يقع بها المبتدئون عند تربية اسماك الزينة وكيف تتجنبها لحوض صحي ومستقر من البداية.", keywords: "اخطاء المبتدئين اسماك، نصائح حوض السمك، اخطاء تربية اسماك الزينة" },
  { slug: "essential-tools", title: "أدوات الحوض الأساسية لكل هاوٍ | دليل AQUAVO", description: "قائمة الأدوات الأساسية التي يحتاجها كل هاوي أحواض زينة: من شبكة الصيد وسيفون التنظيف إلى أدوات فحص الماء.", keywords: "ادوات حوض السمك، مستلزمات الحوض الاساسية، سيفون تنظيف، شبكة اسماك" },
  { slug: "filter-media", title: "كيف تختار وتصين ميديا الفلتر | دليل AQUAVO", description: "شرح أنواع ميديا الفلتر (الميكانيكية والبيولوجية والكيميائية) وكيف تختارها وتصينها للحفاظ على نقاء ماء الحوض.", keywords: "ميديا الفلتر، اسفنج الفلتر، سيراميك رينج، كربون نشط، صيانة الفلتر" },
  { slug: "fish-hiding", title: "لماذا تختبئ الأسماك وكيف تتصرف | دليل AQUAVO", description: "الأسباب وراء اختباء أسماك الزينة وكيف تميّز بين السلوك الطبيعي وعلامات الإجهاد أو المرض، وما الذي يجب فعله.", keywords: "اختباء الاسماك، سمكة تختبئ، سلوك اسماك الزينة، اجهاد الاسماك" },
  { slug: "happy-fish-signs", title: "علامات صحة وسعادة أسماك الزينة | دليل AQUAVO", description: "كيف تعرف أن أسماك الزينة بصحة جيدة: علامات السلوك واللون والشهية والتنفس التي تدل على حوض سليم.", keywords: "علامات صحة الاسماك، سمكة سليمة، سلوك سمكة سعيدة، صحة اسماك الزينة" },
  { slug: "temperature-guide", title: "درجات حرارة الماء المناسبة لأسماك الزينة | دليل AQUAVO", description: "نطاقات درجة حرارة الماء المناسبة لأسماك الزينة الاستوائية والذهبية، وكيف تحافظ على ثبات الحرارة في حوضك.", keywords: "درجة حرارة الحوض، حرارة ماء اسماك الزينة، حرارة الاسماك الاستوائية" },
  { slug: "treatment-basics", title: "أساسيات علاج أمراض أسماك الزينة | دليل AQUAVO", description: "مدخل عملي لعلاج أمراض اسماك الزينة الشائعة: كيف تتعرف على المرض وتبدأ العلاج المناسب بأمان داخل الحوض.", keywords: "علاج امراض الاسماك، معالج اسماك الزينة، امراض الحوض، نقطة بيضاء" },
  { slug: "water-myths", title: "خرافات شائعة عن جودة ماء الحوض | دليل AQUAVO", description: "تفكيك أكثر الخرافات شيوعاً حول جودة ماء حوض السمك بمعلومات صحيحة تساعدك على إدارة حوضك بثقة.", keywords: "خرافات ماء الحوض، جودة ماء اسماك الزينة، معلومات خاطئة عن الحوض" },
  { slug: "tank-rescue-plan", title: "خطة إنقاذ الحوض في حالات الطوارئ | دليل AQUAVO", description: "خطوات طوارئ لإنقاذ حوض اسماك الزينة عند تدهور الماء أو ظهور أعراض خطيرة على الأسماك، خطوة بخطوة.", keywords: "انقاذ الحوض، طوارئ حوض السمك، ازمة الحوض، انقاذ الاسماك" },
  { slug: "eco-friendly", title: "دليل أحواض الزينة الصديقة للبيئة | دليل AQUAVO", description: "ممارسات صديقة للبيئة في هواية أحواض الزينة: ترشيد الطاقة والماء واختيار معدات تدوم أطول لتقليل الهدر.", keywords: "حوض صديق للبيئة، توفير طاقة الحوض، استدامة اسماك الزينة" },
];

for (const g of GUIDE_META) {
  const path = `/guides/${g.slug}`;
  if (STATIC_PAGES[path]) continue;
  STATIC_PAGES[path] = {
    title: g.title,
    description: g.description,
    keywords: g.keywords,
    jsonLd: [
      {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: g.title,
        description: g.description,
        image: DEFAULT_IMAGE,
        author: { "@type": "Organization", name: "AQUAVO" },
        publisher: { "@type": "Organization", name: "AQUAVO", logo: { "@type": "ImageObject", url: DEFAULT_IMAGE } },
        mainEntityOfPage: { "@type": "WebPage", "@id": `${BASE}${path}` },
        inLanguage: "ar",
        isPartOf: { "@id": `${BASE}/#website` },
      },
      {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "الرئيسية", item: BASE },
          { "@type": "ListItem", position: 2, name: g.title.split(" | ")[0], item: `${BASE}${path}` },
        ],
      },
    ],
  };
}

// ─── Fetch dynamic metadata from DB ─────────────────────────────────────────
async function getProductMeta(slug: string, locale: Locale = DEFAULT_LOCALE): Promise<(PageMeta & { productImage?: string }) | null> {
  const db = getPool();
  if (!db) return null;
  try {
    const { rows } = await db.query(
      // Every column in PUBLIC_PRODUCT_FIELDS, so this row can be reduced by
      // `toPublicProduct` into the byte-identical payload
      // `GET /api/products/:slug` returns and embedded for the client to
      // hydrate from. Selecting a subset here would ship a product that is
      // *missing* fields the PDP reads, which is worse than not embedding at
      // all — the page would render half-empty and never know why.
      //
      // Explicitly NOT selected: cost_price, packaging_cost, insert_cost and
      // the *_resolution columns. `toPublicProduct` would drop them anyway,
      // but they have no business being read into a process that writes HTML.
      `SELECT id, slug, name, brand, category, category_id AS "categoryId",
              subcategory, description, price, original_price AS "originalPrice",
              currency, images, thumbnail, rating, review_count AS "reviewCount",
              stock, low_stock_threshold AS "lowStockThreshold",
              is_new AS "isNew", is_best_seller AS "isBestSeller",
              is_product_of_week AS "isProductOfWeek", specifications,
              variants, has_variants AS "hasVariants",
              created_at AS "createdAt", updated_at AS "updatedAt"
       FROM products
       WHERE slug = $1 AND deleted_at IS NULL
       LIMIT 1`,
      [slug]
    );
    if (rows.length === 0) return null;
    const translations = await loadEntityTranslationRecords(db, "product", [String(rows[0].id)]);
    const translation = translations.find((record) => record.locale === locale);
    const productSource = productSourceFields(rows[0] as { name: string; description: string; subcategory?: string | null; specifications?: Record<string, unknown> | null; variants?: Array<{ id: string; label: string }> | null });
    const productCoverage = locale === DEFAULT_LOCALE ? undefined : coverageOf(translation, sourceHash(productSource), productSource);
    const localized = applyProductTranslation(rows[0] as Record<string, unknown>, productCoverage === "partial" ? undefined : translation?.data as unknown as ProductTranslationData | undefined, locale);
    const p = localized.value as typeof rows[0];
    // The `variants` jsonb carries costPrice/costStatus/costBasis/costEvidence, written by
    // migrations/0073_accounting_final_hardening.sql and absent from the ProductVariant type. Nothing
    // below renders them today — but this function feeds HTML that is served to crawlers, and a single
    // future JSON.stringify of the blob (a JSON-LD "offers" array, a debug dump) would publish the cost
    // basis of the whole catalogue. Sanitize at the source instead of relying on every downstream
    // renderer to keep being careful.
    const variants = Array.isArray(p.variants) ? p.variants.map(toPublicVariant) : [];
    const productMeta = buildProductSeoMeta({
      name: p.name,
      brand: p.brand,
      description: p.description,
      specifications: p.specifications,
    }, { locale });
    const rawImage = (p.images && p.images.length > 0 ? p.images[0] : p.thumbnail) || DEFAULT_IMAGE;
    const primaryImage = rawImage.startsWith("http") ? rawImage : `${BASE}${rawImage}`;
    // The same public boundary GET /api/products/:slug goes through. Reusing
    // it — rather than assembling an object here — is what guarantees the
    // embedded payload and the API response are the same shape, and is the
    // only reason it is safe to put a product row into HTML at all: the
    // allowlist in shared/public-product.ts fails closed, so a column added by
    // a future migration cannot ride along into the page.
    const publicProduct = toPublicProduct(p);
    return {
      title: productMeta.title,
      description: productMeta.description,
      indexableLocales: indexableLocalesForEntity("product", productSource, translations),
      keywords: locale === "en"
        ? `${p.name}, ${p.brand || "AQUAVO"}, buy online Iraq, aquarium supplies`
        : `${p.name}، ${p.category || "مستلزمات احواض"}، ${p.brand || "AQUAVO"}، شراء اونلاين العراق`,
      ogType: "product",
      productImage: primaryImage,
      translationMissing: localized.translationMissing,
      translationUnreviewed: productCoverage !== undefined && !isIndexableCoverage(productCoverage),
      embeddedProduct: publicProduct
        ? { slug: String(p.slug), renderedAt: Date.now(), product: publicProduct }
        : undefined,
      // One producer of Product schema, shared with the prerendered crawler
      // route. This handler used to hand-roll a thinner copy, so the same
      // product described itself differently depending on who asked: the
      // browser path had no sku, no category, no itemCondition, no shipping
      // details, no eligibleRegion, a single image instead of the gallery, and
      // — for a product with options — a flat Product where the crawler
      // correctly published a ProductGroup with hasVariant.
      //
      // It also published the *meta* description, which is truncated to ~155
      // characters for the SERP snippet. On this catalogue that cut
      // "لا نعامل رقم 0.1°C كدقة قياس مؤكدة" down to "لا نعامل رقم 0.",
      // inverting the claim. The <meta name="description"> below still uses
      // the truncated text, which is what it is for; the schema now carries
      // the full description, which is what *it* is for.
      jsonLd: buildProductStructuredData({
        id: p.id,
        slug: p.slug,
        name: p.name,
        description: p.description,
        price: p.price,
        originalPrice: p.originalPrice,
        currency: p.currency,
        brand: p.brand,
        category: p.category,
        stock: p.stock,
        thumbnail: p.thumbnail,
        images: p.images,
        hasVariants: p.hasVariants,
        // Already stripped of the costPrice/costStatus/costBasis/costEvidence
        // keys above; the builder must never see them.
        variants,
        rating: p.rating,
        reviewCount: p.reviewCount,
        updatedAt: p.updatedAt,
      }, { shippingFee: await loadShippingFee(), locale, contentLocale: localized.contentLocale }),
    };
  } catch (err) {
    console.error("SSR meta: product query error", err);
    return null;
  }
}

/**
 * The products a guide shows: in-stock, priced, three of the guide's
 * category. A missing pool or a query error yields none; the guide still
 * renders. Never throws into the handler.
 */
async function loadGuideProducts(category: string | undefined, guidePath: string): Promise<GuideProduct[]> {
  const db = getPool();
  if (!category || !db) return [];
  const approvedSlugs = approvedProductSlugsForGuide(guidePath);
  try {
    const { rows } = await db.query(
      `SELECT slug, name, price, stock FROM products
        WHERE deleted_at IS NULL AND category = $1 AND slug IS NOT NULL AND slug <> ''
          AND stock > 0 AND price::numeric > 0
          AND ($2::text[] IS NULL OR slug = ANY($2::text[]))
        ORDER BY updated_at DESC NULLS LAST, name ASC
        LIMIT 12`,
      [category, approvedSlugs ?? null],
    );
    return guideProductsFromRows(productsAppropriateForGuide(guidePath,
      rows as Array<{ slug: string; name: string; price: string; stock: number }>));
  } catch (err) {
    console.error("SSR meta: guide products query error", err);
    return [];
  }
}

async function getBlogMeta(slug: string, locale: Locale = DEFAULT_LOCALE): Promise<PageMeta | null> {
  const db = getPool();
  if (!db) return null;
  try {
    const { rows } = await db.query(
      // blog_posts has no "imageUrl"/"status" columns — it stores image_url and
      // is_published. This query threw 42703 on every blog request that reached
      // the stable handler, which is how a blog post lost its title and Article
      // schema entirely whenever the semantic renderer fell back to here.
      `SELECT id, title, excerpt, image_url AS "imageUrl", author, category,
              published_at AS "publishedAt", created_at AS "createdAt", content
         FROM blog_posts WHERE slug = $1 AND is_published = TRUE LIMIT 1`,
      [slug]
    );
    if (rows.length === 0) return null;
    const translations = await loadEntityTranslationRecords(db, "blog_post", [String(rows[0].id)]);
    const translation = translations.find((record) => record.locale === locale);
    const postSource = blogPostSourceFields(rows[0] as { title: string; excerpt: string; content: string; category?: string | null });
    const postCoverage = locale === DEFAULT_LOCALE ? undefined : coverageOf(translation, sourceHash(postSource), postSource);
    const localizedPost = applyBlogPostTranslation(rows[0] as Record<string, unknown>, postCoverage === "partial" ? undefined : translation?.data as unknown as BlogPostTranslationData | undefined, locale);
    const post = localizedPost.value as typeof rows[0];
    const shell = SHELL_META[locale];
    const blogBase = `${BASE}${localizePath("/blog", locale)}`;
    const postUrl = `${BASE}${localizePath(`/blog/${slug}`, locale)}`;
    // Words in the article, not tokens in its markup: splitting the raw HTML
    // counted every tag as a word and overstated the length of every post.
    const wordCount = articleWordCount(post.content) || undefined;
    // Ten posts store a published_at from before the row existed, and
    // updated_at records maintenance writes rather than rewrites, so no
    // modification date is published at all. See shared/article-dates.ts.
    const datePublished = articleDatePublished(post);
    const searchMeta = buildArticleSeoMeta({ ...post, slug }, { locale });
    return {
      title: searchMeta.title,
      description: searchMeta.description,
      ogType: "article",
      indexableLocales: indexableLocalesForEntity("blog_post", postSource, translations),
      translationMissing: localizedPost.translationMissing,
      translationUnreviewed: postCoverage !== undefined && !isIndexableCoverage(postCoverage),
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: post.title,
          description: post.excerpt || post.title,
          image: post.imageUrl || DEFAULT_IMAGE,
          author: articleAuthorEntity(post.author),
          publisher: { "@type": "Organization", name: "AQUAVO", logo: { "@type": "ImageObject", url: DEFAULT_IMAGE } },
          datePublished,
          wordCount,
          // The visible "الجواب باختصار" passage, verbatim. See shared/article-answer.ts.
          abstract: directAnswer(post.content) ?? undefined,
          inLanguage: localizedPost.contentLocale,
          mainEntityOfPage: { "@type": "WebPage", "@id": postUrl },
          isPartOf: { "@id": `${BASE}/#website` },
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: shell.homeName, item: locale === DEFAULT_LOCALE ? BASE : `${BASE}${localizePath("/", locale)}` },
            { "@type": "ListItem", position: 2, name: shell.blogName, item: blogBase },
            { "@type": "ListItem", position: 3, name: post.title, item: postUrl },
          ],
        },
        // Only the question headings the body already shows. See shared/article-faq.ts.
        ...(articleFaqSchema(post.content) ? [articleFaqSchema(post.content) as object] : []),
      ],
    };
  } catch (err) {
    console.error("SSR meta: blog query error", err);
    return null;
  }
}

// ─── Resolve metadata for any path ──────────────────────────────────────────
/**
 * The WebPage and BreadcrumbList a static page gets when it defines none.
 *
 * The crawler path builds these for every static page through webPageSchema in
 * _ssr-preview-source, but most STATIC_PAGES entries carry no `jsonLd` at all,
 * so browsers were served neither. Measured on live production 618c9ad8, 17
 * URLs — /shipping, /terms, /deals, /journey, /calculators, /contact and 11
 * more — published a BreadcrumbList to a crawler and nothing to a browser.
 *
 * The trail is Home > this page: two levels, because these pages sit directly
 * off the root, which is the same shape breadcrumbSchema builds on the crawler
 * path. The crumb is the page's own title with the " | AQUAVO" suffix removed —
 * the crawler derives its crumb from its title the same way — so this names the
 * page what the page already calls itself and introduces no new copy.
 */
const GUIDES_CRUMB: Record<Locale, string> = { ar: "الأدلة", en: "Guides", ckb: "ڕێنماییەکان" };

function staticPageName(meta: PageMeta): string {
  return meta.title.replace(/\s*\|\s*AQUAVO\s*$/, "").trim() || meta.title;
}

function breadcrumbFor(path: string, name: string): object {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "الرئيسية", item: BASE },
      { "@type": "ListItem", position: 2, name, item: `${BASE}${path}` },
    ],
  };
}

/**
 * The WebPage and BreadcrumbList a static page gets when it publishes none.
 *
 * The crawler path builds both for every static page through webPageSchema in
 * _ssr-preview-source, but most STATIC_PAGES entries carry no `jsonLd` at all,
 * so browsers were served neither. Measured on live production 618c9ad8, 17
 * URLs — /shipping, /terms, /deals, /journey, /calculators, /contact and 11
 * more — published a BreadcrumbList to a crawler and nothing to a browser.
 *
 * The trail is Home > this page: two levels, because these pages sit directly
 * off the root, which is the shape breadcrumbSchema builds on the crawler path.
 * The crumb is the page's own title with the " | AQUAVO" suffix removed — the
 * crawler derives its crumb from its title the same way — so this names each
 * page what it already calls itself and introduces no new copy.
 */
function defaultStaticPageJsonLd(path: string, meta: PageMeta): object[] {
  const name = staticPageName(meta);
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name,
      description: meta.description,
      url: `${BASE}${path}`,
      inLanguage: "ar-IQ",
      isPartOf: { "@id": `${BASE}/#website` },
    },
    breadcrumbFor(path, name),
  ];
}

/**
 * The page's own graph, guaranteed to carry a breadcrumb.
 *
 * Pages that define no graph at all are the common case, but not the only one:
 * /calculators publishes a WebApplication and /about an AboutPage, and neither
 * included a BreadcrumbList, so a fallback keyed only on "has no jsonLd" left
 * them exactly as they were. The crawler path gives those pages a breadcrumb
 * too, so the trail is appended rather than replacing what the page built.
 */
function withStaticPageGraph(path: string, meta: PageMeta): object[] {
  const own = meta.jsonLd ? (Array.isArray(meta.jsonLd) ? meta.jsonLd : [meta.jsonLd]) : null;
  if (!own) return defaultStaticPageJsonLd(path, meta);
  // The homepage is the root of the hierarchy a breadcrumb describes, so it has
  // no trail to state. #158 gave it one anyway, and it came out self-referential
  // — "الرئيسية" and then the page's own 63-character SEO title, both pointing
  // at the homepage, the site listed as a child of itself. The suffix stripper
  // left that title whole because it ends in "أغذية" rather than "AQUAVO", so
  // the crumb was the entire meta title.
  const wantsCrumb = path !== "/";
  const hasCrumb = own.some((node) => (node as Record<string, unknown>)?.["@type"] === "BreadcrumbList");
  return hasCrumb || !wantsCrumb ? own : [...own, breadcrumbFor(path, staticPageName(meta))];
}

async function resolveMetadata(pathname: string, notFound = false, locale: Locale = DEFAULT_LOCALE, rawCategory?: string): Promise<PageMeta & { url: string; image: string }> {
  const cleanPath = pathname.replace(/\/+$/, "") || "/";
  const seoOverride = getSeoMetaOverride(cleanPath);
  const noIndex = isNoindexPath(cleanPath);
  const shell = SHELL_META[locale];

  // A category listing is its own document. This path used to fall through
  // to the STATIC_PAGES entry for "/products" and publish canonical=/products
  // on every /products?category=… request from a browser, while the crawler
  // path published the category's own canonical. Google resolved the
  // conflict by folding three listings into /products (URL Inspection,
  // 2026-09-22). Both paths now say the same thing.
  const listingCategory = cleanPath === "/products" && !notFound ? canonicalProductCategory(rawCategory) : undefined;
  // All three locales: the English and Kurdish listings used to fall through to
  // a templated catalogue title ("Filtration Aquarium Products in Iraq") with
  // no questions, so they were the same thin document Google had already
  // folded away in Arabic.
  const listingSearch = listingCategory ? categorySearch(listingCategory, locale) : undefined;
  if (listingCategory && listingSearch) {
    const listing = productListingSeo(listingCategory);
    const faq = categoryFaqSchema(listingCategory, locale);
    const isArabic = locale === DEFAULT_LOCALE;
    const homeItem = isArabic ? BASE : `${BASE}${localizePath("/", locale)}`;
    const productsItem = isArabic ? `${BASE}/products` : `${BASE}${localizePath("/products", locale)}`;
    const listingItem = isArabic ? listing.canonicalUrl : `${BASE}${localizePath(listing.canonicalPath, locale)}`;
    return {
      title: listingSearch.title,
      description: listingSearch.description ?? categoryContent(listingCategory)?.metaDescription ?? listing.title,
      url: listing.canonicalUrl,
      noIndex,
      image: DEFAULT_IMAGE,
      ogType: "website",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: isArabic ? "الرئيسية" : shell.homeName, item: homeItem },
            { "@type": "ListItem", position: 2, name: isArabic ? "المنتجات" : shell.productsName, item: productsItem },
            { "@type": "ListItem", position: 3, name: listingSearch.heading, item: listingItem },
          ],
        },
        ...(faq ? [faq] : []),
      ],
    };
  }
  // Keep the original page copy as the schema input; search snippets can be
  // shorter without renaming the document or its breadcrumb.
  const localizedStatic = locale === DEFAULT_LOCALE ? undefined : getLocalizedStaticMeta(locale, cleanPath);
  const searchMeta = getStaticSearchMeta(locale, cleanPath);

  if (notFound) {
    return {
      title: shell.notFoundTitle,
      description: shell.notFoundDescription,
      url: canonicalUrlFor(cleanPath),
      noIndex,
      image: DEFAULT_IMAGE,
      notFound: true,
    };
  }

  // A guide in any language is titled from one table. English and Kurdish
  // guides used to fall through to the Arabic STATIC_PAGES entry, or to the
  // homepage title when the guide had none.
  const guideMeta = cleanPath.startsWith("/guides/") ? guideSearchMeta(cleanPath, locale) : undefined;
  if (guideMeta) {
    const name = staticPageName({ title: guideMeta.title } as PageMeta);
    const pageUrl = `${BASE}${localizePath(cleanPath, locale)}`;
    const isArabic = locale === DEFAULT_LOCALE;
    return {
      title: guideMeta.title,
      description: guideMeta.description,
      keywords: isArabic ? STATIC_PAGES[cleanPath]?.keywords : undefined,
      url: canonicalUrlFor(cleanPath),
      noIndex,
      image: DEFAULT_IMAGE,
      ogType: "article",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "Article",
          headline: name,
          description: guideMeta.description,
          image: DEFAULT_IMAGE,
          author: { "@type": "Organization", name: "AQUAVO", url: BASE },
          publisher: { "@id": `${BASE}/#organization` },
          mainEntityOfPage: { "@type": "WebPage", "@id": pageUrl },
          inLanguage: LOCALES[locale].languageTag,
          isPartOf: { "@id": `${BASE}/#website` },
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: shell.homeName, item: isArabic ? BASE : `${BASE}${localizePath("/", locale)}` },
            { "@type": "ListItem", position: 2, name: GUIDES_CRUMB[locale], item: `${BASE}${localizePath("/guides", locale)}` },
            { "@type": "ListItem", position: 3, name, item: pageUrl },
          ],
        },
      ],
    };
  }

  // Static pages
  if (STATIC_PAGES[cleanPath]) {
    const meta = STATIC_PAGES[cleanPath];
    const resolved = { ...meta, ...(seoOverride ?? {}), ...(localizedStatic ?? {}) };
    return {
      ...resolved,
      ...(searchMeta ?? {}),
      // A page that builds its own graph keeps it; only the ones that defined
      // nothing get the WebPage + BreadcrumbList the crawler path already
      // publishes for them. The homepage is unaffected — it has its own.
      jsonLd: withStaticPageGraph(cleanPath, resolved),
      url: canonicalUrlFor(cleanPath),
      noIndex,
      image: DEFAULT_IMAGE,
      ogType: meta.ogType || "website",
    };
  }

  // Product detail: /products/:slug
  const productMatch = cleanPath.match(/^\/products\/([^/]+)$/);
  if (productMatch) {
    const meta = await getProductMeta(productMatch[1], locale);
    if (meta) {
      return {
        ...meta,
        url: canonicalUrlFor(cleanPath),
        noIndex,
        image: meta.productImage || DEFAULT_IMAGE,
        ogType: meta.ogType || "product",
      };
    }
  }

  // Blog post: /blog/:slug
  const blogMatch = cleanPath.match(/^\/blog\/([^/]+)$/);
  if (blogMatch) {
    const meta = await getBlogMeta(blogMatch[1], locale);
    if (meta) {
      return {
        ...meta,
        url: canonicalUrlFor(cleanPath),
        noIndex,
        image: DEFAULT_IMAGE,
        ogType: meta.ogType || "article",
      };
    }
  }

  // Fallback
  return {
    title: searchMeta?.title || localizedStatic?.title || seoOverride?.title || (locale === DEFAULT_LOCALE ? DEFAULT_TITLE : shell.defaultTitle),
    description: searchMeta?.description || localizedStatic?.description || seoOverride?.description || (locale === DEFAULT_LOCALE ? DEFAULT_DESC : shell.defaultDescription),
    keywords: localizedStatic?.keywords || seoOverride?.keywords || DEFAULT_KEYWORDS,
    url: canonicalUrlFor(cleanPath),
    noIndex,
    image: DEFAULT_IMAGE,
    ogType: "website",
    // /sustainability and /aquarium-wizard are in sitemap-pages.xml and are
    // served `index, follow`, but they have no STATIC_PAGES entry — their copy
    // comes from getSeoMetaOverride — so they reached this fallback and were
    // the two pages the STATIC_PAGES breadcrumb fix could not touch. They kept
    // publishing a trail to crawlers and none to browsers.
    //
    // The trail is built from the title this fallback already resolved rather
    // than by copying their wording into STATIC_PAGES, which would give the
    // same two pages a second source of truth for their names, free to drift
    // from the override. A page with no override has no name of its own to be
    // a crumb — it is an unknown path the handler answers 404 — so it gets
    // none.
    jsonLd:
      seoOverride && cleanPath !== "/"
        ? [breadcrumbFor(cleanPath, staticPageName({ title: seoOverride.title || DEFAULT_TITLE } as PageMeta))]
        : undefined,
  };
}

// Serialize JSON-LD safely for an inline <script> context: neutralize </script>
// breakouts and JS line separators so DB-derived values can't inject markup.
function safeJsonLd(obj: object): string {
  return JSON.stringify(obj)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

// ─── Inject metadata into HTML ──────────────────────────────────────────────
/**
 * Homepage routes that render the React <Home> page, and so the same hero.
 * Everything else keeps the empty shell it has today.
 */
const HOME_HERO_PATHS = new Set(["/", "/ar"]);

/**
 * The Arabic home receives the complete anonymous React tree. Hydration keeps
 * its original image node instead of throwing it away and recording a second,
 * much later LCP. Other locales retain the existing hero-only client path.
 *
 * The match is deliberately anchored to the empty #root element: if the shell
 * ever ships with content of its own this becomes a no-op instead of silently
 * dropping it. server/__tests__/home-hero-shell.test.ts pins both halves.
 */
export function injectHomeHero(html: string, pathname: string, locale: Locale = DEFAULT_LOCALE): string {
  if (!HOME_HERO_PATHS.has(pathname)) return html;
  // The build renders Router at "/". The legacy /ar alias and other locales
  // must keep their own client navigation state, rather than hydrate that tree.
  const hydratable = locale === DEFAULT_LOCALE && pathname === "/";
  // A function replacer, not a string: the hero markup is arbitrary HTML and
  // "$&"-style sequences in a replacement string would be substituted.
  const shell = html.replace(
    /(<div id="root"(?:\s[^>]*)?>)\s*(<\/div>)/,
    (_match, open: string, close: string) => hydratable
      ? `${open.replace(/>$/, ' data-aq-ssr="home">')}${HOME_SHELL_HTML}${close}`
      : `${open}${HOME_HERO_HTML}${close}`,
  );
  return hydratable && shell !== html ? injectHomeStyles(shell) : shell;
}

function structuredDataScripts(meta: PageMeta): string {
  let jsonLdScript = "";
  if (!meta.notFound) {
    // Same treatment as the prerendered route: whatever this page's builder
    // produced, make sure the #organization and #website nodes it points at
    // are actually defined here. `withSiteEntities` is a no-op when a builder
    // already includes them, so pages that had them keep exactly one copy.
    //
    // This used to sit behind `if (meta.jsonLd)`, so a page with no page-level
    // builder emitted nothing at all rather than falling back to the site
    // entities. 12 of the 21 STATIC_PAGES entries carry no `jsonLd`, and the
    // resolveMetadata fallback carries none either, so /shipping, /terms,
    // /deals, /return-policy and /privacy-policy each served zero ld+json to
    // browsers while the crawler path published four nodes for the same URL.
    // The site entities are true of every page here; only a 404, which
    // describes no entity, is still skipped.
    const pageNodes = meta.jsonLd ? (Array.isArray(meta.jsonLd) ? meta.jsonLd : [meta.jsonLd]) : [];
    const nodes = withSiteEntities(pageNodes);
    jsonLdScript = nodes
      .map((ld) => `<script type="application/ld+json">${safeJsonLd(ld)}</script>`)
      .join("\n  ");
  }

  return jsonLdScript;
}

export function injectMeta(html: string, meta: PageMeta & { url: string; image: string }): string {
  const jsonLdScript = structuredDataScripts(meta);

  // Validate + escape URLs before they land in href/src/content attributes (XSS / scheme injection guard)
  const safeUrl = escapeHtml(safeHttpUrl(meta.url, BASE));
  const sourceImage = safeHttpUrl(meta.image, DEFAULT_IMAGE);
  // Social cards use their own lightweight asset. Keep meta.image intact for
  // the gallery's responsive preload and the Product structured data below.
  const socialImage: ReturnType<typeof buildProductSocialImage> = meta.ogType === "product"
    ? buildProductSocialImage(sourceImage)
    : { url: sourceImage };
  const safeImage = escapeHtml(socialImage.url);

  let result = html
    .replace(/__META_TITLE__/g, escapeHtml(meta.title))
    .replace(/__META_DESCRIPTION__/g, escapeHtml(meta.description))
    .replace(/__META_KEYWORDS__/g, escapeHtml(meta.keywords || DEFAULT_KEYWORDS))
    .replace(/__META_URL__/g, safeUrl)
    .replace(/__META_IMAGE__/g, safeImage)
    .replace(/__META_OG_TYPE__/g, escapeHtml(meta.ogType || "website"));

  if (meta.ogType === "product") {
    result = result.replace(/\s*<meta\b[^>]*\bproperty=["']og:image:(?:secure_url|type|width|height)["'][^>]*>/gi, "");
    if (socialImage.type && socialImage.width && socialImage.height) {
      result = result.replace(/<meta\b[^>]*\bproperty=["']og:image["'][^>]*>/i, (tag) => `${tag}
  <meta property="og:image:secure_url" content="${safeImage}">
  <meta property="og:image:type" content="${socialImage.type}">
  <meta property="og:image:width" content="${socialImage.width}">
  <meta property="og:image:height" content="${socialImage.height}">`);
    }
  }

  if (meta.ogTitle) {
    const escapedOgTitle = escapeHtml(meta.ogTitle);
    result = result.replace(
      /(<meta property="og:title" content=")[^"]*(")/,
      `$1${escapedOgTitle}$2`
    );
    result = result.replace(
      /(<meta name="twitter:title" content=")[^"]*(")/,
      `$1${escapedOgTitle}$2`
    );
  }

  if (meta.noIndex && !meta.notFound) {
    // Cart, checkout, profile and the other private routes must say so in the
    // markup too. The bot-UA path sets X-Robots-Tag, but a crawler outside that
    // allowlist only ever sees this tag, and the template default says "index".
    result = result.replace(
      /<meta\b[^>]*\bname=["']robots["'][^>]*>/i,
      '<meta name="robots" content="noindex, nofollow, noarchive">'
    );
  }

  if (meta.notFound) {
    result = result
      .replace(/\s*<link\b[^>]*\brel=["']canonical["'][^>]*>/gi, "")
      .replace(/\s*<meta\b[^>]*\bproperty=["']og:[^"']+["'][^>]*>/gi, "")
      .replace(/\s*<meta\b[^>]*\bname=["']twitter:[^"']+["'][^>]*>/gi, "")
      .replace(
        /<meta\b[^>]*\bname=["']robots["'][^>]*>/i,
        '<meta name="robots" content="noindex, follow">'
      );
  }

  // Keep Vite's dependency-derived modulepreloads intact. Chunk names do not
  // indicate whether a dependency is deferred: the storefront uses animation
  // too. Lazy routes remain controlled by their import() boundaries.

  // Performance: strip old unused preconnects from stale template
  result = result.replace(/<link rel="dns-prefetch"[^>]*images\.unsplash[^>]*>\n?/g, '');
  result = result.replace(/<link rel="preconnect"[^>]*images\.unsplash[^>]*>\n?/g, '');
  result = result.replace(/<link rel="preconnect"[^>]*fist-live-server[^>]*>\n?/g, '');
  result = result.replace(/<link rel="dns-prefetch"[^>]*fist-live-server[^>]*>\n?/g, '');
  result = result.replace(/<link rel="preconnect"[^>]*plausible\.io[^>]*>\n?/g, '');
  result = result.replace(/<link rel="dns-prefetch"[^>]*plausible\.io[^>]*>\n?/g, '');
  result = result.replace(/<link rel="preconnect"[^>]*analytics\.tiktok[^>]*>\n?/g, '');
  result = result.replace(/<link rel="dns-prefetch"[^>]*analytics\.tiktok[^>]*>\n?/g, '');

  // Route-aware LCP preload: home hero, product primary image, or none.
  const imagePreloadPattern = /<link\b(?=[^>]*\brel=["']preload["'])(?=[^>]*\bas=["']image["'])[^>]*>\s*/gi;
  result = result.replace(imagePreloadPattern, "");
  const isProductPage = meta.ogType === 'product' && meta.image && meta.image !== DEFAULT_IMAGE;
  const isArticlePage = meta.ogType === 'article' && meta.image && meta.image !== DEFAULT_IMAGE;
  const isHomePage = !meta.notFound && new URL(meta.url, BASE).pathname === "/";
  let imagePreload = "";
  if (isProductPage) {
    const preloadImage = escapeHtml(safeHttpUrl(toDetailPreloadImage(meta.image), DEFAULT_IMAGE));
    // The rendered <img> is responsive, so the preload has to be too. With a
    // bare href the browser preloaded w_800 while the img's srcset picked
    // w_1200 on any viewport needing more than 800 CSS px of image — which a
    // 412px phone at 2.625 DPR does. The preload therefore went unused and the
    // real LCP image was not discovered until React rendered it: measured LCP
    // 3,399 ms, of which 3,145 ms was load delay, with the request queued at
    // 3,257 ms and downloaded in 1 ms. imagesrcset/imagesizes mirror
    // product-image-gallery.tsx exactly, so the preload scanner resolves to
    // the same candidate the <img> will pick.
    const srcSet = toDetailPreloadSrcSet(meta.image);
    const responsive = srcSet
      ? ` imagesrcset="${escapeHtml(srcSet)}" imagesizes="${escapeHtml(DETAIL_IMAGE_SIZES)}"`
      : "";
    imagePreload = `<link rel="preload" as="image" href="${preloadImage}"${responsive} fetchpriority="high">`;
  } else if (isArticlePage) {
    // The article hero is the blog LCP element. Serving it as WebP took that
    // LCP from 14,436 ms to 3,882 ms, but 3,280 ms of what is left is still
    // load delay: the hero is only discovered once React renders it. This
    // preload is the same trick the product and home paths already use.
    const preloadImage = escapeHtml(safeHttpUrl(toBlogHeroPreloadImage(meta.image), DEFAULT_IMAGE));
    imagePreload = `<link rel="preload" as="image" href="${preloadImage}" fetchpriority="high">`;
  } else if (isHomePage) {
    imagePreload = `<link rel="preload" fetchpriority="high" as="image" type="image/webp" href="/images/aquascape-styles/iwagumi_aquascape_1765676307763.webp" imagesrcset="/images/aquascape-styles/iwagumi_aquascape_1765676307763-640.webp 640w, /images/aquascape-styles/iwagumi_aquascape_1765676307763.webp 1024w" imagesizes="(max-width: 1024px) 100vw, 48vw">`;
  }
  if (imagePreload) {
    // The preload above is stripped unconditionally, so re-inserting it is not
    // optional: a missed anchor ships the LCP image with no preload at all.
    // Anchoring on a single HTML comment silently did exactly that once the
    // comment was dropped from client/index.html, so try structural anchors in
    // descending order of how early they place the tag in <head>.
    const anchors: Array<[string | RegExp, (match: string) => string]> = [
      ["<!-- Open Graph / Facebook -->", (m) => `${imagePreload}\n\n  ${m}`],
      [/<meta\s+property=["']og:title["'][^>]*>/i, (m) => `${imagePreload}\n\n  ${m}`],
      [/<\/head>/i, (m) => `  ${imagePreload}\n${m}`],
    ];
    for (const [anchor, build] of anchors) {
      const next = result.replace(anchor as never, (m: string) => build(m));
      if (next !== result) {
        result = next;
        break;
      }
    }
  }

  // Inject JSON-LD
  result = result
    .replace(/<!--__JSON_LD__-->/g, jsonLdScript)
    .replace(/__JSON_LD__/g, jsonLdScript);

  // Hand the client the product the server just read, so the PDP renders from
  // it instead of asking for the same row again after hydration. Measured on
  // production before this: /api/products/:slug was requested at 3,823 ms and
  // resolved at 4,390 ms, and the variants/similar/frequently-bought requests
  // all queued behind it.
  if (meta.embeddedProduct) {
    result = injectEmbeddedProduct(result, meta.embeddedProduct);
  }

  return result;
}

/**
 * Serialize a product into an inert `<script type="application/json">`.
 *
 * A closing script tag inside a JSON string would end the block early and turn
 * the rest of the payload into live markup, so every angle bracket is written
 * as its \u00XX escape. That is still valid JSON and parses back to the exact
 * same string, so nothing downstream has to know — but the sequence that would
 * close the tag can no longer appear in the output at all.
 *
 * U+2028/U+2029 are deliberately NOT escaped: they terminate a line inside a
 * JavaScript string literal, which is why an inline `window.__DATA__ = {...}`
 * assignment has to handle them. They are ordinary characters inside JSON, and
 * this payload is parsed by `JSON.parse`, never evaluated. Using an inert JSON
 * block instead of an inline assignment is the point: there is no JavaScript
 * here to hijack, and the site's CSP needs to grant this nothing.
 */
function injectEmbeddedProduct(html: string, payload: EmbeddedProduct): string {
  const json = JSON.stringify(payload)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
;
  const block = `<script type="application/json" id="${EMBEDDED_PRODUCT_SCRIPT_ID}">${json}</script>`;
  // Before </body> so it never delays the head or the preload scanner.
  if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, `${block}</body>`);
  return html + block;
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Mirrors the exact Cloudinary transform the PDP main image uses
// (client/src/lib/cloudinary.ts `detailImage`: width 800, height 800,
// quality auto:good, format auto, crop limit) so the SSR LCP preload targets
// the SAME asset the rendered <img> requests — otherwise the browser fetches
// both the raw and the transformed URL and the preload goes unused.
//
// `detailImage` itself cannot be imported here: it composes
// `preferLocalWebp`, which reads `window.location.origin` and would throw
// in this Node/Vercel serverless runtime, and the `@/*` client path alias
// isn't wired into api/tsconfig.json. Non-Cloudinary (local) URLs are
// returned unchanged, matching `optimizeCloudinaryUrl`'s own fallback.
function toDetailPreloadImage(url: string): string {
  if (!url.includes("res.cloudinary.com")) return url;
  // Don't double-transform an already-transformed URL.
  if (url.includes("/upload/f_") || url.includes("/upload/w_") || url.includes("/upload/q_")) {
    return url;
  }
  return url.replace("/upload/", "/upload/f_auto,q_auto:best,w_800,h_800,c_limit/");
}

// Mirrors `blogHeroImage` (client/src/lib/cloudinary.ts: width 1200, quality
// auto:good, format auto, crop limit, no height) so the preload targets the
// exact URL the article's <img> requests. A mismatch here means the browser
// fetches both copies and the preload is wasted — see the PDP srcset case.
function toBlogHeroPreloadImage(url: string): string {
  if (!url.includes("res.cloudinary.com")) return url;
  if (url.includes("/upload/f_") || url.includes("/upload/w_") || url.includes("/upload/q_")) {
    return url;
  }
  return url.replace("/upload/", "/upload/f_auto,q_auto:good,w_1200,c_limit/");
}

// Mirrors `detailImageSrcSet` (client/src/lib/cloudinary.ts): the same 400/600/
// 800/1200 square candidates, built with the same transform. Kept beside
// `toDetailPreloadImage` for the same reason — the client helper cannot be
// imported into this runtime. `ssr-pdp-preload.test.ts` pins the two in step.
const DETAIL_PRELOAD_WIDTHS = [400, 600, 800, 1200] as const;

// Must equal the `sizes` attribute on the PDP main image in
// client/src/components/products/product-image-gallery.tsx.
const DETAIL_IMAGE_SIZES = "(max-width: 512px) 100vw, 512px";

function toDetailPreloadSrcSet(url: string): string | null {
  if (!url.includes("res.cloudinary.com")) return null;
  if (url.includes("/upload/f_") || url.includes("/upload/w_") || url.includes("/upload/q_")) {
    return null;
  }
  return DETAIL_PRELOAD_WIDTHS.map((width) => {
    const candidate = url.replace(
      "/upload/",
      `/upload/f_auto,q_auto:best,w_${width},h_${width},c_limit/`,
    );
    return `${candidate} ${width}w`;
  }).join(", ");
}

// Only allow http(s) URLs into href/src/content attributes; reject javascript:/data: etc.
function safeHttpUrl(raw: string, fallback: string): string {
  try {
    const u = new URL(raw, BASE);
    if (u.protocol === "http:" || u.protocol === "https:") return raw;
  } catch {
    /* fall through to fallback */
  }
  return fallback;
}

// ─── Markdown for Agents ────────────────────────────────────────────────────
function generateMarkdown(meta: PageMeta & { url: string; image: string }, pathname: string): string {
  const lines: string[] = [];
  const nodes = Array.isArray(meta.jsonLd) ? meta.jsonLd : meta.jsonLd ? [meta.jsonLd] : [];
  const articleTitle = pathname.startsWith("/blog/")
    ? nodes.map((node) => node as Record<string, unknown>).find((node) => node["@type"] === "Article")?.headline
    : undefined;
  lines.push(`# ${typeof articleTitle === "string" ? articleTitle : meta.title}\n`);
  lines.push(`${meta.description}\n`);
  lines.push(`**URL:** ${meta.url}\n`);

  if (pathname === "/" || pathname === "") {
    lines.push(`## About AQUAVO\n`);
    lines.push(`AQUAVO is Iraq's premier online aquarium equipment and supplies e-commerce platform, based in Baghdad.\n`);
    lines.push(`## Available Services\n`);
    lines.push(`- **Product Catalog**: Browse aquarium products at [/products](${BASE}/products)`);
    lines.push(`- **Fish Encyclopedia**: Comprehensive fish species database at [/fish-encyclopedia](${BASE}/fish-encyclopedia)`);
    lines.push(`- **Calculators**: Free aquarium calculators at [/calculators](${BASE}/calculators)`);
    lines.push(`- **Blog**: Aquarium care articles at [/blog](${BASE}/blog)`);
    lines.push(`- **Fish Health**: Disease diagnosis tool at [/fish-health](${BASE}/fish-health)\n`);
    lines.push(`## API Endpoints\n`);
    lines.push(`- \`GET /api/products\` — Browse product catalog`);
    lines.push(`- \`GET /api/products?search={query}\` — Search products`);
    lines.push(`- \`GET /api/fish\` — Fish species database`);
    lines.push(`- \`GET /api/blog\` — Blog articles`);
    lines.push(`## Agent Discovery\n`);
    lines.push(`## Contact\n`);
    lines.push(`- Phone: +964 774 788 0673`);
    lines.push(`- Website: ${BASE}`);
    lines.push(`- Instagram: [@aquavo_iq](https://www.instagram.com/aquavo_iq)`);
    lines.push(`- TikTok: [@aquavo.iq](https://www.tiktok.com/@aquavo.iq)\n`);
  }

  if (meta.keywords) {
    lines.push(`---\n*Keywords: ${meta.keywords}*`);
  }

  return lines.join("\n");
}

// Commerce pages embed live price/stock. They must never inherit the long-lived
// educational/static cache policy used by the rest of the site.
function commerceCacheControl(pathname: string): string {
  if (pathname === "/products" || pathname.startsWith("/products/")) {
    return "private, no-store, max-age=0";
  }
  return "public, s-maxage=3600, stale-while-revalidate=86400";
}

// ─── Handler ────────────────────────────────────────────────────────────────
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const recoveryLocale = passwordRecoveryLocale(req.url || "/");
  if (recoveryLocale) {
    for (const [key, value] of Object.entries(PASSWORD_RECOVERY_HEADERS)) res.setHeader(key, value);
    res.setHeader("Content-Language", recoveryLocale);
    try {
      if ((req.headers.accept || "").toLowerCase().includes("text/markdown")) {
        res.setHeader("Content-Type", "text/markdown; charset=utf-8");
        return res.status(200).send(renderPasswordRecoveryMarkdown(recoveryLocale));
      }
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.status(200).send(renderPasswordRecoveryHtml(getTemplate(), recoveryLocale));
    } catch {
      // A legacy reset URL can carry a secret. Never log the request or an
      // arbitrary thrown error, and never fall back to the tracked storefront.
      console.error("Password recovery page could not be rendered");
      if (res.headersSent) {
        if (!res.writableEnded) res.destroy();
        return;
      }
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      return res.status(503).send("Password recovery is temporarily unavailable. Please try again.");
    }
  }
  try {
    const rawUrl = req.url || "/";
    const requestPath = rawUrl.split("?")[0];
    const search = rawUrl.includes("?") ? `?${rawUrl.split("?").slice(1).join("?")}` : "";

    // Skip for actual static files (shouldn't reach here, but safety)
    if (/\.(js|css|png|jpg|jpeg|gif|svg|webp|ico|woff2?|ttf|json|xml|txt|map|gz|br)$/i.test(requestPath)) {
      return res.status(404).end();
    }

    // The locale lives in the URL prefix (/en, /ckb); Arabic is unprefixed.
    // Everything below works on the logical, locale-free path.
    const { locale, path: pathname } = splitLocaleFromPath(requestPath);
    res.setHeader("Content-Language", locale);

    // Fully server-rendered educational content pages (visible in View Source,
    // quotable by AI engines). Served as complete HTML, bypassing the SPA shell.
    const guidePath = pathname.replace(/\/+$/, "") || "/";
    const acceptMd = (req.headers.accept || "").toLowerCase().includes("text/markdown");
    if (guidePath === "/guides" && locale === DEFAULT_LOCALE) {
      res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
      if (acceptMd) {
        res.setHeader("Content-Type", "text/markdown; charset=utf-8");
        return res.status(200).send(renderGuidesIndexMarkdown(BASE));
      }
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.status(200).send(renderGuidesIndexHtml(BASE, DEFAULT_IMAGE, withSiteEntities));
    }
    // Resolve a guide the same way the crawler route does.
    //
    // These two paths disagreed. GUIDE_CONTENT_PAGES has no entry for
    // /guides/filter-choice — the string appears in that module only as a link
    // target — so the request fell through to the static PAGE_META below, whose
    // entry for that URL is a HowTo. `resolveGuidePage` does have it, which is
    // why a crawler was served Article + FAQPage for the very same URL:
    //
    //   $ curl -A Googlebot .../guides/filter-choice | grep -o '"@type":"[A-Za-z]*"'
    //   Article, FAQPage, Question, Answer, BreadcrumbList
    //   $ curl -A Chrome    .../guides/filter-choice | grep -o '"@type":"[A-Za-z]*"'
    //   HowTo, HowToStep, BreadcrumbList, OnlineStore, WebSite
    //
    // Google retired HowTo rich results in September 2023, so the version a
    // browser received was both different from the indexed one and the weaker
    // of the two: it had no Article and no FAQPage. Sharing one resolver makes
    // the guide a crawler indexes and the guide a person loads the same
    // document, and the richer of the two is the one that survives.
    // ...with one exception. The guides in SPA_GUIDE_PAGES have their own React
    // implementations and routes in App.tsx. They were ported into the guide
    // registry so a crawler stops getting a 404 for them, but serving that same
    // server document to a browser replaces the page that was actually
    // designed — no #root to mount into, and the bespoke layout gone. A crawler
    // gets the full server-rendered content; a person gets the SPA shell and
    // the React page, with meta and Article/BreadcrumbList still coming from
    // GUIDE_META below. server/__tests__/guides-spa-shell.test.ts pins both
    // halves.
    const resolvedGuide = resolveGuidePage(guidePath);
    // Six guides have no English or Kurdish page. Those URLs answered 200 and
    // then showed the visitor "page not found"; send them to the guide list in
    // their language. Temporary, because a translation may be added later.
    if (resolvedGuide && !guideExistsIn(resolvedGuide.canonicalPath, locale)) {
      res.setHeader("Cache-Control", "public, max-age=3600");
      return res.status(307).setHeader("Location", localizePath("/guides", locale)).end();
    }
    const isSpaBackedGuide = resolvedGuide !== null && resolvedGuide.canonicalPath in SPA_GUIDE_PAGES;
    // Only Arabic guides are server-rendered from the Arabic registry. Other
    // locales get the SPA shell; translated guide bodies come from the app.
    if (resolvedGuide && !isSpaBackedGuide && locale === DEFAULT_LOCALE) {
      const acceptHeader = (req.headers.accept || "").toLowerCase();
      // Up to three in-stock products of the guide's category, so the reader
      // who has just learned how to choose is shown something to choose from.
      const guideProducts = await loadGuideProducts(productCategoryForGuide(resolvedGuide.canonicalPath), resolvedGuide.canonicalPath);
      res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
      if (acceptHeader.includes("text/markdown")) {
        res.setHeader("Content-Type", "text/markdown; charset=utf-8");
        return res
          .status(200)
          .send(renderCanonicalGuideMarkdown(resolvedGuide.canonicalPath, resolvedGuide.page, BASE, guideProducts));
      }
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res
        .status(200)
        .send(renderCanonicalGuideHtml(resolvedGuide.canonicalPath, resolvedGuide.page, BASE, DEFAULT_IMAGE, guideProducts));
    }

    // One spelling per listing on the browser path too: an alias or a
    // differently encoded category query goes to the canonical URL.
    const rawCategory = new URLSearchParams(search).get("category") ?? undefined;
    if (pathname === "/products" && rawCategory) {
      const canonicalCategory = canonicalProductCategory(rawCategory);
      const params = new URLSearchParams(search);
      const onlyCategory = [...params.keys()].every((key) => key === "category");
      const canonicalSearch = canonicalCategory ? `?category=${encodeURIComponent(canonicalCategory)}` : "";
      if (canonicalCategory && (rawCategory !== canonicalCategory || (onlyCategory && search !== canonicalSearch))) {
        res.setHeader("Cache-Control", "public, max-age=3600");
        return res.status(308).setHeader("Location", localizePath(`/products${canonicalSearch}`, locale)).end();
      }
    }

    const template = getTemplate();
    const status = isKnownSitePath(pathname, Object.keys(GUIDE_CONTENT_PAGES)) ? 200 : 404;
    const meta = await resolveMetadata(pathname, status === 404, locale, rawCategory);
    const streamHome = pathname === "/" && locale === DEFAULT_LOCALE && !meta.notFound && !acceptMd;
    if (pathname === "/" && locale === DEFAULT_LOCALE && !meta.notFound && !streamHome) {
      meta.jsonLd = buildEntityStructuredData({
        includeMerchantPolicies: true,
        shippingFee: await loadShippingFee(),
      });
    }
    // Canonical is per locale: each translated page is its own indexable document.
    if (locale !== DEFAULT_LOCALE) {
      try {
        const u = new URL(meta.url);
        meta.url = `${u.origin}${localizePath(u.pathname, locale)}${u.search}`;
      } catch {
        /* keep the Arabic canonical */
      }
      // A page that fell back to Arabic must not be indexed as English/Kurdish,
      // and neither may one served from machine or outdated copy: only a
      // reviewed, current translation is a complete document in that locale.
      // Static pages count as translated once their UI bundle section is complete.
      if (meta.translationMissing || meta.translationUnreviewed || !isPageTranslated(locale, pathname)) meta.noIndex = true;

      // An unreleased locale is never indexable, whatever its translation status.
      //
      // The three checks above all reason about the *translation* — missing,
      // unreviewed, or not covering this page. None of them asks whether the
      // locale has been released. That left a hole: the moment a locale's
      // translations become reviewed and current, its pages become indexable
      // even while shared/i18n/release.ts still has ready=false and is keeping
      // it out of the selector, the sitemap and hreflang. Google would then be
      // the only visitor who can find it.
      //
      // The release gate's contract is that an unreleased locale stays reachable
      // by direct URL for QA and stays noindex; this is the line that makes the
      // second half true.
      if (!isLocaleReleased(locale)) meta.noIndex = true;
    }
    // The visible home is build-generated and independent of the live shipping
    // setting. Send it immediately; its single, current merchant graph follows
    // in the same HTML response once the setting has been read. JSON-LD is valid
    // in the body too, so it must not block the hero behind a database round trip.
    const renderTemplate = streamHome
      ? template.replace(/<!--__JSON_LD__-->|__JSON_LD__/g, "")
      : template;
    const localizedHtml = applyLocaleToHtml(injectMeta(renderTemplate, meta), locale, pathname, pathname === "/products" ? new URL(meta.url).search : "", {
      indexable: !meta.noIndex && !meta.notFound,
      indexableLocales: meta.indexableLocales,
    });
    const html = injectHomeHero(localizedHtml, pathname, locale);
    // Apply the same eligibility to HTML and Markdown responses. This also
    // overrides the semantic wrapper's production default for unreviewed copy.
    if (meta.noIndex || meta.notFound) res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");

    // Markdown for Agents: If Accept: text/markdown, return markdown version
    const acceptHeader = (req.headers.accept || "").toLowerCase();
    if (acceptHeader.includes("text/markdown")) {
      const md = generateMarkdown(meta, pathname);
      res.setHeader("Content-Type", "text/markdown; charset=utf-8");
      res.setHeader("Cache-Control", commerceCacheControl(pathname));
      return res.status(status).send(md);
    }

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", commerceCacheControl(pathname));
    if (streamHome) {
      const bodyEnd = html.lastIndexOf("</body>");
      if (bodyEnd < 0) throw new Error("Homepage template is missing its closing body tag");
      res.status(status);
      res.write(html.slice(0, bodyEnd));
      meta.jsonLd = buildEntityStructuredData({
        includeMerchantPolicies: true,
        shippingFee: await loadShippingFee(),
      });
      return res.end(`${structuredDataScripts(meta)}\n${html.slice(bodyEnd)}`);
    }
    return res.status(status).send(html);
  } catch (err) {
    console.error("SSR meta handler error:", err);
    // A client disconnect or streaming failure cannot start a second response.
    if (res.headersSent) {
      // Do not let the CDN treat a truncated document as a successful cache fill.
      if (!res.writableEnded) res.destroy(err instanceof Error ? err : undefined);
      return;
    }
    // A generic error fallback is not proof that a localized entity is ready
    // for indexing, even when the production wrapper started as indexable.
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    // Fallback: serve template with defaults
    try {
      const template = getTemplate();
      const fallback = injectMeta(template, {
        title: DEFAULT_TITLE,
        description: DEFAULT_DESC,
        keywords: DEFAULT_KEYWORDS,
        url: BASE,
        image: DEFAULT_IMAGE,
        ogType: "website",
      });
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      return res.status(200).send(fallback);
    } catch {
      return res.status(500).send("Server Error");
    }
  }
}
