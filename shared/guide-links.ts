import { DEFAULT_LOCALE, type Locale } from "./i18n/locales.js";
import { canonicalProductCategory } from "./seo-contract.js";

/**
 * Product and category listings link into the guides.
 *
 * Before this map existed, a crawler that reached a product page found no way
 * onward except back to the category and the storefront root: the 27 guides
 * were reachable only from /guides, the footer and the guides' own cross-links.
 * The catalogue and the editorial library were two islands.
 *
 * The label of each link is the guide's own <h1>, verbatim. Nothing here
 * describes a product, claims a specification, or asserts that a guide is
 * about a particular item — the mapping is category-level, which is the level
 * at which the relationship is actually true, and the link text is the guide's
 * own words rather than a sales line written around it.
 */
export const GUIDE_LINK_LABELS: Readonly<Record<string, string>> = Object.freeze({
  "/guides/5-mistakes": "أخطاء المبتدئين بأحواض الزينة وكيف تتجنبها",
  "/guides/algae-control": "السيطرة على طحالب الحوض",
  "/guides/aquarium-decor-stones-guide": "دليل ديكور وأحجار أحواض الزينة في العراق",
  "/guides/aquarium-maintenance-checklist": "قائمة صيانة حوض السمك",
  "/guides/aquarium-salt": "ملح الأحواض: الاستخدام الصحيح",
  "/guides/aquarium-water-test-guide": "فحص ماء الحوض: الأمونيا والنتريت والنترات وpH",
  "/guides/aquarium-weekly-maintenance": "جدول صيانة أسبوعي لحوض السمك",
  "/guides/cloudy-water-causes": "ليش ماء الحوض يصير عكر؟",
  "/guides/eco-friendly": "دورة النيتروجين والعناية بالحوض",
  "/guides/essential-tools": "الأدوات الأساسية لكل صاحب حوض",
  "/guides/feeding-table": "جدول تغذية أسماك الحوض",
  "/guides/filter-choice": "كيف تختار فلتر مناسب لحوض السمك",
  "/guides/filter-maintenance": "شلون تنظف فلتر الحوض صح؟",
  "/guides/filter-media": "وسائط الفلتر وترتيبها الصحيح",
  "/guides/fish-gasping-surface": "ليش السمك يصعد للسطح؟",
  "/guides/fish-hiding": "أسباب اختفاء السمك",
  "/guides/happy-fish-signs": "علامات السمك الصحي",
  "/guides/heater-choice": "كيف تختار سخان (هيتر) مناسب لحجم الحوض",
  "/guides/new-aquarium-setup-iraq": "دليل تجهيز حوض سمك جديد في العراق خطوة بخطوة",
  "/guides/quarantine": "حوض العزل",
  "/guides/tank-rescue-plan": "خطة إنقاذ الحوض في ثلاثين يوماً",
  "/guides/temperature-guide": "درجة حرارة حوض السمك",
  "/guides/treatment-basics": "أساسيات العلاج قبل الدواء",
  "/guides/water-change-schedule": "جدول تغيير ماء الحوض",
  "/guides/water-conditioner-guide": "مزيل الكلور لماء الحوض ولماذا هو ضروري",
  "/guides/water-myths": "خرافات عن ماء الحوض",
  "/guides/white-scale": "الترسبات البيضاء على زجاج الحوض",
});

/**
 * Which guides belong on which category, keyed by the canonical category value
 * (the same eleven in AQUAVO_PRODUCT_CATEGORIES).
 *
 * Each list is short on purpose. The point is a reader who is looking at a
 * heater and wants to know what temperature to set it to, not a link farm: a
 * guide appears under a category only when someone shopping that category
 * would plausibly need it before or right after buying.
 */
export const CATEGORY_GUIDE_LINKS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "الفلترة والتنقية": Object.freeze([
    "/guides/filter-choice",
    "/guides/filter-media",
    "/guides/filter-maintenance",
    "/guides/cloudy-water-causes",
    "/guides/eco-friendly",
  ]),
  "التحكم بالحرارة": Object.freeze([
    "/guides/heater-choice",
    "/guides/temperature-guide",
    "/guides/happy-fish-signs",
    "/guides/new-aquarium-setup-iraq",
  ]),
  "الإضاءة": Object.freeze([
    "/guides/algae-control",
    "/guides/aquarium-decor-stones-guide",
    "/guides/new-aquarium-setup-iraq",
  ]),
  "معالجة المياه": Object.freeze([
    "/guides/water-conditioner-guide",
    "/guides/treatment-basics",
    "/guides/aquarium-water-test-guide",
    "/guides/aquarium-salt",
    "/guides/water-myths",
  ]),
  "طعام الأسماك": Object.freeze([
    "/guides/feeding-table",
    "/guides/happy-fish-signs",
    "/guides/5-mistakes",
    "/guides/water-change-schedule",
  ]),
  "تربة وديكور": Object.freeze([
    "/guides/aquarium-decor-stones-guide",
    "/guides/cloudy-water-causes",
    "/guides/new-aquarium-setup-iraq",
    "/guides/algae-control",
  ]),
  "التهوية والأكسجين": Object.freeze([
    "/guides/fish-gasping-surface",
    "/guides/temperature-guide",
    "/guides/happy-fish-signs",
    "/guides/eco-friendly",
  ]),
  "الصيانة والتنظيف": Object.freeze([
    "/guides/aquarium-weekly-maintenance",
    "/guides/aquarium-maintenance-checklist",
    "/guides/water-change-schedule",
    "/guides/white-scale",
    "/guides/algae-control",
  ]),
  "العزل والتفريخ": Object.freeze([
    "/guides/quarantine",
    "/guides/tank-rescue-plan",
    "/guides/fish-hiding",
    "/guides/happy-fish-signs",
  ]),
  "الفحص والمراقبة": Object.freeze([
    "/guides/aquarium-water-test-guide",
    "/guides/water-myths",
    "/guides/treatment-basics",
    "/guides/cloudy-water-causes",
  ]),
  "أحواض": Object.freeze([
    "/guides/new-aquarium-setup-iraq",
    "/guides/essential-tools",
    "/guides/5-mistakes",
    "/guides/aquarium-weekly-maintenance",
  ]),
});

const LOCALIZED_GUIDE_LABELS: Record<"en" | "ckb", Readonly<Record<string, string>>> = {
  "en": {
    "/guides/5-mistakes": "Beginner aquarium mistakes and how to avoid them",
    "/guides/algae-control": "Controlling aquarium algae",
    "/guides/aquarium-decor-stones-guide": "Aquarium decor and stones in Iraq",
    "/guides/aquarium-maintenance-checklist": "Aquarium maintenance checklist",
    "/guides/aquarium-salt": "Aquarium salt: correct use",
    "/guides/aquarium-water-test-guide": "Testing aquarium water: ammonia, nitrite, nitrate and pH",
    "/guides/aquarium-weekly-maintenance": "Weekly aquarium maintenance schedule",
    "/guides/cloudy-water-causes": "Why is aquarium water cloudy?",
    "/guides/eco-friendly": "The nitrogen cycle and aquarium care",
    "/guides/essential-tools": "Essential tools for every aquarium owner",
    "/guides/feeding-table": "Aquarium fish feeding schedule",
    "/guides/filter-choice": "How to choose an aquarium filter",
    "/guides/filter-maintenance": "How to clean an aquarium filter",
    "/guides/filter-media": "Filter media and the correct order",
    "/guides/fish-gasping-surface": "Why are fish gasping at the surface?",
    "/guides/fish-hiding": "Why fish hide",
    "/guides/happy-fish-signs": "Signs of healthy fish",
    "/guides/heater-choice": "How to choose a heater for your aquarium",
    "/guides/new-aquarium-setup-iraq": "Setting up a new aquarium in Iraq, step by step",
    "/guides/quarantine": "The quarantine tank",
    "/guides/tank-rescue-plan": "A 30-day aquarium recovery plan",
    "/guides/temperature-guide": "Aquarium water temperature",
    "/guides/treatment-basics": "Treatment basics before medication",
    "/guides/water-change-schedule": "Aquarium water-change schedule",
    "/guides/water-conditioner-guide": "Aquarium dechlorinator and why it matters",
    "/guides/water-myths": "Aquarium water myths",
    "/guides/white-scale": "White deposits on aquarium glass"
  },
  "ckb": {
    "/guides/5-mistakes": "هەڵەکانی دەستپێکەران لە حەوزی ماسی و چۆنیەتی خۆپاراستن لێیان",
    "/guides/algae-control": "کۆنترۆڵکردنی قەوزەی حەوز",
    "/guides/aquarium-decor-stones-guide": "ڕێنمایی دیکۆر و بەردی حەوز لە عێراق",
    "/guides/aquarium-maintenance-checklist": "لیستی چاودێری حەوزی ماسی",
    "/guides/aquarium-salt": "خوێی حەوز: بەکارهێنانی دروست",
    "/guides/aquarium-water-test-guide": "پشکنینی ئاوی حەوز: ئەمۆنیا، نایترایت، نایترات و pH",
    "/guides/aquarium-weekly-maintenance": "خشتەی چاودێری هەفتانەی حەوز",
    "/guides/cloudy-water-causes": "بۆچی ئاوی حەوز لێڵ دەبێت؟",
    "/guides/eco-friendly": "سووڕی نایترۆجین و چاودێری حەوز",
    "/guides/essential-tools": "پێداویستییە سەرەکییەکان بۆ هەر خاوەن حەوزێک",
    "/guides/feeding-table": "خشتەی خواردنی ماسییەکانی حەوز",
    "/guides/filter-choice": "چۆن فلتەری گونجاو بۆ حەوز هەڵبژێریت",
    "/guides/filter-maintenance": "چۆن فلتەری حەوز پاک بکەیتەوە",
    "/guides/filter-media": "ماددەی فلتەر و ڕیزبەندیی دروستی",
    "/guides/fish-gasping-surface": "بۆچی ماسی لە ڕووی ئاو هەناسە دەدات؟",
    "/guides/fish-hiding": "بۆچی ماسی خۆی دەشارێتەوە",
    "/guides/happy-fish-signs": "نیشانەکانی ماسی تەندروست",
    "/guides/heater-choice": "چۆن گەرمکەرەوەی گونجاو بۆ حەوز هەڵبژێریت",
    "/guides/new-aquarium-setup-iraq": "ئامادەکردنی حەوزێکی نوێ لە عێراق، هەنگاو بە هەنگاو",
    "/guides/quarantine": "حەوزی جیاکردنەوە",
    "/guides/tank-rescue-plan": "پلانی چاککردنەوەی حەوز لە 30 ڕۆژدا",
    "/guides/temperature-guide": "پلەی گەرمی ئاوی حەوز",
    "/guides/treatment-basics": "بنەماکانی چارەسەر پێش دەرمان",
    "/guides/water-change-schedule": "خشتەی گۆڕینی ئاوی حەوز",
    "/guides/water-conditioner-guide": "لابەری کلۆری ئاوی حەوز و گرنگییەکەی",
    "/guides/water-myths": "باوەڕە هەڵەکان دەربارەی ئاوی حەوز",
    "/guides/white-scale": "نیشتووە سپییەکان لەسەر شووشەی حەوز"
  }
};

export function guideLinksHeading(locale: Locale = "ar"): string {
  return locale === "en" ? "Related guides" : locale === "ckb" ? "ڕێنماییە پەیوەندیدارەکان" : GUIDE_LINKS_HEADING;
}

export type GuideLink = { href: string; label: string };

/**
 * Guides the server renders in Arabic and the app has no page for.
 *
 * Opening one from inside the app showed the shopper "page not found": the
 * filter category linked to "how to clean the filter" and the link ended in a
 * 404 until the page was reloaded (seen on the live site, 2026-12-27). They need a
 * full page load, and they do not exist in English or Kurdish at all.
 * Kept as a short list because this module ships with every product page;
 * guide-search-meta.test.ts holds it equal to the real set.
 */
export const SERVER_ONLY_GUIDES: ReadonlySet<string> = new Set([
  "/guides/aquarium-maintenance-checklist",
  "/guides/aquarium-weekly-maintenance",
  "/guides/cloudy-water-causes",
  "/guides/filter-maintenance",
  "/guides/fish-gasping-surface",
  "/guides/water-conditioner-guide",
]);

/**
 * The guides for a category, ready to render. Accepts anything
 * canonicalProductCategory accepts, so an English alias resolves the same way
 * the category URL itself does. An unknown category yields nothing rather than
 * a default list — a page that shows guides picked for some other category is
 * worse than a page that shows none.
 */
export function guidesForCategory(category: string | null | undefined, locale: Locale = "ar"): GuideLink[] {
  const canonical = canonicalProductCategory(category);
  if (!canonical) return [];
  const paths = CATEGORY_GUIDE_LINKS[canonical];
  if (!paths) return [];
  return paths.filter((href) => locale === DEFAULT_LOCALE || !SERVER_ONLY_GUIDES.has(href)).map((href) => ({ href, label: (locale === "ar" ? GUIDE_LINK_LABELS[href] : LOCALIZED_GUIDE_LABELS[locale][href]) ?? GUIDE_LINK_LABELS[href] ?? href }));
}

/** Heading used above the block, wherever it is rendered. */
export const GUIDE_LINKS_HEADING = "أدلة مرتبطة";

/**
 * The one product category a guide is about, for the "منتجات مرتبطة" block
 * on the guide itself.
 *
 * Search Console (90 days to 2026-09-19): guides earned 60% of the site's
 * impressions and linked onward only to a category listing. A reader who
 * has just learned how to choose a heater was shown no heater. This is the
 * reverse of CATEGORY_GUIDE_LINKS, curated by hand because several guides
 * belong to more than one category and the block should show the one the
 * reader came to solve. A guide with no natural category (water myths,
 * happy-fish signs) shows nothing rather than a guess.
 */
export const GUIDE_PRIMARY_CATEGORY: Readonly<Record<string, string>> = Object.freeze({
  "/guides/filter-choice": "الفلترة والتنقية",
  "/guides/filter-media": "الفلترة والتنقية",
  "/guides/filter-maintenance": "الفلترة والتنقية",
  "/guides/cloudy-water-causes": "الفلترة والتنقية",
  "/guides/heater-choice": "التحكم بالحرارة",
  "/guides/temperature-guide": "التحكم بالحرارة",
  "/guides/algae-control": "الإضاءة",
  "/guides/water-conditioner-guide": "معالجة المياه",
  "/guides/treatment-basics": "معالجة المياه",
  "/guides/aquarium-salt": "معالجة المياه",
  "/guides/eco-friendly": "معالجة المياه",
  "/guides/feeding-table": "طعام الأسماك",
  "/guides/aquarium-decor-stones-guide": "تربة وديكور",
  "/guides/fish-gasping-surface": "التهوية والأكسجين",
  "/guides/aquarium-weekly-maintenance": "الصيانة والتنظيف",
  "/guides/aquarium-maintenance-checklist": "الصيانة والتنظيف",
  "/guides/water-change-schedule": "الصيانة والتنظيف",
  "/guides/white-scale": "الصيانة والتنظيف",
  "/guides/quarantine": "العزل والتفريخ",
  "/guides/tank-rescue-plan": "العزل والتفريخ",
  "/guides/aquarium-water-test-guide": "الفحص والمراقبة",
  "/guides/new-aquarium-setup-iraq": "أحواض",
  "/guides/essential-tools": "الصيانة والتنظيف",
  "/guides/5-mistakes": "الفحص والمراقبة",
});

/** The product category for a guide path, or undefined when it has none. */
export function productCategoryForGuide(path: string): string | undefined {
  return GUIDE_PRIMARY_CATEGORY[path.replace(/\/+$/, "")];
}

/**
 * Only products independently checked for the specific guide's purpose may
 * appear in these sensitive recommendation blocks. A broad category includes
 * medications and bacteria starters which are NOT dechlorinators.
 *
 * Audit 2026-10-20: yyh-039 is sold as a chlorine remover. No claim about
 * chloramine removal is made unless the supplier label verifies it.
 */
const GUIDE_PRODUCT_ALLOWLISTS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  "/guides/water-conditioner-guide": Object.freeze(["yyh-039"]),
});

export function approvedProductSlugsForGuide(path: string): readonly string[] | undefined {
  return GUIDE_PRODUCT_ALLOWLISTS[path.split("?", 1)[0].replace(/\/+$/, "")];
}

/** Apply the same relevance rule to the crawler page and interactive cards. */
export function productsAppropriateForGuide<T extends { slug?: string | null }>(
  path: string,
  products: readonly T[],
): T[] {
  const approved = approvedProductSlugsForGuide(path);
  if (!approved) return [...products];
  return products.filter((product) => Boolean(product.slug) && approved.includes(String(product.slug)));
}

/** Heading above the guide's product block, wherever it is rendered. */
export const GUIDE_PRODUCTS_HEADING = "منتجات مرتبطة بهذا الدليل";

const GUIDE_PRODUCTS_HEADINGS: Readonly<Record<Locale, string>> = {
  ar: GUIDE_PRODUCTS_HEADING,
  en: "Products related to this guide",
  ckb: "بەرهەمە پەیوەندیدارەکان بەم ڕێنماییە",
};

export function guideProductsHeading(locale: Locale = DEFAULT_LOCALE): string {
  return GUIDE_PRODUCTS_HEADINGS[locale] ?? GUIDE_PRODUCTS_HEADING;
}
