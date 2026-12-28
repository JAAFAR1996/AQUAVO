import type { Locale } from "./i18n/locales";
import { AQUAVO_FAQ_GROUPS, type FaqGroup } from "./faq-content";

/**
 * The same FAQ for Sorani and English readers. Same groups, same order, same
 * promises as `faq-content.ts`: change an answer there and change it here.
 */
const FAQ_GROUPS_CKB: readonly FaqGroup[] = [
  {
    id: "delivery",
    title: "داواکاری و گەیاندن",
    items: [
      { question: "AQUAVO بۆ کوێ دەگەیەنێت؟", answer: "لە ماوەی 24 بۆ 48 کاتژمێردا بۆ هەموو عێراق دەگەیەنین. کرێی گەیاندن پێش پشتڕاستکردنەوەی داواکاری بە ڕوونی پیشان دەدرێت، و گەیاندن خۆڕاییە بۆ داواکاریی سەرووی 100,000 د.ع." },
      { question: "چۆن پارە بدەم؟", answer: "دەتوانیت لە کاتی وەرگرتن بە کاش پارە بدەیت، یان بە ئەلیکترۆنی لە ڕێگەی دەروازەی پارەدانەوە لە کاتی تەواوکردنی داواکاری. زانیاریی کارتەکەت لە دەروازەی پارەدان دەنووسیت و AQUAVO هەڵیناگرێت." },
      { question: "چۆن بەدواداچوونی داواکارییەکەم بکەم؟", answer: "لاپەڕەی بەدواداچوونی داواکاری بە ژمارەی داواکاری و ژمارەی مۆبایل بەکاربهێنە. ئەگەر پێویستت بە یارمەتی بوو، پشتگیری 24/7 بەردەستە." },
    ],
  },
  {
    id: "products",
    title: "بەرهەم و هەڵبژاردن",
    items: [
      { question: "AQUAVO چی دەفرۆشێت؟", answer: "کەرەستە و پێداویستییەکانی حەوز دەفرۆشین، وەک فلتەر، گەرمکەرەوە، ڕووناکی، خۆراک، دیکۆر و چارەسەری ئاو. ماسیی زیندوو، زیندەوەری زیندوو یان ڕووەکی ئاویی زیندوو نافرۆشین." },
      { question: "چۆن بزانم پارچەکە بۆ حەوزەکەم گونجاوە؟", answer: "تایبەتمەندییەکان لە لاپەڕەی بەرهەمەکەدا بپشکنە، یان قەبارەی حەوز و جۆری بەکارهێنانمان بۆ بنێرە تا هەڵبژاردەی گونجاوت بەبێ گومان بۆ ڕێک بخەین." },
      { question: "چۆن فلتەری گونجاو هەڵبژێرم؟", answer: "لە قەبارەی حەوز و ژمارەی ماسی و باری بایۆلۆجییەوە دەست پێ بکە، پاشان لێشاوی ڕاستەقینە و شوێنی ماددەی فلتەر بەراورد بکە، نەک تەنها ژمارەی لیترە نووسراوەکان." },
      { question: "چۆن گەرمکەرەوە هەڵبژێرم؟", answer: "هەڵبژاردنی گەرمکەرەوە بە قەبارەی حەوز و جیاوازیی پلەی گەرمیی نێوان ئاو و ژوورەوە بەندە، و پێویستە پلەی گەرمی بە گەرمیپێوێکی سەربەخۆ چاودێری بکرێت." },
      { question: "ئایا هەموو بەرهەمەکان بەڵگەنامەی YEE یان هەیە؟", answer: "نەخێر. بەڵگەنامەی YEE تەنها تایبەتە بەو بەرهەمانەی YEE کە بۆ AQUAVO عێراق دابین دەکرێن، و براندەکانی تر بە خۆکاری ناگرێتەوە." },
    ],
  },
  {
    id: "receiving",
    title: "کێشەکانی وەرگرتن",
    items: [
      { question: "ئەگەر بەرهەمەکە بە زیانلێکەوتوویی یان هەڵە گەیشت چی بکەم؟", answer: "هەر کە کێشەکەت بینی، ژمارەی داواکاری و وێنەی ڕوون بنێرە. دۆخی زیان یان کەموکوڕی یان ناگونجان دەپشکنین و بەپێی سیاسەتەکە چارەسەر ڕێک دەخەین." },
      { question: "ئایا هەموو ئامێرێک 6 مانگ گەرەنتیی هەیە؟", answer: "نەخێر. گەرەنتیی سنوورداری AQUAVO تەنها ئەو بەرهەمە کارەبایییە دەگرێتەوە کە گەرەنتیی هەیە و بە ڕوونی لە لاپەڕەی بەرهەمەکەدا نووسراوە. ئەگەر نەنووسرابوو، بەرهەمەکە بە گەرەنتیدار مەزانە." },
      { question: "کێ گەرەنتیی AQUAVO دابین دەکات؟", answer: "ئەگەر بەرهەمەکە بە ڕوونی گەرەنتیی هەبێت، دابینکەری گەرەنتی AQUAVO / محل المنبع / AL NABEA SHOP ـە، نەک کۆمپانیای YEE بە خۆکاری." },
    ],
  },
  {
    id: "payment",
    title: "پارەدان و پسووڵە",
    items: [
      { question: "ئایا نرخی کۆتایی ڕوونە؟", answer: "پوختەی داواکاری پێش پشتڕاستکردنەوە نرخی بەرهەمەکان و داشکاندن (ئەگەر هەبێت) و کرێی گەیاندن و کۆی گشتی پیشان دەدات." },
      { question: "ئایا دەتوانم دوای پشتڕاستکردنەوە وردەکاریی داواکارییەکەم ببینم؟", answer: "بەڵێ، لاپەڕەی پشتڕاستکردنەوەی داواکاری ژمارەی داواکاری و بەرهەمەکان و بڕی پارە و دۆخی داواکارییەکە پیشان دەدات." },
      { question: "ئایا پشتگیری AQUAVO بە درێژایی ڕۆژ بەردەستە؟", answer: "بەڵێ، پشتگیری AQUAVO 24/7 بەردەستە بۆ پرسیار دەربارەی داواکاری و هەڵبژاردنی کەرەستە." },
    ],
  },
];

const FAQ_GROUPS_EN: readonly FaqGroup[] = [
  {
    id: "delivery",
    title: "Ordering and delivery",
    items: [
      { question: "Where does AQUAVO deliver?", answer: "We deliver across Iraq within 24 to 48 hours. The delivery fee is shown clearly before you confirm, and delivery is free on orders over 100,000 IQD." },
      { question: "How can I pay?", answer: "Pay cash on delivery, or pay electronically through the payment gateway while completing your order. Your card details are entered at the payment gateway and AQUAVO does not store them." },
      { question: "How do I track my order?", answer: "Use the order tracking page with your order number and phone number. If you need help, support is available 24/7." },
    ],
  },
  {
    id: "products",
    title: "Products and choosing",
    items: [
      { question: "What does AQUAVO sell?", answer: "We sell aquarium equipment and supplies such as filters, heaters, lighting, food, decor and water treatment. We do not sell live fish, live animals or live aquatic plants." },
      { question: "How do I know a part suits my aquarium?", answer: "Check the specifications on the product page, or send us your tank size and how you use it, and we will help you find the right option without guesswork." },
      { question: "How do I choose the right filter?", answer: "Start with the tank size, the number of fish and the bioload, then compare real flow and filter media space, not just the litre figure on the box." },
      { question: "How do I choose a heater?", answer: "It depends on the tank size and the temperature difference between the water and the room. Always monitor the temperature with a separate thermometer." },
      { question: "Are all products covered by the YEE document?", answer: "No. The YEE document covers only YEE products supplied to AQUAVO Iraq and does not automatically extend to other brands." },
    ],
  },
  {
    id: "receiving",
    title: "Problems on receipt",
    items: [
      { question: "What if a product arrives damaged or wrong?", answer: "Send your order number and clear photos as soon as you notice the problem. We review the damage, missing item or mismatch and arrange a solution under the policy." },
      { question: "Does every device have a 6-month warranty?", answer: "No. AQUAVO's limited warranty applies only to an approved electrical product when its product page clearly says so. If it is not stated, do not treat the product as covered." },
      { question: "Who provides the AQUAVO warranty?", answer: "When a product is approved and clearly covered, the warranty provider is AQUAVO / محل المنبع / AL NABEA SHOP, not automatically YEE." },
    ],
  },
  {
    id: "payment",
    title: "Payment and invoice",
    items: [
      { question: "Is the final price clear?", answer: "The order summary shows product prices, any discount, the delivery fee and the total before you confirm." },
      { question: "Can I see my order details after confirming?", answer: "Yes. The order confirmation page shows the order number, products, amount and order status." },
      { question: "Is AQUAVO support available all day?", answer: "Yes. AQUAVO support is available 24/7 for questions about orders and choosing equipment." },
    ],
  },
];

export const FAQ_GROUPS_BY_LOCALE: Record<Locale, readonly FaqGroup[]> = {
  ar: AQUAVO_FAQ_GROUPS,
  ckb: FAQ_GROUPS_CKB,
  en: FAQ_GROUPS_EN,
};
