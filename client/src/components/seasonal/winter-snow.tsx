import { useEffect, useRef, useState } from "react";

/**
 * ثلج الشتاء — 8 بلورات ثلج مرسومة ببلندر (sprite sheet واحد، 27KB)
 * تنزل على كل الموقع بطبقات عمق، وتدور وتتمايل ويا الهوا،
 * وتتجمع فوك كلمات العناوين وفوك القطع والأزرار.
 * من الزبون يحرك الصفحة بسرعة، الثلج المتجمع يتفكك ويطيح بفيزياء (عطالة + جاذبية + مقاومة هوا).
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
// كتلة ثلج انفصلت من رف وتطيح بالجاذبية
type Chunk = { x: number; y: number; vx: number; vy: number; r: number; rot: number; spin: number; life: number; lobes: number[]; dead?: boolean };

const GRAVITY = 1500; // px/s²
const SHAKE_FROM = 450; // سرعة تمرير (px/s) يبدي عندها الثلج يوكع
const SHAKE_FULL = 2600; // سرعة يوكع عندها أغلب الثلج
const MAX_CHUNKS = 260;

const BIN = 3; // عرض كل عمود ثلج متجمع بالبكسل
const WORD_SELECTOR = "main h1, main h2, main h3";
const BOX_SELECTOR = "main [data-listing-item], main [data-snow-ledge], main a.rounded-full, main button.rounded-full";
const MAX_LEDGES = 80;

// تراكم الثلج محفوظ لكل عنصر (ولكل كلمة داخل العناوين) حتى يبقى ويا التمرير
const store = new WeakMap<Element, Map<number, Float32Array>>();
function binsFor(el: Element, idx: number, w: number): Float32Array {
  let m = store.get(el);
  if (!m) { m = new Map(); store.set(el, m); }
  const n = Math.max(2, Math.ceil(w / BIN));
  let b = m.get(idx);
  if (!b || b.length !== n) { b = new Float32Array(n); m.set(idx, b); }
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
          out.push({ x: r.left, top: r.top + r.height * 0.28, w: r.width, bins: binsFor(el, idx, r.width), cap: Math.max(5, Math.min(13, r.height * 0.2)) });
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
    out.push({ x: r.left + 6, top: r.top, w: r.width - 12, bins: binsFor(el, -1, r.width - 12), cap: 12 });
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
    let dirty = true;
    const markDirty = () => { dirty = true; };
    let chunks: Chunk[] = [];
    let lastScroll = window.scrollY;
    let scrollVel = 0;

    // هز الرفوف: كل ما التمرير أسرع، يتفكك ثلج أكثر وينقذف بسرعة حركة الصفحة ثم تسحبه الجاذبية
    const shake = (v: number, dt: number) => {
      const speed = Math.abs(v);
      if (speed < SHAKE_FROM) return;
      const s = Math.min(1, (speed - SHAKE_FROM) / (SHAKE_FULL - SHAKE_FROM));
      const chance = Math.min(1, s * dt * 14);
      for (const l of ledges) {
        for (let i = 0; i < l.bins.length; i += 2) {
          const h = l.bins[i];
          if (h < 0.6 || Math.random() > chance) continue;
          const take = h * (0.35 + 0.65 * s) * (0.6 + Math.random() * 0.4);
          for (let k = i; k < Math.min(i + 2, l.bins.length); k++) l.bins[k] = Math.max(0, l.bins[k] - take);
          if (chunks.length >= MAX_CHUNKS) continue;
          const pieces = take > 3 ? 2 : 1;
          for (let p = 0; p < pieces; p++) {
            chunks.push({
              x: l.x + i * BIN + Math.random() * BIN * 2,
              y: l.top - h * Math.random(),
              // الثلج يحتفظ بسرعة الصفحة لحظة الانفصال (عطالة) ويتطاير شوية لليمين واليسار
              vx: (Math.random() - 0.5) * 90 + wind * 2,
              vy: Math.max(-700, Math.min(700, -v * 0.35)) + (Math.random() - 0.5) * 80,
              r: Math.max(1.6, Math.min(6, 1.2 + take / (pieces * 1.3))),
              lobes: Array.from({ length: 4 }, () => Math.random()),
              rot: Math.random() * Math.PI,
              spin: (Math.random() - 0.5) * 8,
              life: 0,
            });
          }
        }
      }
    };

    const stepChunks = (dt: number) => {
      if (!chunks.length) return;
      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(11, 60, 80, 0.5)";
      ctx.shadowBlur = 3;
      for (const c of chunks) {
        c.life += dt;
        c.vy += GRAVITY * dt;
        c.vx *= 1 - 0.8 * dt; // مقاومة الهوا
        c.vy *= 1 - 0.15 * dt;
        c.x += c.vx * dt;
        const prevY = c.y;
        c.y += c.vy * dt;
        // الكتلة النازلة تستقر على أول رف تحتها وتنضاف لكومة الثلج بمكانها
        if (c.vy > 0 && c.life > 0.08) {
          for (const l of ledges) {
            if (c.x < l.x || c.x > l.x + l.w) continue;
            const i = Math.min(l.bins.length - 1, Math.max(0, Math.floor((c.x - l.x) / BIN)));
            const surface = l.top - l.bins[i];
            if (prevY < surface && c.y >= surface && l.bins[i] < l.cap) {
              const add = c.r * 0.9;
              for (let k = -2; k <= 2; k++) {
                const j = i + k;
                if (j >= 0 && j < l.bins.length) l.bins[j] = Math.min(l.cap, l.bins[j] + add * Math.exp(-(k * k) / 2.5));
              }
              c.dead = true;
              break;
            }
          }
        }
        if (c.dead) continue;
        // الكتلة الكبيرة تتفتت بالهوا لقطع أصغر
        if (c.r > 3.2 && c.life > 0.25 && Math.random() < dt * 2.5 && chunks.length < MAX_CHUNKS) {
          const nr = c.r * 0.62;
          c.r = nr;
          chunks.push({ ...c, r: nr * 0.85, vx: c.vx + (Math.random() - 0.5) * 70, vy: c.vy - Math.random() * 40, lobes: c.lobes.map(() => Math.random()) });
        }
        c.rot += c.spin * dt;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.globalAlpha = Math.max(0, 1 - c.life / 3);
        // كتلة ثلج غير منتظمة: جسم بيضوي وحواليه 3-4 فصوص صغيرة
        ctx.beginPath();
        ctx.ellipse(0, 0, c.r * 1.2, c.r * 0.95, 0, 0, Math.PI * 2);
        for (let k = 0; k < c.lobes.length && c.r > 2; k++) {
          const a = c.lobes[k] * Math.PI * 2;
          const rr = c.r * (0.45 + c.lobes[(k + 1) % c.lobes.length] * 0.35);
          ctx.moveTo(Math.cos(a) * c.r * 0.9 + rr, Math.sin(a) * c.r * 0.8);
          ctx.arc(Math.cos(a) * c.r * 0.9, Math.sin(a) * c.r * 0.8, rr, 0, Math.PI * 2);
        }
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      chunks = chunks.filter((c) => !c.dead && c.y < H + 20 && c.life < 3);
    };

    const make = (anywhere: boolean): Flake => {
      const depth = Math.random(); // 0 بعيد ← 1 قريب
      return {
        x: Math.random() * W,
        y: anywhere ? Math.random() * H : -30,
        size: 7 + depth * 17,
        speed: 18 + depth * 46,
        sway: 6 + depth * 18,
        phase: Math.random() * Math.PI * 2,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 1.2,
        alpha: 0.6 + depth * 0.4,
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
          const amount = 1.6 + f.size / 10;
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

    // انهيار طبيعي: الثلج ما يبقى عمود حاد، ينزلق للجيران لحد زاوية ثابتة، والأطراف تبقى مدورة
    const settle = (dt: number) => {
      const k = Math.min(1, dt * 6);
      for (const l of ledges) {
        const b = l.bins;
        const n = b.length;
        // ثلج ناعم ما ينشاف (أصغر من البلورات المرسومة) يتراكم بشويش بنقاط عشوائية،
        // فتوصل الكومة لسمكها الكامل بحدود دقيقة ونص من بدء الثلج
        const drops = Math.max(1, Math.round(n * dt * 2));
        for (let d = 0; d < drops; d++) {
          const i = Math.floor(Math.random() * n);
          if (b[i] < l.cap) b[i] = Math.min(l.cap, b[i] + Math.random() * l.cap * 0.05);
        }
        for (let i = 0; i < n - 1; i++) {
          const d = b[i] - b[i + 1];
          if (Math.abs(d) > 1.1) {
            const m = (d - Math.sign(d) * 1.1) * 0.5 * k;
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
      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.shadowColor = "rgba(11, 60, 80, 0.5)";
      ctx.shadowBlur = 3;
      ctx.shadowOffsetY = 1;
      for (const l of ledges) {
        let any = false;
        for (let i = 0; i < l.bins.length; i++) if (l.bins[i] > 0.8) { any = true; break; }
        if (!any) continue;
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
        let peak = 0;
        for (let i = 0; i < l.bins.length; i++) peak = Math.max(peak, l.bins[i]);
        const g = ctx.createLinearGradient(0, l.top - peak, 0, l.top);
        g.addColorStop(0, "#ffffff");
        g.addColorStop(0.45, "#fbfdfe");
        g.addColorStop(0.85, "#e6f0f6");
        g.addColorStop(1, "#c9dce8");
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
      const target = Math.min(W < 640 ? 45 : 70, Math.round((W * H) / 16000));
      flakes = Array.from({ length: target }, () => make(true)).sort((a, b) => a.size - b.size);
    };

    const frame = (ts: number) => {
      const dt = last ? Math.min((ts - last) / 1000, 0.05) : 0.016;
      last = ts;
      wind = Math.sin(ts / 4000) * 12 + Math.sin(ts / 1700) * 4;
      if (dirty || ts - ledgeStamp > 500) {
        ledges = collectLedges(H);
        ledgeStamp = ts;
        dirty = false;
      }
      const sy = window.scrollY;
      const v = (sy - lastScroll) / Math.max(dt, 0.001);
      lastScroll = sy;
      scrollVel = scrollVel * 0.5 + v * 0.5;
      shake(scrollVel, dt);
      settle(dt);
      ctx.clearRect(0, 0, W, H);
      drawLedges();
      stepChunks(dt);
      if (sprite.complete && sprite.naturalWidth > 0) {
        // ظل خفيف حتى يبين الثلج الأبيض على خلفية الموقع الفاتحة
        ctx.shadowColor = "rgba(11, 60, 80, 0.55)";
        ctx.shadowBlur = 3;
        for (const f of flakes) {
          f.phase += dt;
          const prevY = f.y;
          f.y += f.speed * dt;
          f.x += (Math.sin(f.phase) * f.sway + wind * (f.size / 24)) * dt;
          f.rot += f.spin * dt;
          if (f.y > H + 30 || f.x < -40 || f.x > W + 40) Object.assign(f, make(false));
          else if (f.land && land(f, prevY)) Object.assign(f, make(false));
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
    window.addEventListener("scroll", markDirty, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", markDirty);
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
