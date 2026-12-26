import type { Locale } from "./i18n/locales.js";

/** Wording of the printed order receipt: the animated one on the site and the WhatsApp picture. */
export const RECEIPT_STRINGS = {
  ar: {
    number: "رقم الطلب", items: "المنتجات", subtotal: "المجموع الفرعي", delivery: "التوصيل",
    discount: "الخصم", total: "الإجمالي", payment: "طريقة الدفع / الحالة",
    thanks: "شكرا لتسوقك من AQUAVO", rounding: "تقريب المبلغ",
    cash: "الدفع عند الاستلام", paid: "مدفوع إلكترونياً",
  },
  en: {
    number: "Order number", items: "Items", subtotal: "Subtotal", delivery: "Delivery",
    discount: "Discount", total: "Total", payment: "Payment method / status",
    thanks: "Thank you for shopping with AQUAVO", rounding: "Rounding",
    cash: "Cash on delivery", paid: "Paid online",
  },
  ckb: {
    number: "ژمارەی داواکاری", items: "بەرهەمەکان", subtotal: "کۆی سەرەتایی", delivery: "گەیاندن",
    discount: "داشکاندن", total: "کۆی گشتی", payment: "شێواز / دۆخی پارەدان",
    thanks: "سوپاس بۆ کڕین لە AQUAVO", rounding: "نزیککردنەوەی بڕەکە",
    cash: "پارەدان لە کاتی وەرگرتن", paid: "پارەی ئەلیکترۆنی دراوە",
  },
} as const satisfies Record<Locale, Record<string, string>>;
