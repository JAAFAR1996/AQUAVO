import { useEffect, useRef, useState } from "react";

/**
 * ثلج الشتاء — 8 بلورات ثلج مرسومة ببلندر (sprite sheet واحد، 27KB)
 * تنزل على كل الموقع بطبقات عمق، وتدور وتتمايل ويا الهوا،
 * وتتجمع بشويش فوك كلمات العناوين وفوك القطع والأزرار.
 * أول ما الزبون يحرك الصفحة، الثلج المتجمع يختفي بنعومة (ما يتسحل ويا التمرير)،
 * ومن توكف الصفحة يرجع يتجمع من الصفر.
 * خفيف عن قصد: يزين الصفحة وما يغطي الكلام. ما يطلع بصفحة المنتج ولا بشاشة الشراء.
 * لا يمنع الضغط على أي عنصر، يوقف من يطلع الزبون من التبويب،
 * ويحترم إعداد تقليل الحركة. يشتغل فقط ضمن فترة الموسم.
 */

const SPRITE_SRC = "/images/seasonal/snowflakes.webp";
const SPRITE_COUNT = 8;
const SPRITE_SIZE = 96;
const SEASON_START = new Date("2026-12-21T00:00:00+03:00");
const SEASON_END = new Date("2027-01-07T23:59:59+03:00");

type Flake = {
  x: number;
  y: number;
  size: number;
  speed: number;
  sway: number;
  phase: number;
  rot: number;
  spin: number;
  alpha: number;
  sprite: number;
  land: boolean;
};

type Ledge = { x: number; top: number; w: number; bins: Float32Array; cap: number };
const QUIET_MS = 700; // شكد لازم توكف الصفحة قبل ما يرجع الثلج يتجمع

const BIN = 3; // عرض كل عمود ثلج متجمع بالبكسل
const WORD_SELECTOR = "main h1, main h2, main h3";
const BOX_SELECTOR = "main [data-listing-item], main [data-snow-ledge], main a.rounded-full, main button.rounded-full";
const MAX_LEDGES = 80;

// تراكم الثلج محفوظ لكل عنصر (ولكل كلمة داخل العناوين) حتى يبقى ويا التمرير
let generation = 0; // يزيد كل ما ينمسح الثلج، فكل الكومات ترجع من الصفر
const store = new WeakMap<Element, Map<number, { gen: number; b: Float32Array }>>();
function binsFor(el: Element, idx: number, w: number): Float32Array {
  let m = store.get(el);
  if (!m) { m = new Map(); store.set(el, m); }
  const n = Math.max(2, Math.ceil(w / BIN));
  const e = m.get(idx);
  if (e && e.gen === generation && e.b.length === n) return e.b;
  const b = new Float32Array(n);
  m.set(idx, { gen: generation, b });
  return b;
}

function visible(r: DOMRect, H: number): boolean {
  return r.width > 8 && r.bottom > 0 && r.top < H;
}

// الرف لازم يكون ظاهر فعلاً: إذا مغطى بشريط التنقل السفلي أو الهيدر أو نافذة، ما يتجمع عليه ثلج
function unobstructed(el: Element, x: number, y: number): boolean {
  const hit = document.elementFromPoint(x, y);
  return !!hit && (hit === el || el.contains(hit) || hit.contains(el));
}

function collectLedges(H: number): Ledge[] {
  const out: Ledge[] = [];
  // كل كلمة بالعناوين تصير رف صغير يتجمع عليه الثلج
  document.querySelectorAll(WORD_SELECTOR).forEach((el) => {
    if (out.length >= MAX_LEDGES) return;
    const er = el.getBoundingClientRect();
    if (!visible(er, H)) return;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let idx = 0;
    let node = walker.nextNode();
    const range = document.createRange();
    while (node && out.length < MAX_LEDGES) {
      const text = node.textContent ?? "";
      const re = /\S+/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text)) && out.length < MAX_LEDGES) {
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        const r = range.getBoundingClientRect();
        if (visible(r, H) && unobstructed(el, r.left + r.width / 2, r.top + r.height / 2)) {
          out.push({ x: r.left, top: r.top + r.height * 0.22, w: r.width, bins: binsFor(el, idx, r.width), cap: Math.max(3, Math.min(7, r.height * 0.11)) });
        }
        idx++;
      }
      node = walker.nextNode();
    }
  });
  // القطع والبطاقات والأزرار
  document.querySelectorAll(BOX_SELECTOR).forEach((el) => {
    if (out.length >= MAX_LEDGES) return;
    const r = el.getBoundingClientRect();
    if (!visible(r, H) || !unobstructed(el, r.left + r.width / 2, r.top + 4)) return;
    out.push({ x: r.left + 6, top: r.top, w: r.width - 12, bins: binsFor(el, -1, r.width - 12), cap: 8 });
  });
  return out;
}

function inSeason(now: Date): boolean {
  return now >= SEASON_START && now <= SEASON_END;
}

export function WinterSnow() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced && inSeason(new Date())) setEnabled(true);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const sprite = new Image();
    sprite.decoding = "async";
    sprite.src = SPRITE_SRC;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = 0;
    let H = 0;
    let flakes: Flake[] = [];
    let raf = 0;
    let last = 0;
    let wind = 0;
    let ledges: Ledge[] = [];
    let ledgeStamp = 0;
    let lastScroll = window.scrollY;
    let lastMove = -Infinity; // آخر وكت تحركت بيه الصفحة
    let pileAlpha = 1; // شفافية الثلج المتجمع (تنطفي وقت التمرير)

    const make = (anywhere: boolean): Flake => {
      const depth = Math.random(); // 0 بعيد ← 1 قريب
      return {
        x: Math.random() * W,
        y: anywhere ? Math.random() * H : -30,
        size: 6 + depth * 11,
        speed: 14 + depth * 26,
        sway: 6 + depth * 18,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.2,
        alpha: 0.35 + depth * 0.3,
        sprite: Math.floor(Math.random() * SPRITE_COUNT),
        land: Math.random() < 0.7, // مو كل البلورات تستقر، حتى يبقى الثلج نازل
      };
    };

    // البلورة تستقر إذا عبرت سطح رف (كلمة أو قطعة) وتضيف ثلج بمكانها
    const land = (f: Flake, prevY: number): boolean => {
      for (const l of ledges) {
        if (f.x < l.x || f.x > l.x + l.w) continue;
        const i = Math.min(l.bins.length - 1, Math.max(0, Math.floor((f.x - l.x) / BIN)));
        const surface = l.top - l.bins[i];
        if (prevY < surface && f.y >= surface) {
          if (l.bins[i] >= l.cap) return false;
          const spread = Math.max(2, Math.round(f.size / BIN / 1.5));
          const amount = 0.8 + f.size / 16;
          for (let k = -spread; k <= spread; k++) {
            const j = i + k;
            if (j < 0 || j >= l.bins.length) continue;
            const g = Math.exp(-(k * k) / (spread * spread * 0.6));
            l.bins[j] = Math.min(l.cap, l.bins[j] + amount * g);
          }
          return true;
        }
      }
      return false;
    };

    // تراكم ناعم + انهيار طبيعي (زاوية استقرار) + أطراف مدورة
    const settle = (dt: number) => {
      const k = Math.min(1, dt * 6);
      for (const l of ledges) {
        const b = l.bins;
        const n = b.length;
        const drops = Math.max(1, Math.round(n * dt * 1.5));
        for (let d = 0; d < drops; d++) {
          const i = Math.floor(Math.random() * n);
          if (b[i] < l.cap) b[i] = Math.min(l.cap, b[i] + Math.random() * l.cap * 0.05);
        }
        for (let i = 0; i < n - 1; i++) {
          const d = b[i] - b[i + 1];
          if (Math.abs(d) > 0.9) {
            const m = (d - Math.sign(d) * 0.9) * 0.5 * k;
            b[i] -= m;
            b[i + 1] += m;
          }
        }
        const edge = Math.min(4, Math.floor(n / 4));
        for (let i = 0; i < edge; i++) {
          const lim = l.cap * ((i + 1) / (edge + 1)) * 0.9;
          if (b[i] > lim) b[i] = lim;
          if (b[n - 1 - i] > lim) b[n - 1 - i] = lim;
        }
      }
    };

    const drawLedges = () => {
      if (pileAlpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = pileAlpha * 0.7;
      ctx.shadowColor = "rgba(11, 60, 80, 0.3)";
      ctx.shadowBlur = 2;
      ctx.shadowOffsetY = 0.5;
      for (const l of ledges) {
        let peak = 0;
        for (let i = 0; i < l.bins.length; i++) peak = Math.max(peak, l.bins[i]);
        if (peak < 0.8) continue;
        ctx.beginPath();
        ctx.moveTo(l.x, l.top);
        for (let i = 0; i < l.bins.length; i++) {
          const x = l.x + i * BIN + BIN / 2;
          const nx = l.x + (i + 1) * BIN + BIN / 2;
          const y = l.top - l.bins[i];
          const ny = l.top - (l.bins[i + 1] ?? 0);
          ctx.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
        }
        ctx.lineTo(l.x + l.w, l.top);
        ctx.closePath();
        const g = ctx.createLinearGradient(0, l.top - peak, 0, l.top);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.5, "#fbfdfe");
        g.addColorStop(1, "#d9e8f1");
        ctx.fillStyle = g;
        ctx.fill();
      }
      ctx.restore();
    };

    const resize = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.min(W < 640 ? 10 : 28, Math.round((W * H) / 32000));
      flakes = Array.from({ length: target }, () => make(true)).sort((a, b) => a.size - b.size);
      lastMove = performance.now();
    };

    const onScroll = () => {
      lastMove = performance.now();
    };

    const frame = (ts: number) => {
      const dt = last ? Math.min((ts - last) / 1000, 0.05) : 0.016;
      last = ts;
      wind = Math.sin(ts / 4000) * 12 + Math.sin(ts / 1700) * 4;

      const sy = window.scrollY;
      if (Math.abs(sy - lastScroll) > 0.5) lastMove = ts;
      lastScroll = sy;
      const moving = ts - lastMove < QUIET_MS;

      if (moving) {
        // وقت التمرير: الثلج المتجمع ينطفي بسرعة، وما نرسم رفوف (حتى ما يتسحل ويترك خط)
        pileAlpha = Math.max(0, pileAlpha - dt * 9);
        if (pileAlpha === 0 && ledges.length) {
          generation++;
          ledges = [];
        }
      } else {
        if (pileAlpha === 0 || ts - ledgeStamp > 500) {
          ledges = collectLedges(H);
          ledgeStamp = ts;
        }
        pileAlpha = Math.min(1, pileAlpha + dt * 4);
        settle(dt);
      }

      ctx.clearRect(0, 0, W, H);
      drawLedges();
      if (sprite.complete && sprite.naturalWidth > 0) {
        // ظل خفيف حتى يبين الثلج الأبيض على خلفية الموقع الفاتحة
        ctx.shadowColor = "rgba(11, 60, 80, 0.3)";
        ctx.shadowBlur = 2;
        for (const f of flakes) {
          f.phase += dt;
          const prevY = f.y;
          f.y += f.speed * dt;
          f.x += (Math.sin(f.phase) * f.sway + wind * (f.size / 24)) * dt;
          f.rot += f.spin * dt;
          if (f.y > H + 30 || f.x < -40 || f.x > W + 40) Object.assign(f, make(false));
          else if (!moving && f.land && land(f, prevY)) Object.assign(f, make(false));
          ctx.save();
          ctx.globalAlpha = f.alpha;
          ctx.translate(f.x, f.y);
          ctx.rotate(f.rot);
          ctx.drawImage(sprite, f.sprite * SPRITE_SIZE, 0, SPRITE_SIZE, SPRITE_SIZE, -f.size / 2, -f.size / 2, f.size, f.size);
          ctx.restore();
        }
      }
      raf = window.requestAnimationFrame(frame);
    };

    const onVisibility = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(raf);
      } else {
        last = 0;
        raf = window.requestAnimationFrame(frame);
      }
    };

    resize();
    raf = window.requestAnimationFrame(frame);
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled]);

  if (!enabled) return null;
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[55] h-full w-full"
    />
  );
}

export default WinterSnow;
