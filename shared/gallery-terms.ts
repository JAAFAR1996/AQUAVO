/**
 * The published rules for the community gallery.
 *
 * /community-gallery is two things at once. The gallery itself is customer
 * submissions read from /api/gallery behind an auth context, so it cannot be
 * rendered statically and is not what a search engine should be indexing. The
 * terms of entry and the prizes are fixed, published business rules, and a
 * crawler was shown neither: the route served 20 substantive words where a
 * visitor reads 114.
 *
 * The strings live here so the page and the crawler view read the same rules.
 * Only the wording moves; the page keeps its own icons and layout, and the
 * decorative emoji stay in the component rather than entering published content.
 */
export const GALLERY_ENTRY_TERMS: readonly string[] = Object.freeze([
  "الصورة يجب أن تكون لحوض أسماك حقيقي تملكه",
  "جودة الصورة واضحة (دقة عالية)",
  "يمكنك المشاركة مرة واحدة شهرياً",
  "الصور تخضع للمراجعة قبل النشر",
  "الفائز يُختار من قبل إدارة AQUAVO",
]);

export const GALLERY_PRIZES: readonly string[] = Object.freeze([
  "كوبون خصم على المنتجات (تحدده الإدارة)",
  "عرض صورتك واسمك في الصفحة الرئيسية",
  "مشاركة حوضك على حسابات AQUAVO",
  'شهادة "أفضل حوض الشهر"',
]);

/** The same rules, in the same order, for Sorani and English readers. */
export const GALLERY_ENTRY_TERMS_BY_LOCALE: Record<"ar" | "ckb" | "en", readonly string[]> = {
  ar: GALLERY_ENTRY_TERMS,
  ckb: [
    "وێنەکە دەبێت هی حەوزێکی ماسیی ڕاستەقینە بێت کە هی خۆتە",
    "وێنەکە ڕوون بێت (وردیی بەرز)",
    "دەتوانیت مانگانە یەک جار بەشداری بکەیت",
    "وێنەکان پێش بڵاوکردنەوە پێداچوونەوەیان بۆ دەکرێت",
    "براوە لەلایەن بەڕێوەبەرایەتی AQUAVO هەڵدەبژێردرێت",
  ],
  en: [
    "The photo must show a real aquarium that you own",
    "The photo must be clear (high resolution)",
    "You can enter once a month",
    "Photos are reviewed before they are published",
    "The winner is chosen by AQUAVO management",
  ],
};

export const GALLERY_PRIZES_BY_LOCALE: Record<"ar" | "ckb" | "en", readonly string[]> = {
  ar: GALLERY_PRIZES,
  ckb: [
    "کۆپۆنی داشکاندن بۆ بەرهەمەکان (بەڕێوەبەرایەتی دیاری دەکات)",
    "پیشاندانی وێنە و ناوت لە لاپەڕەی سەرەکی",
    "هاوبەشکردنی حەوزەکەت لە هەژمارەکانی AQUAVO",
    'بڕوانامەی "باشترین حەوزی مانگ"',
  ],
  en: [
    "A discount coupon for products (set by management)",
    "Your photo and name shown on the home page",
    "Your aquarium shared on AQUAVO's accounts",
    'A "Best aquarium of the month" certificate',
  ],
};
