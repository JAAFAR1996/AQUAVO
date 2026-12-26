import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocale } from "@/i18n/locale-context";

/**
 * هدية الشتاء — سمكة فايتر بعربة تسحبها شرمبات تطير بصفحة المنتجات.
 * - تطلع بوقت عشوائي ومن اتجاه وارتفاع عشوائي ضمن الشاشة الظاهرة.
 * - الضغط عليها يكشف أكواد الخصم.
 * - بعد ما الزبون ياخذ الهدية ما تطلعله مرة ثانية بنفس المتصفح (localStorage). الكود نفسه ما يحتاج تسجيل دخول.
 * - إذا فاتته أول مرة، تنزل هدية صغيرة يم زر الدردشة، وترجع تطير بحد أقصى 3 مرات بالزيارة.
 * - تشتغل فقط ضمن فترة الموسم.
 */

// الكود لازم يكون مضاف ومفعّل بجدول coupons قبل تفعيل هذا العنصر.
const GIFT_CODES = ["WINTER5", "WINTER10"] as const;
const COPY = {
  ar: {
    labels: { WINTER5: "خصم 5,000 د.ع إذا طلبك 25,000 د.ع أو أكثر", WINTER10: "خصم 10,000 د.ع إذا طلبك 100,000 د.ع أو أكثر" },
    alt: "سمكة فايتر بعربة تسحبها شرمبات — اضغط عليها لهدية",
    tag: "اضغط على الفايتر، عنده هدية إلك",
    open: "افتح هدية الشتاء",
    close: "إغلاق",
    title: "لزمت الفايتر",
    line: "هدية الشتاء من AQUAVO",
    copied: "انتسخ",
    copy: "انسخ",
    terms: "طبّق الكود بالسلة · صالح لغاية 7 كانون الثاني",
    done: "كمّل التسوق",
  },
  ckb: {
    labels: { WINTER5: "داشکاندنی 5,000 د.ع ئەگەر داواکارییەکەت 25,000 د.ع یان زیاتر بێت", WINTER10: "داشکاندنی 10,000 د.ع ئەگەر داواکارییەکەت 100,000 د.ع یان زیاتر بێت" },
    alt: "ماسیی فایتەر لە گالیسکەیەکدا کە مەیگوو ڕایدەکێشن — بۆ دیاری کرتەی لێ بکە",
    tag: "کرتە لە فایتەرەکە بکە، دیارییەکی بۆ تۆ پێیە",
    open: "دیاریی زستان بکەرەوە",
    close: "داخستن",
    title: "فایتەرەکەت گرت",
    line: "دیاریی زستان لە AQUAVO",
    copied: "کۆپی کرا",
    copy: "کۆپی",
    terms: "کۆدەکە لە سەبەتەدا جێبەجێ بکە · تا 7ی کانوونی دووەم کار دەکات",
    done: "بەردەوام بە لە کڕین",
  },
  en: {
    labels: { WINTER5: "5,000 IQD off orders of 25,000 IQD or more", WINTER10: "10,000 IQD off orders of 100,000 IQD or more" },
    alt: "A betta in a sleigh pulled by shrimp — press it for a gift",
    tag: "Tap the betta, it has a gift for you",
    open: "Open the winter gift",
    close: "Close",
    title: "You caught the betta",
    line: "A winter gift from AQUAVO",
    copied: "Copied",
    copy: "Copy",
    terms: "Apply the code in your cart · valid until 7 January",
    done: "Keep shopping",
  },
} as const;
const SEASON_START = new Date("2026-12-21T00:00:00+03:00");
const SEASON_END = new Date("2027-01-07T23:59:59+03:00");

const CLAIMED_KEY = "aq-winter-gift-claimed";
const SPRITE_SRC = "/images/seasonal/betta-sleigh.webp";
const SPRITE_WIDTH = 340;
const PHONE_SPRITE_SHARE = 0.46;
const MAX_PASSES = 2;

/** أزرار الشراء والتنقل أهم من الهدية: إذا العربة فوق واحد منها، الضغطة تروح للزر. صور المنتجات مو من ضمنها حتى تبقى الهدية سهلة. */
const CONTROLS_FIRST = "button, input, select, textarea, [role=button], [role=combobox], nav a, header a";

function controlUnder(sprite: HTMLElement, x: number, y: number): HTMLElement | null {
  const previous = sprite.style.pointerEvents;
  sprite.style.pointerEvents = "none";
  const below = document.elementFromPoint(x, y)?.closest<HTMLElement>(CONTROLS_FIRST) ?? null;
  sprite.style.pointerEvents = previous;
  return below;
}

/** الزبون مشغول: سلة أو نافذة مفتوحة، أو ديكتب. */
function customerIsBusy(): boolean {
  return document.querySelector('[role="dialog"][data-state="open"]') !== null
    || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "");
}

type Run = {
  dir: 1 | -1;
  t0: number | null;
  dur: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  arc: number;
  wob: number;
};

type Dot = { x: number; y: number; r: number; l: number; teal: boolean };

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

function readClaimed(): boolean {
  try {
    return window.localStorage.getItem(CLAIMED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeClaimed(): void {
  try {
    window.localStorage.setItem(CLAIMED_KEY, "1");
  } catch {
    /* التخزين غير متاح: نكتفي بإخفائها بهاي الزيارة */
  }
}

function inSeason(now: Date): boolean {
  return now >= SEASON_START && now <= SEASON_END;
}

export function BettaSleighGift() {
  const { locale, dir } = useLocale();
  const copyText = COPY[locale];
  const [enabled, setEnabled] = useState(false);
  const [giftVisible, setGiftVisible] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const spriteRef = useRef<HTMLImageElement | null>(null);
  const tagRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runRef = useRef<Run | null>(null);
  const caughtRef = useRef(false);
  const passesRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced && inSeason(new Date()) && !readClaimed()) setEnabled(true);
  }, []);

  const launch = useCallback(() => {
    if (caughtRef.current) return;
    if (customerIsBusy()) {
      timerRef.current = window.setTimeout(launch, 15000);
      return;
    }
    passesRef.current += 1;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const w = Math.min(SPRITE_WIDTH, W * PHONE_SPRITE_SHARE);
    const dir: 1 | -1 = Math.random() < 0.5 ? -1 : 1;
    const top = 80;
    const bottom = Math.max(top + 10, H - 220);
    const y0 = rnd(top, bottom);
    const y1 = Math.min(bottom, Math.max(top, y0 + rnd(-160, 160)));
    runRef.current = {
      dir,
      t0: null,
      dur: rnd(8000, 13000),
      x0: dir < 0 ? W + 40 : -w - 40,
      x1: dir < 0 ? -w - 60 : W + 60,
      y0,
      y1,
      arc: rnd(20, 80) * (Math.random() < 0.5 ? -1 : 1),
      wob: rnd(10, 22),
    };
  }, []);

  const schedule = useCallback(
    (first: boolean) => {
      if (caughtRef.current || passesRef.current >= MAX_PASSES) return;
      timerRef.current = window.setTimeout(launch, first ? rnd(3000, 15000) : rnd(20000, 60000));
    },
    [launch],
  );

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let dots: Dot[] = [];
    let raf = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const frame = (ts: number) => {
      const run = runRef.current;
      const sprite = spriteRef.current;
      const tag = tagRef.current;
      if (run && sprite && !caughtRef.current) {
        if (run.t0 === null) run.t0 = ts;
        const p = Math.min((ts - run.t0) / run.dur, 1);
        const x = run.x0 + (run.x1 - run.x0) * p;
        const y = run.y0 + (run.y1 - run.y0) * p - Math.sin(p * Math.PI) * run.arc + Math.sin(p * run.wob) * 5;
        const rot = Math.cos(p * run.wob) * 2.5 * -run.dir;
        sprite.style.opacity = "1";
        sprite.style.transform = `translate(${x}px, ${y}px) rotate(${rot}deg) scaleX(${run.dir < 0 ? 1 : -1})`;
        if (tag) {
          const tw = tag.offsetWidth;
          const tx0 = Math.min(window.innerWidth - tw - 8, Math.max(8, x + sprite.offsetWidth / 2 - tw / 2));
          tag.style.transform = `translate(${tx0}px, ${y - 30}px)`;
          tag.style.opacity = p > 0.1 && p < 0.85 ? "1" : "0";
        }
        const w = sprite.offsetWidth;
        const tx = run.dir < 0 ? x + w - 20 : x + 20;
        for (let i = 0; i < 3; i++) {
          dots.push({ x: tx + Math.random() * 12, y: y + 55 + Math.random() * 14, r: 1 + Math.random() * 2.2, l: 1, teal: Math.random() < 0.3 });
        }
        if (p >= 1) {
          runRef.current = null;
          sprite.style.opacity = "0";
          if (tag) tag.style.opacity = "0";
          if (passesRef.current === 1) setGiftVisible(true);
          schedule(false);
        }
      }
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      for (const d of dots) {
        d.l -= 0.012;
        d.y += 0.4;
        if (d.l > 0) {
          ctx.globalAlpha = d.l;
          ctx.fillStyle = d.teal ? "#0B95A8" : "#ffffff";
          ctx.shadowColor = "rgba(11,60,75,.5)";
          ctx.shadowBlur = 3;
          ctx.beginPath();
          ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      dots = dots.filter((d) => d.l > 0);
      raf = window.requestAnimationFrame(frame);
    };
    raf = window.requestAnimationFrame(frame);
    schedule(true);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, [enabled, schedule]);

  const claim = useCallback(() => {
    caughtRef.current = true;
    runRef.current = null;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    if (spriteRef.current) spriteRef.current.style.opacity = "0";
    if (tagRef.current) tagRef.current.style.opacity = "0";
    setGiftVisible(false);
    writeClaimed();
    setCardOpen(true);
  }, []);

  const copy = useCallback((code: string) => {
    void navigator.clipboard?.writeText(code).then(() => setCopied(code)).catch(() => setCopied(null));
  }, []);

  const close = useCallback(() => {
    setCardOpen(false);
    setEnabled(false);
  }, []);

  if (!enabled) return null;

  // البورتال للـ body ضروري: غلاف الصفحة عليه filter يخلي fixed نسبة للصفحة مو للشاشة
  return createPortal(
    <div dir={dir} className="pointer-events-none fixed inset-0 z-[9990] overflow-hidden">
      <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
      <img
        ref={spriteRef}
        src={SPRITE_SRC}
        alt={copyText.alt}
        role="button"
        tabIndex={0}
        data-track="winter_sleigh"
        onClick={(e) => {
          const control = controlUnder(e.currentTarget, e.clientX, e.clientY);
          if (!control) { claim(); return; }
          control.focus({ preventScroll: true });
          control.click();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") claim();
        }}
        className="pointer-events-auto absolute left-0 top-0 cursor-pointer select-none opacity-0 drop-shadow-[0_6px_8px_rgba(11,30,40,0.25)]"
        style={{ width: `min(${SPRITE_WIDTH}px, ${PHONE_SPRITE_SHARE * 100}vw)`, transform: "translate(-999px, 0)", willChange: "transform" }}
        draggable={false}
        loading="eager"
        decoding="async"
      />
      <div
        ref={tagRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-full bg-[#0B1E28] px-3 py-1 text-[13px] font-bold text-[#F6F4EF] opacity-0 transition-opacity duration-300"
      >
        {copyText.tag}
      </div>

      {giftVisible && !cardOpen && (
        <button
          type="button"
          onClick={claim}
          data-track="winter_gift"
          aria-label={copyText.open}
          className="aq-winter-gift pointer-events-auto absolute h-11 w-11 animate-in slide-in-from-top-10 duration-700"
        >
          <svg viewBox="0 0 44 44" aria-hidden="true">
            <rect x="4" y="16" width="36" height="26" rx="3" fill="#0B95A8" />
            <rect x="2" y="11" width="40" height="8" rx="2" fill="#075F6B" />
            <rect x="19" y="11" width="6" height="31" fill="#C8102E" />
            <path d="M22 11C14 0 6 4 9 9s13 2 13 2zM22 11C30 0 38 4 35 9s-13 2-13 2z" fill="#C8102E" />
          </svg>
        </button>
      )}

      {cardOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="aq-gift-title"
          className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-[#0B1E28]/55 p-4"
          onClick={close}
        >
          <div
            className="relative w-full max-w-[380px] rounded-xl bg-[#F6F4EF] px-7 pb-6 pt-7 text-center font-[Cairo]"
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" onClick={close} aria-label={copyText.close} className="absolute left-3 top-2 text-2xl text-[#6B6B6B]">
              ×
            </button>
            <h3 id="aq-gift-title" className="mb-1 mt-1 text-2xl font-bold text-[#242424]">
              {copyText.title}
            </h3>
            <p className="text-[15px] text-[#6B6B6B]">{copyText.line}</p>
            {GIFT_CODES.map((code) => (
              <div key={code} className="mt-4">
                <p className="mb-1 text-[14px] font-bold text-[#242424]">{copyText.labels[code]}</p>
                <div className="flex overflow-hidden rounded-lg border-2 border-dashed border-[#0B95A8]">
                  <b dir="ltr" className="flex-1 py-2 font-[Inter] text-[20px] tracking-[0.12em] text-[#0B95A8]">
                    {code}
                  </b>
                  <button type="button" onClick={() => copy(code)} className="bg-[#0B95A8] px-4 text-[15px] font-bold text-white">
                    {copied === code ? copyText.copied : copyText.copy}
                  </button>
                </div>
              </div>
            ))}
            <p className="mt-2 text-xs text-[#6B6B6B]">{copyText.terms}</p>
            <button type="button" onClick={close} className="mt-4 rounded-md bg-[#0B1E28] px-6 py-2 font-bold text-[#F6F4EF]">
              {copyText.done}
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}

export default BettaSleighGift;
