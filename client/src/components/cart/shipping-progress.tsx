import { formatIQD } from "@/lib/utils";
import { DELIVERY_DAYS } from "@/lib/constants/shipping";
import { useShippingFee } from "@/contexts/shipping-fee-context";
import { deliveryFeeForOrder, FREE_DELIVERY_OVER_IQD } from "@shared/store-policy";
import { useTranslation } from "react-i18next";
import { Truck } from "lucide-react";

/** Mentioned only when free delivery is within reach; far from it, the plain rule is enough. */
const ALMOST_FROM_IQD = FREE_DELIVERY_OVER_IQD * 0.7;

export function ShippingProgress({ goodsTotal }: { goodsTotal: number }) {
  const { t } = useTranslation("checkout");
  const shippingFee = useShippingFee();
  const isFree = deliveryFeeForOrder(goodsTotal, shippingFee) === 0;

  return (
    <div className="flex items-start gap-3 rounded-xl border border-primary/10 bg-primary/[0.045] p-4">
      <Truck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
      {isFree ? (
        <p className="text-sm font-semibold leading-6 text-primary">{t("shippingProgress.free", { days: DELIVERY_DAYS })}</p>
      ) : (
        <p className="text-sm leading-6 text-muted-foreground">
          {t("shippingProgress.feeLabel")}
          <span className="font-semibold text-primary">{formatIQD(shippingFee)}</span>{" "}
          {t("shippingProgress.everywhere", { days: DELIVERY_DAYS })}{" "}
          {goodsTotal >= ALMOST_FROM_IQD && goodsTotal < FREE_DELIVERY_OVER_IQD
            ? <span className="font-semibold text-primary">{t("shippingProgress.almost", { left: formatIQD(FREE_DELIVERY_OVER_IQD - goodsTotal) })}</span>
            : t("shippingProgress.rule", { limit: formatIQD(FREE_DELIVERY_OVER_IQD) })}
        </p>
      )}
    </div>
  );
}
