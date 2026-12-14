import { useLocale } from "@/i18n/locale-context";
import { variantDimensionLabel, variantDisplayValue } from "@/lib/variant-display";
import { isVariantActive, isVariantComingSoon, positiveVariantPrice } from "@shared/variant-commerce";
import { useEffect, useMemo, useState } from "react";
import { Check, Palette, Ruler, Sparkles, Tag } from "lucide-react";

import { cn, formatIQD } from "@/lib/utils";
import type { ProductVariant } from "@/types";
import {
  chooseVariantForSelection,
  extractVariantDimensions,
  isDimensionValueAvailable,
  selectionFromVariant,
} from "@/lib/variant-dimensions";
import { useTranslation } from "react-i18next";
import { i18next } from "@/i18n";

interface MultiDimensionVariantSelectorProps {
  variants: ProductVariant[];
  selectedVariantId: string;
  onVariantSelect: (variant: ProductVariant) => void;
  onResolvedVariantSelect?: (variant: ProductVariant) => void;
  comingSoon?: boolean;
}

const AQUARIUM_MEASUREMENTS_BY_MODEL: Record<string, string> = {
  "YXL-003": i18next.t("pages:multi-dimension-variant-selector.s1"),
  "YKK-50": i18next.t("pages:multi-dimension-variant-selector.s2"),
  "YKK-60": i18next.t("pages:multi-dimension-variant-selector.s3"),
  "YEE-1090": i18next.t("pages:multi-dimension-variant-selector.s4"),
  "YCG-40": i18next.t("pages:multi-dimension-variant-selector.s5"),
  "C5-1062": i18next.t("pages:multi-dimension-variant-selector.s6"),
};

function cleanSpecificationValue(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const normalized = String(value).trim();
  return normalized.length > 0 ? normalized : null;
}

function getAquariumModel(variant: ProductVariant): string | null {
  return (
    cleanSpecificationValue(variant.specifications?.الموديل) ??
    cleanSpecificationValue(variant.sku) ??
    cleanSpecificationValue(variant.label)
  );
}

function getAquariumMeasurement(variant: ProductVariant): string | null {
  const directMeasurement =
    cleanSpecificationValue(variant.specifications?.الأبعاد) ??
    cleanSpecificationValue(variant.specifications?.القياسات) ??
    cleanSpecificationValue(variant.specifications?.المقاس);
  if (directMeasurement) return directMeasurement;

  const model = getAquariumModel(variant);
  return model ? AQUARIUM_MEASUREMENTS_BY_MODEL[model] ?? null : null;
}

function getAquariumCapacity(variant: ProductVariant | undefined): string | null {
  const capacity = cleanSpecificationValue(variant?.specifications?.السعة);
  return capacity?.replace(/^~\s*/, "") ?? null;
}

function isAquariumMeasurementSet(variants: ProductVariant[]): boolean {
  return (
    variants.length > 1 &&
    variants.every((variant) => {
      const model = getAquariumModel(variant);
      return Boolean(
        model &&
          AQUARIUM_MEASUREMENTS_BY_MODEL[model] &&
          getAquariumMeasurement(variant) &&
          getAquariumCapacity(variant),
      );
    })
  );
}

function DimensionIcon({ dimensionKey }: { dimensionKey: string }) {
  if (dimensionKey === "اللون") {
    return <Palette className="h-4 w-4 text-muted-foreground" aria-hidden="true" />;
  }
  return <Ruler className="h-4 w-4 text-muted-foreground" aria-hidden="true" />;
}

export function MultiDimensionVariantSelector({
  variants: allVariants,
  selectedVariantId,
  onVariantSelect,
  onResolvedVariantSelect,
  comingSoon = false,
}: MultiDimensionVariantSelectorProps) {
  const { t } = useTranslation("product");
  const { locale, dir } = useLocale();
  const variants = useMemo(() => allVariants.filter(isVariantActive), [allVariants]);
  const dimensions = useMemo(() => extractVariantDimensions(variants), [variants]);
  const selectedVariant = useMemo(
    () => variants.find((variant) => variant.id === selectedVariantId),
    [variants, selectedVariantId],
  );
  const aquariumMeasurementSet = useMemo(
    () => isAquariumMeasurementSet(variants),
    [variants],
  );
  const selectedMeasurement = aquariumMeasurementSet && selectedVariant
    ? getAquariumMeasurement(selectedVariant)
    : null;
  const selectedCapacity = aquariumMeasurementSet
    ? getAquariumCapacity(selectedVariant)
    : null;
  const modelIsSelectableDimension = dimensions.some((dimension) => dimension.key === "الموديل");
  const selectedModel = !aquariumMeasurementSet && !modelIsSelectableDimension
    ? cleanSpecificationValue(selectedVariant?.specifications?.الموديل)
    : null;
  const [selection, setSelection] = useState<Record<string, string>>({});

  useEffect(() => {
    setSelection(selectionFromVariant(selectedVariant, dimensions));
  }, [selectedVariant, dimensions]);

  if (variants.length <= 1 || (!aquariumMeasurementSet && dimensions.length < 2)) return null;

  const selectValue = (dimensionKey: string, value: string) => {
    const nextSelection = { ...selection, [dimensionKey]: value };
    const nextVariant = chooseVariantForSelection(
      variants,
      nextSelection,
      dimensions,
      dimensionKey,
    );
    if (!nextVariant) return;

    setSelection(selectionFromVariant(nextVariant, dimensions));
    // Other dimensions may have been inferred from one click.
    (onResolvedVariantSelect ?? onVariantSelect)(nextVariant);
  };

  return (
    <div className="space-y-5 rounded-xl border border-border bg-card p-4" dir={dir}>
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
        <span className="text-sm font-bold">{t("variants.chooseSpecs")}</span>
      </div>

      {aquariumMeasurementSet ? (
        <>
          <fieldset className="space-y-2.5">
            <legend id="aquarium-measurements" className="flex items-center gap-2 text-sm font-medium">
              <Ruler className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <span>{t("variants.measurements")}</span>
              {selectedMeasurement && (
                <span className="font-bold text-primary">: {variantDisplayValue(selectedMeasurement, locale)}</span>
              )}
            </legend>

            {/* The wrapping <fieldset> already exposes role="group" named by its
                <legend>; repeating it here would announce the dimension twice. */}
            <div className="flex flex-wrap gap-2">
              {variants.map((variant) => {
                const measurement = getAquariumMeasurement(variant);
                if (!measurement) return null;

                const selected = variant.id === selectedVariant?.id;
                const available = variant.stock > 0;

                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => onVariantSelect(variant)}
                    aria-pressed={selected}
                    aria-label={!available ? (comingSoon || isVariantComingSoon(variant)) ? `${t("variants.measurementAria", { value: variantDisplayValue(measurement, locale) })} — ${t("price.soon")}` : t("variants.measurementUnavailableAria", { value: variantDisplayValue(measurement, locale) }) : t("variants.measurementAria", { value: variantDisplayValue(measurement, locale) })}
                    className={cn(
                      "min-h-11 rounded-full border-2 px-4 py-2 text-sm font-medium transition-colors",
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-foreground hover:border-primary/50",
                      !available && "opacity-70",
                    )}
                  >
                    {selected && <Check className="ml-1 inline h-3.5 w-3.5" aria-hidden="true" />}
                    {variantDisplayValue(measurement, locale)}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {selectedCapacity && (
            <div className="flex items-center justify-between rounded-lg border border-border bg-background px-4 py-3 text-sm" aria-live="polite">
              <span className="text-muted-foreground">{t("variants.capacity")}</span>
              <span className="font-bold text-primary">{variantDisplayValue(selectedCapacity, locale)}</span>
            </div>
          )}
        </>
      ) : (
        <>
          {dimensions.map((dimension) => {
            const selectedValue = selection[dimension.key];
            const labelId = `variant-dimension-${dimension.key}`;

            return (
              <fieldset key={dimension.key} className="space-y-2.5">
                <legend id={labelId} className="flex items-center gap-2 text-sm font-medium">
                  <DimensionIcon dimensionKey={dimension.key} />
                  <span>{variantDimensionLabel(dimension.key, locale)}</span>
                  {selectedValue && <span className="font-bold text-primary">: {variantDisplayValue(selectedValue, locale)}</span>}
                </legend>

                {/* See above: the <fieldset>/<legend> pair is the group. */}
                <div className="flex flex-wrap gap-2">
                  {dimension.values.map((value) => {
                    const selected = selectedValue === value;
                    const available = isDimensionValueAvailable({
                      variants,
                      dimensionKey: dimension.key,
                      value,
                    });

                    return (
                      <button
                        key={value}
                        type="button"
                        onClick={() => selectValue(dimension.key, value)}
                            aria-pressed={selected}
                        aria-label={!available ? (comingSoon || variants.some(v => isVariantComingSoon(v) && String(v.specifications?.[dimension.key]) === value)) ? `${t("variants.dimensionAria", { label: variantDimensionLabel(dimension.key, locale), value: variantDisplayValue(value, locale) })} — ${t("price.soon")}` : t("variants.dimensionUnavailableAria", { label: variantDimensionLabel(dimension.key, locale), value: variantDisplayValue(value, locale) }) : t("variants.dimensionAria", { label: variantDimensionLabel(dimension.key, locale), value: variantDisplayValue(value, locale) })}
                        className={cn(
                          "min-h-11 rounded-full border-2 px-4 py-2 text-sm font-medium transition-colors",
                          selected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-foreground hover:border-primary/50",
                          !available && "opacity-70",
                        )}
                      >
                        {selected && <Check className="ml-1 inline h-3.5 w-3.5" aria-hidden="true" />}
                        {variantDisplayValue(value, locale)}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}

          {selectedModel && (
            <div className="flex items-center justify-between rounded-lg border border-border bg-background px-4 py-3 text-sm" aria-live="polite">
              <span className="text-muted-foreground">{t("variants.modelLabel")}</span>
              <span className="font-bold text-foreground">{selectedModel}</span>
            </div>
          )}
        </>
      )}

      {selectedVariant && (
        <div className="grid gap-2 border-t border-border pt-4 text-sm sm:grid-cols-2" aria-live="polite">
          <div className="flex items-center gap-2">
            <Tag className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <span className="text-muted-foreground">{t("variants.price")}</span>
            <span className="font-bold text-primary">{positiveVariantPrice(selectedVariant.price) !== null && selectedVariant.priceStatus !== "pending" ? formatIQD(Number(selectedVariant.price)) : t("price.pending")}</span>
          </div>
          <div className="flex items-center gap-2 sm:justify-end">
            {selectedVariant.stock > 0 ? (
              <>
                <Check className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                <span className="text-emerald-600 dark:text-emerald-400">{t("variants.available", { count: selectedVariant.stock })}</span>
              </>
            ) : (
              <span className="text-destructive">{comingSoon || isVariantComingSoon(selectedVariant) ? t("price.soon") : t("variants.optionUnavailable")}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
