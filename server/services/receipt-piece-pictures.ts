import { piecePictureUrl, type Picture } from "../../shared/receipt-pieces.js";

const SITE = "https://www.aquavoiq.com";
const TIMEOUT_MS = 4_000;
const MAX_BYTES = 3_000_000;
const FORMATS: ReadonlyArray<readonly [string, readonly number[]]> = [
  ["image/png", [0x89, 0x50, 0x4e, 0x47]],
  ["image/jpeg", [0xff, 0xd8, 0xff]],
];

async function loadPicture(url: string): Promise<Picture | null> {
  try {
    const address = new URL(piecePictureUrl(url), SITE);
    if (address.origin !== SITE && address.origin !== "https://res.cloudinary.com") return null;
    const response = await fetch(address, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    const type = FORMATS.find(([, magic]) => magic.every((byte, index) => bytes[index] === byte))?.[0];
    if (!type || bytes.length > MAX_BYTES) return null;
    // The receipt renderer also decodes the pictures, so no image library is needed.
    const { Resvg } = await import("@resvg/resvg-js");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480">`
      + `<image width="480" height="480" href="data:${type};base64,${bytes.toString("base64")}"/></svg>`;
    const { width, height, pixels } = new Resvg(svg).render();
    // resvg returns premultiplied colour; the drawing expects plain colour.
    const data = new Uint8Array(pixels);
    for (let index = 0; index < data.length; index += 4) {
      const alpha = data[index + 3];
      if (alpha === 0 || alpha === 255) continue;
      for (let channel = 0; channel < 3; channel += 1) {
        data[index + channel] = Math.min(255, Math.round(data[index + channel] * 255 / alpha));
      }
    }
    return { width, height, data };
  } catch {
    return null;
  }
}

/** A missing picture never delays or stops an invoice; the piece is simply not drawn. */
export async function loadPiecePictures(urls: readonly string[]): Promise<Picture[]> {
  return (await Promise.all(urls.map(loadPicture))).filter((picture): picture is Picture => picture !== null);
}
