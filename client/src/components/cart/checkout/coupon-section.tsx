import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Tag, AlertCircle, CheckCircle2, ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";

const APPLIED_COUPON_STORAGE_KEY = "aquavo_applied_coupon_v1";

interface CouponSectionProps {
    couponCode: string;
    setCouponCode: (code: string) => void;
    applyCoupon: () => void;
    couponError: string;
    couponSuccess: string;
    isApplying?: boolean;
}

export function CouponSection({ couponCode, setCouponCode, applyCoupon, couponError, couponSuccess, isApplying = false }: CouponSectionProps) {
    const { t } = useTranslation("checkout");
    const [isExpanded, setIsExpanded] = useState(false);
    const pendingAppliedCode = useRef("");
    const messageId = couponError ? "coupon-error" : couponSuccess ? "coupon-success" : undefined;

    useEffect(() => {
        try { sessionStorage.removeItem(APPLIED_COUPON_STORAGE_KEY); } catch { /* storage is optional */ }
    }, []);

    useEffect(() => {
        if (!couponSuccess || !pendingAppliedCode.current) return;
        try { sessionStorage.setItem(APPLIED_COUPON_STORAGE_KEY, pendingAppliedCode.current); } catch { /* storage is optional */ }
    }, [couponSuccess]);

    useEffect(() => {
        if (!couponError) return;
        try { sessionStorage.removeItem(APPLIED_COUPON_STORAGE_KEY); } catch { /* storage is optional */ }
    }, [couponError]);

    const requestApplyCoupon = () => {
        pendingAppliedCode.current = couponCode.trim().toUpperCase();
        applyCoupon();
    };

    return (
        <div className="border border-border/60 rounded-lg overflow-hidden">
            <button
                type="button"
                data-track="coupon_toggle"
                onClick={() => setIsExpanded(!isExpanded)}
                className="w-full flex items-center justify-between px-4 py-3 text-sm text-muted-foreground hover:bg-muted/30 transition-colors"
            >
                <span className="flex items-center gap-2">
                    <Tag className="h-4 w-4" />
                    {t("coupon.prompt")}
                </span>
                <ChevronDown className={`h-4 w-4 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
            </button>

            {isExpanded && (
                <div className="px-4 pb-3 space-y-2">
                    <Label htmlFor="coupon-code" className="sr-only">{t("coupon.label")}</Label>
                    <div className="flex gap-2">
                        <Input
                            id="coupon-code"
                            data-clarity-mask="True"
                            placeholder={t("coupon.placeholder")}
                            autoComplete="off"
                            value={couponCode}
                            onChange={(e) => setCouponCode(e.target.value)}
                            className="flex-1 h-11 text-base"
                            dir="ltr"
                            disabled={isApplying}
                            aria-invalid={!!couponError}
                            aria-describedby={messageId}
                        />
                        <Button
                            type="button"
                            data-track="coupon_apply"
                            onClick={requestApplyCoupon}
                            variant="default"
                            size="sm"
                            className="h-11 px-4"
                            disabled={isApplying}
                            aria-busy={isApplying}
                            aria-disabled={isApplying}
                        >
                            {isApplying ? t("coupon.checking") : t("coupon.apply")}
                        </Button>
                    </div>
                    {couponError && (
                        <p id="coupon-error" role="alert" className="text-xs text-destructive flex items-center gap-1">
                            <AlertCircle className="h-3 w-3 flex-shrink-0" />
                            {couponError}
                        </p>
                    )}
                    {couponSuccess && (
                        <p id="coupon-success" role="status" aria-live="polite" className="text-xs text-green-600 dark:text-green-400 flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3 flex-shrink-0" />
                            {couponSuccess}
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}
