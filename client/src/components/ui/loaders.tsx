import { useCallback, useEffect, useRef, useState } from "react";
import { documentDir } from "@/i18n/document-locale";
import "./loaders.css";
import "../../styles/flow-gate-copy.css";
import { i18next } from "@/i18n";

/**
 * Brand logo intro rendered from Blender: the infinity mark draws itself in one
 * stroke (600ms) and the wordmark settles in, 800ms in total, then the last
 * frame holds for as long as the route is still pending. It is a 24-frame
 * transparent sprite (6 x 4 cells) played with CSS steps(), so it is identical
 * in light and dark themes and in every browser, with no video decoding.
 */
export const LOGO_INTRO_SPRITE = "/brand/aquavo-logo-intro-sprite.webp";
export const LOGO_INTRO_DURATION_MS = 800;

let introSpriteRequested = false;
function prefetchLogoIntro(): void {
  if (introSpriteRequested || typeof window === "undefined" || typeof Image === "undefined") return;
  introSpriteRequested = true;
  const image = new Image();
  image.decoding = "async";
  image.src = LOGO_INTRO_SPRITE;
}

// Warm the sprite in idle time so the first route wait can play the full draw.
// Browsers without requestIdleCallback load it on first use instead: a fixed
// timer would add a request at an arbitrary moment of the first visit.
if (typeof window !== "undefined") {
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
  if (typeof idle === "function") idle(prefetchLogoIntro, { timeout: 4000 });
}

function LogoIntro() {
  return <div className="aqv-logo-intro" data-aqv-logo-intro aria-hidden="true" />;
}

/**
 * Suspense fallback for lazy routes. The marker is present from the first
 * fallback frame so Flow Gate can distinguish a genuinely pending route from a
 * ready one. The visual waits briefly to avoid flashing on fast navigation.
 */
export function PageLoader() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setShow(true), 180);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      dir={documentDir()}
      data-aqv-loader
      data-visible={show ? "true" : "false"}
      className="aqv-loader"
      role="status"
      aria-live="polite"
      aria-label={i18next.t("errors:loader.page")}
    >
      {/* Mount only once visible so the 800ms draw starts on screen. */}
      {show ? <LogoIntro /> : null}
    </div>
  );
}

interface AppInitLoaderProps {
  onDone: () => void;
}

/** Legacy safety fallback for storage-restricted browsers. */
export function AppInitLoader({ onDone }: AppInitLoaderProps) {
  const [hidden, setHidden] = useState(false);
  const finishedRef = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const triggerDone = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setHidden(true);
    onDoneRef.current();
  }, []);

  // Let the logo intro finish its draw, then hand over. Bounded, so this
  // legacy safety screen can never hang.
  useEffect(() => {
    const doneTimer = window.setTimeout(triggerDone, LOGO_INTRO_DURATION_MS + 20);
    return () => window.clearTimeout(doneTimer);
  }, [triggerDone]);

  if (hidden) return null;

  return (
    <div dir={i18next.dir()} className="aqv-loader" data-visible="true" role="status" aria-label={i18next.t("errors:loader.app")}>
      <LogoIntro />
    </div>
  );
}
