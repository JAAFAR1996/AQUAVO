import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, LoaderCircle, RotateCcw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LOCALES, type Locale } from "@shared/i18n/locales";
import { RECEIPT_STRINGS } from "@shared/receipt-strings";
import { pieceUrls } from "@shared/receipt-pieces";
import { formatLocalizedPrice } from "@/i18n/format";
import { formatIQD } from "@/lib/utils";
import { printPieces } from "@/lib/receipt-pieces";
import { PRINTER_FEED_DURATION, PRINTER_FEED_TIMES, playReceiptPrinterSound } from "@/lib/receipt-printer-audio";

type ReceiptLine = {
  productId: string;
  productName?: string;
  variantLabel?: string;
  quantity: number;
  priceAtPurchase?: string;
  image?: string;
};

interface OrderReceiptPrinterProps {
  orderNumber: string;
  items: ReceiptLine[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  paymentLabel?: string;
  dateLabel?: string;
  locale?: Locale;
  roundingAdjustment?: number;
}

const PIECES_TIMEOUT_MS = 2500;

type PrinterStage = "idle" | "processing" | "printing" | "complete";

const strings = {
  ar: {
    ...RECEIPT_STRINGS.ar,
    receipt: "إيصال الطلب", confirmed: "تم تسجيل الطلب", processing: "جاري تجهيز الإيصال",
    printing: "جاري طباعة الإيصال", complete: "الإيصال جاهز", store: "المتجر", replay: "إعادة عرض الحركة", soundUnavailable: "تعذر تشغيل صوت الطابعة. تأكد من اتصال الإنترنت والصوت بالجهاز وجرب إعادة الحركة.",
  },
  en: {
    ...RECEIPT_STRINGS.en,
    receipt: "Order receipt", confirmed: "Order received", processing: "Preparing receipt",
    printing: "Printing your receipt", complete: "Receipt ready", store: "Shop", replay: "Replay", soundUnavailable: "Printer audio could not start. Check your connection and device volume, then replay.",
  },
  ckb: {
    ...RECEIPT_STRINGS.ckb,
    receipt: "پسووڵەی داواکاری", confirmed: "داواکارییەکەت تۆمار کرا", processing: "ئامادەکردنی پسووڵە",
    printing: "چاپکردنی پسووڵە", complete: "پسووڵە ئامادەیە", store: "فرۆشگا", replay: "دووبارە پیشاندان", soundUnavailable: "دەنگی چاپکەرەکە کار نەکرد. پەیوەندی ئینتەرنێت و دەنگی ئامێرەکەت بپشکنە و دووبارە هەوڵ بدە.",
  },
} as const;

// Mechanical stepper-motion: feed, pause, feed, pause, and finish.
const feedFrames = [
  "translateY(calc(-100% + 2px))", "translateY(-91%)", "translateY(-91%)", "translateY(-81%)", "translateY(-81%)", "translateY(-70%)", "translateY(-70%)",
  "translateY(-58%)", "translateY(-58%)", "translateY(-45%)", "translateY(-45%)", "translateY(-32%)", "translateY(-32%)", "translateY(-20%)",
  "translateY(-20%)", "translateY(-10%)", "translateY(-10%)", "translateY(-3%)", "translateY(-3%)", "translateY(0%)",
];
// Forty tiny serrations on the bottom edge, independent of receipt height.
const toothPoints = Array.from({ length: 80 }, (_, i) => {
  const x = 100 - ((i + 1) * 100) / 80;
  return String(x) + "% " + (i % 2 === 0 ? "100%" : "calc(100% - 4px)");
}).join(", ");
const paperCut = "polygon(0 0,100% 0,100% calc(100% - 4px)," + toothPoints + ")";

/**
 * Post-order visual only. This never starts checkout, changes payment state,
 * creates an invoice, or represents cash-on-delivery as paid.
 */
export function OrderReceiptPrinter({
  orderNumber, items, subtotal, deliveryFee, discount, total, paymentLabel, dateLabel,
  locale, roundingAdjustment = 0,
}: OrderReceiptPrinterProps) {
  const { t, i18n } = useTranslation("orders", { lng: locale });
  const language = locale ?? (i18n.resolvedLanguage ?? i18n.language ?? "ar").split("-")[0];
  const s = strings[language as keyof typeof strings] ?? strings.ar;
  const formatPrice = (amount: number) => locale ? formatLocalizedPrice(amount, locale) : formatIQD(amount);
  const reduced = useReducedMotion();
  const machineRef = useRef<HTMLDivElement>(null);
  // Keep the paper inside the machine until the user can actually see it.
  // The preceding order-summary content can be tall enough to hide the printer
  // below the fold; a mount-time timer would finish before the user scrolls down.
  const [stage, setStage] = useState<PrinterStage>("idle");
  const [runId, setRunId] = useState(0);
  // Sound runs automatically with the receipt; never expose a toggle.
  const [soundError, setSoundError] = useState(false);
  const stopSoundRef = useRef<(() => void) | null>(null);
  const skipEffectSoundRef = useRef(false);
  // The pieces are drawn while the paper is still inside the machine, so its
  // length is final before it feeds. A slow connection prints without them.
  const pieces = pieceUrls(items).join("\n");
  const [drawing, setDrawing] = useState<Awaited<ReturnType<typeof printPieces>>>(null);
  const [drawingReady, setDrawingReady] = useState(pieces === "");

  useEffect(() => {
    if (pieces === "") {
      setDrawing(null);
      setDrawingReady(true);
      return;
    }
    let current = true;
    setDrawingReady(false);
    void printPieces(pieces.split("\n"), PIECES_TIMEOUT_MS).then(result => {
      if (!current) return;
      setDrawing(result);
      setDrawingReady(true);
    });
    return () => { current = false; };
  }, [pieces]);

  const handleSoundUnavailable = () => {
    stopSoundRef.current = null;
    setSoundError(true);
  };

  useEffect(() => () => {
    stopSoundRef.current?.();
    stopSoundRef.current = null;
  }, []);

  const replay = () => {
    stopSoundRef.current?.();
    stopSoundRef.current = null;
    setSoundError(false);
    if (!reduced) {
      // The Replay click lets Web Audio start in this exact user gesture.
      skipEffectSoundRef.current = true;
      stopSoundRef.current = playReceiptPrinterSound(0.65, handleSoundUnavailable);
    }
    setStage("processing");
    setRunId(current => current + 1);
  };

  useEffect(() => {
    if (reduced) {
      setStage("complete");
      return;
    }
    const machine = machineRef.current;
    if (!machine || !drawingReady) return;
    if (typeof IntersectionObserver === "undefined") {
      setRunId(current => current === 0 ? 1 : current);
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setRunId(current => current === 0 ? 1 : current);
        observer.disconnect();
      }
    }, { threshold: 0.45, rootMargin: "0px 0px -8% 0px" });
    observer.observe(machine);
    return () => observer.disconnect();
  }, [orderNumber, reduced, drawingReady]);

  useEffect(() => {
    if (reduced || runId === 0) return;
    if (skipEffectSoundRef.current) {
      skipEffectSoundRef.current = false;
    } else {
      // First automatic receipt print: start audio without requiring a toggle.
      stopSoundRef.current?.();
      stopSoundRef.current = null;
      setSoundError(false);
      // Browsers may legitimately prevent audio on a direct-link landing.
      // Keep that initial automatic attempt silent instead of alarming buyers.
      stopSoundRef.current = playReceiptPrinterSound(0.65);
    }
    setStage("processing");
    // Start with no paper, wait a moment, then feed in clearly separated steps.
    const start = window.setTimeout(() => setStage("printing"), 650);
    // The paper itself sets completion after its keyframe animation ends.
    return () => {
      window.clearTimeout(start);
    };
  }, [runId, reduced, orderNumber]);

  const statusText = stage === "idle" || stage === "processing" ? s.processing : stage === "printing" ? s.printing : s.complete;

  return (
    <section
      className="relative mx-auto flex w-full max-w-[396px] flex-col items-center py-1"
      aria-label={s.receipt}
      data-aqv-receipt
      data-stage={reduced ? "complete" : stage}
      data-animation-run={runId}
      data-audio-mode="automatic"
    >
      {!reduced && (
        <div className="mb-3 flex flex-wrap items-center justify-end gap-2 self-end">
          <button
            type="button"
            onClick={replay}
            aria-label={s.replay}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#0B1E28]/15 bg-[#FFFEFB] px-3 py-1.5 text-xs font-semibold text-[#0B1E28] shadow-sm transition-colors hover:bg-[#F6F4EF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B93A6]"
          >
            <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
            {s.replay}
          </button>
        </div>
      )}
      {soundError && <p role="alert" className="mb-3 max-w-[360px] text-center text-xs font-semibold text-[#A04527]">{s.soundUnavailable}</p>}
      <div ref={machineRef} className="relative z-20 w-full overflow-hidden rounded-[25px] border border-[#181c1e] bg-[#2b3032] px-3 pb-8 pt-3 text-[#F6F4EF] shadow-[0_20px_36px_-20px_rgba(11,30,40,.56),0_6px_14px_-8px_rgba(11,30,40,.3),inset_0_1px_0_rgba(255,255,255,.16)]">
        <div className="relative z-10 flex h-11 items-start justify-between gap-3 px-1">
          <img src="/brand/aquavo-v2-icon.svg" alt="" width={29} height={29} className="h-7 w-7 object-contain" />
          <a href="/" className="rounded-xl border border-white/10 bg-[#43494b] px-3 py-1.5 text-xs font-semibold text-white shadow-[0_3px_0_rgba(0,0,0,.45)] transition-colors hover:bg-[#545b5d] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B93A6]">
            {s.store}
          </a>
        </div>
        <div className="relative z-10 overflow-hidden rounded-[16px] border border-black/35 bg-[#1e2123] px-4 py-4 shadow-[inset_0_2px_12px_rgba(0,0,0,.3)]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-bold">{s.confirmed}</p>
              <p className="mt-1 text-xs text-white/65">{s.receipt}</p>
            </div>
            <div className="min-w-0 shrink-0 text-end">
              <p className="text-xs text-white/65">{s.total}</p>
              <p dir="ltr" className="mt-0.5 text-base font-bold tabular-nums">{formatPrice(total)}</p>
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 text-xs text-white/70" role="status" aria-live="polite">
            <span className="relative grid h-5 w-5 shrink-0 place-items-center">
              <AnimatePresence mode="wait" initial={false}>
                {stage === "complete" ? (
                  <motion.span key="done" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="text-emerald-400">
                    <CheckCircle2 aria-hidden="true" className="h-[18px] w-[18px]" />
                  </motion.span>
                ) : (
                  <motion.span key="working" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    <LoaderCircle aria-hidden="true" className="h-[18px] w-[18px] animate-spin motion-reduce:animate-none" />
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={stage} initial={{ y: reduced ? 0 : 4, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: reduced ? 0 : -4, opacity: 0 }} transition={{ duration: 0.16 }}>
                {statusText}
              </motion.span>
            </AnimatePresence>
          </div>
        </div>
        <div aria-hidden="true" className="absolute inset-x-6 bottom-3 z-30 h-2 rounded bg-[#0b0d0e] shadow-[inset_0_1px_4px_rgba(0,0,0,.9),0_1px_0_rgba(255,255,255,.06)]" />
      </div>

      {/* The sheet emerges from UNDER the printer, not as a floating card. */}
      <div className="relative z-10 -mt-4 w-[calc(80%+3rem)] max-w-full overflow-hidden px-3 pb-5">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-3 top-0 z-20 h-2 bg-[#101517]/70 blur-[5px]" />
        <motion.div
          // Remount the sheet for every Replay, so resetting it never animates
          // upwards in view. Use transform keyframes like the Dqnamo original.
          key={runId}
          initial={reduced ? false : {
            transform: "translateY(calc(-100% + 2px))",
            opacity: 0,
          }}
          animate={{
            transform: reduced || stage === "complete"
              ? "translateY(0%)"
              : stage === "printing"
                ? feedFrames
                : "translateY(calc(-100% + 2px))",
            opacity: reduced || stage === "printing" || stage === "complete" ? 1 : 0,
          }}
          transition={{
            transform: {
              duration: reduced ? 0 : PRINTER_FEED_DURATION,
              ease: "linear",
              times: !reduced && stage === "printing" ? PRINTER_FEED_TIMES : undefined,
            },
            opacity: { duration: reduced ? 0 : 0.16 },
          }}
          aria-hidden={stage !== "complete"}
          onAnimationComplete={() => {
            // Wait for the actual paper-feed animation, not a wall-clock timer.
            if (stage === "printing") setStage("complete");
          }}
          className="relative drop-shadow-[0_12px_14px_rgba(11,30,40,.16)]"
        >
          <article
            dir={locale ? LOCALES[locale].dir : i18n.dir()}
            className="relative min-h-[380px] bg-[#FFFEFB] px-6 pb-9 pt-7 text-[#0B1E28] shadow-[0_8px_25px_rgba(11,30,40,.18)]"
            style={{ clipPath: paperCut }}
            aria-label={s.receipt}
          >
            <div className="border-b border-dashed border-[#0B1E28]/25 pb-5 text-center">
              <img src="/brand/aquavo-v2-icon.svg" alt="" width={42} height={32} className="mx-auto h-8 w-auto object-contain" />
              <strong dir="ltr" className="mt-1 block text-sm font-extrabold tracking-[.08em]" style={{ textAlign: "center" }}>AQUAVO</strong>
              <p className="mt-2 text-[10px] font-semibold">{s.number}: <bdi dir="ltr">{orderNumber}</bdi></p>
              {dateLabel && <p className="mt-1 text-[10px] text-[#0B1E28]/65">{dateLabel}</p>}
            </div>

            <div className="border-b border-dashed border-[#0B1E28]/25 py-4 text-[11px]">
              <p className="mb-3 text-xs font-bold">{s.items}</p>
              <div className="space-y-3">
                {items.map((item, index) => (
                  <div key={item.productId + "-" + (item.variantLabel || index)} className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-semibold leading-5">{item.productName || item.productId}</p>
                      {item.variantLabel && <p className="text-[#0B1E28]/65">{item.variantLabel}</p>}
                      <p className="text-[#0B1E28]/60">× {item.quantity}</p>
                    </div>
                    <span dir="ltr" className="shrink-0 text-[10px] font-bold tabular-nums">{formatPrice(Number(item.priceAtPurchase || 0) * item.quantity)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-b border-dashed border-[#0B1E28]/25 py-4 text-[11px]">
              <div className="flex justify-between gap-2"><span>{s.subtotal}</span><bdi dir="ltr">{formatPrice(subtotal)}</bdi></div>
              <div className="flex justify-between gap-2"><span>{s.delivery}</span><bdi dir="ltr">{formatPrice(deliveryFee)}</bdi></div>
              {discount > 0 && <div className="flex justify-between gap-2"><span>{s.discount}</span><bdi dir="ltr">-{formatPrice(discount)}</bdi></div>}
              {roundingAdjustment > 0 && <div className="flex justify-between gap-2"><span>{t("invoice-view.s21")}</span><bdi dir="ltr">{formatPrice(roundingAdjustment)}</bdi></div>}
            </div>

            <div className="flex items-center justify-between gap-2 py-4 text-sm font-extrabold">
              <span>{s.total}</span><bdi dir="ltr">{formatPrice(total)}</bdi>
            </div>
            {paymentLabel && <div className="border-b border-dashed border-[#0B1E28]/25 pb-4 text-[10px]">
              <strong className="block">{s.payment}</strong>
              <p className="mt-1 leading-5">{paymentLabel}</p>
            </div>}
            {/* The list above already names every piece. */}
            {drawing && <img src={drawing.src} width={drawing.width} height={drawing.height} alt="" data-receipt-pieces className="mt-5 block h-auto w-full" />}
            <p className="mt-4 text-center text-[10px] text-[#0B1E28]/65">{s.thanks}</p>

            <div aria-hidden="true" className="mx-auto mt-4 h-8 w-36 max-w-full" style={{
              backgroundImage: "repeating-linear-gradient(to right,#0B1E28 0px,#0B1E28 2px,transparent 2px,transparent 4px,#0B1E28 4px,#0B1E28 5px,transparent 5px,transparent 8px)",
            }} />
            <p dir="ltr" className="mt-1 break-all text-center font-mono text-[9px] tracking-[.08em] text-[#0B1E28]/55" style={{ textAlign: "center" }}>{orderNumber}</p>
          </article>
        </motion.div>
      </div>
    </section>
  );
}
