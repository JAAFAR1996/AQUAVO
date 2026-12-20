import { useEffect, useRef, useState } from "react";

/**
 * ثلج الشتاء — 8 بلورات ثلج مرسومة ببلندر (sprite sheet واحد، 27KB)
 * تنزل على كل الموقع بطبقات عمق، وتدور وتتمايل ويا الهوا.
 * لا يمنع الضغط على أي عنصر، يوقف من يطلع الزبون من التبويب،
 * ويحترم إعداد تقليل الحركة. يشتغل فقط ضمن فترة الموسم.
 */

const SPRITE_SRC = "/images/seasonal/snowflakes.webp";
const SPRITE_COUNT = 8;
const SPRITE_SIZE = 96;
const SEASON_START = new Date("2026-12-22T00:00:00+03:00");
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
};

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
      };
    };

    const resize = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const target = Math.min(W < 640 ? 35 : 70, Math.round((W * H) / 16000));
      flakes = Array.from({ length: target }, () => make(true)).sort((a, b) => a.size - b.size);
    };

    const frame = (ts: number) => {
      const dt = last ? Math.min((ts - last) / 1000, 0.05) : 0.016;
      last = ts;
      wind = Math.sin(ts / 4000) * 12 + Math.sin(ts / 1700) * 4;
      ctx.clearRect(0, 0, W, H);
      if (sprite.complete && sprite.naturalWidth > 0) {
        // ظل خفيف حتى يبين الثلج الأبيض على خلفية الموقع الفاتحة
        ctx.shadowColor = "rgba(11, 60, 80, 0.55)";
        ctx.shadowBlur = 3;
        for (const f of flakes) {
          f.phase += dt;
          f.y += f.speed * dt;
          f.x += (Math.sin(f.phase) * f.sway + wind * (f.size / 24)) * dt;
          f.rot += f.spin * dt;
          if (f.y > H + 30 || f.x < -40 || f.x > W + 40) Object.assign(f, make(false));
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
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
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
