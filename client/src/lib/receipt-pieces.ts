import { drawPieces, piecePictureUrl, type Picture } from "@shared/receipt-pieces";

const INK = [11, 30, 40] as const;

function loadPicture(url: string, signal: AbortSignal): Promise<Picture | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    signal.addEventListener("abort", () => resolve(null), { once: true });
    image.onerror = () => resolve(null);
    image.onload = () => {
      try {
        const scale = Math.min(1, 480 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return resolve(null);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(context.getImageData(0, 0, canvas.width, canvas.height));
      } catch {
        resolve(null);
      }
    };
    image.src = piecePictureUrl(url);
  });
}

/** Null when no picture arrived in time. The receipt is complete without it. */
export async function printPieces(urls: readonly string[], timeoutMs: number): Promise<{ src: string; width: number; height: number } | null> {
  if (urls.length === 0) return null;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const pictures = (await Promise.all(urls.map((url) => loadPicture(url, controller.signal))))
      .filter((picture): picture is Picture => picture !== null);
    const sheet = pictures.length ? drawPieces(pictures) : null;
    if (!sheet) return null;
    // Two pixels per dot keeps the dots crisp on phone screens.
    const canvas = document.createElement("canvas");
    canvas.width = sheet.width * 2;
    canvas.height = sheet.height * 2;
    const context = canvas.getContext("2d");
    if (!context) return null;
    const pixels = context.createImageData(canvas.width, canvas.height);
    for (let y = 0; y < canvas.height; y += 1) {
      for (let x = 0; x < canvas.width; x += 1) {
        if (!sheet.dots[(y >> 1) * sheet.width + (x >> 1)]) continue;
        const at = (y * canvas.width + x) * 4;
        pixels.data.set([...INK, 255], at);
      }
    }
    context.putImageData(pixels, 0, 0);
    return { src: canvas.toDataURL("image/png"), width: canvas.width, height: canvas.height };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
