/**
 * "أريد قياس ثاني" على صفحة الحوض.
 *
 * أغلب قياسات الحوض الجاهز تخلص، والزبون اللي يريد 80 سم كان يطلع بدون ما يعرف إن AQUAVO تسوي تفصال.
 * الزبون يكتب القياس، ونفتح واتساب برسالة جاهزة بيها القياس. ماكو سعر هنا: سعر التفصال يحدده المالك.
 */
import { useId, useState } from "react";
import { MessageCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { WhatsAppLink } from "@/components/whatsapp-link";
import type { Product, ProductVariant } from "@/types";

const SIZE = /\d+\s*[×xX]\s*\d+\s*[×xX]\s*\d+/;
const NOT_A_TANK = /قاعدة|غطا|حامل|خلفية/;

/** حوض حقيقي ببيعه قياسات (طول×عرض×ارتفاع)، مو ملحق داخل قسم الأحواض */
export function isGlassTankProduct(product: Pick<Product, "name" | "category"> & { variants?: ProductVariant[] | null }): boolean {
  return product.category === "أحواض"
    && product.name.trim().startsWith("حوض")
    && !NOT_A_TANK.test(product.name)
    && (product.variants ?? []).some((variant) => SIZE.test(variant.label ?? ""));
}

/** أرقام عربية أو إنكليزية، من 10 لـ 300 سم. غيرها ما نحسبه قياس */
export function parseTankSide(value: string): number | null {
  const digits = value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).trim();
  if (!/^\d{2,3}$/.test(digits)) return null;
  const cm = Number(digits);
  return cm >= 10 && cm <= 300 ? cm : null;
}

type Side = "length" | "width" | "height";
const SIDES: Side[] = ["length", "width", "height"];

export function CustomTankRequest({ productId, productName, category }: { productId: string; productName: string; category?: string }) {
  const { t } = useTranslation("product");
  const titleId = useId();
  const [draft, setDraft] = useState<Record<Side, string>>({ length: "", width: "", height: "" });
  const [length, width, height] = SIDES.map((side) => parseTankSide(draft[side]));
  const complete = length !== null && width !== null && height !== null;
  // الأرقام تبقى بترتيبها (طول×عرض×ارتفاع) داخل النص العربي
  const size = complete ? `\u2066${length}×${width}×${height}\u2069` : "";
  const liters = complete ? Math.round((length * width * height) / 1000) : null;

  return (
    <section aria-labelledby={titleId} className="mb-6 rounded-lg border border-border p-4" data-testid="custom-tank-request">
      <h2 id={titleId} className="text-base font-semibold">{t("customTank.title")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("customTank.text")}</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {SIDES.map((side) => (
          <label key={side} className="flex min-w-0 flex-col gap-1">
            <span className="text-sm text-muted-foreground">{t(`customTank.${side}`)}</span>
            <span className="flex items-center rounded-md border border-input bg-background focus-within:ring-2 focus-within:ring-ring">
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={3}
                value={draft[side]}
                onChange={(event) => setDraft((current) => ({ ...current, [side]: event.target.value }))}
                aria-label={t("customTank.sideAria", { side: t(`customTank.${side}`) })}
                className="h-11 w-full min-w-0 bg-transparent px-3 text-base font-semibold tabular-nums outline-none focus-visible:outline-none!"
              />
              <span aria-hidden="true" className="pe-2 text-xs text-muted-foreground">{t("customTank.cm")}</span>
            </span>
          </label>
        ))}
      </div>
      <p className="mt-2 min-h-5 text-sm text-muted-foreground" aria-live="polite">
        {liters !== null ? t("customTank.liters", { liters }) : ""}
      </p>
      <WhatsAppLink
        source="custom_tank"
        productId={productId}
        productName={productName}
        category={category}
        message={complete ? t("customTank.message", { size }) : t("customTank.messageNoSize")}
        className="mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-md border border-primary px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary/5"
      >
        <MessageCircle className="h-4 w-4" aria-hidden="true" />
        {complete ? t("customTank.askSize") : t("customTank.ask")}
      </WhatsAppLink>
    </section>
  );
}
