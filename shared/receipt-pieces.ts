/**
 * The bought pieces, printed on the receipt the way a thermal printer prints a
 * photo: ink dots or bare paper, no greys. Drawn from the product's own picture,
 * so the shape on the paper is the shape in the box. The site printer and the
 * WhatsApp picture share this file and therefore print the same thing.
 */
export type Picture = { width: number; height: number; /** RGBA, row by row. */ data: ArrayLike<number> };
export type DotSheet = { width: number; height: number; /** 1 is ink. */ dots: Uint8Array };

/** Dots across the printable width of the receipt. */
export const SHEET_WIDTH = 438;
/** More pieces than this would be too small to recognise. The list above names them all. */
export const MAX_PIECES = 8;
const GAP = 14;
const LINE = 2;
const ROW_GAP = 16;

function rowsFor(count: number): number[] {
  if (count <= 4) return count > 0 ? [count] : [];
  const first = Math.ceil(count / 2);
  return [first, count - first];
}

/** Known before the pictures load, so the paper never changes length while printing. */
export function piecesSheetHeight(count: number): number {
  const rows = rowsFor(Math.min(count, MAX_PIECES));
  return rows.reduce((sum, cells) => sum + rowHeight(cells) + LINE, 0) + Math.max(0, rows.length - 1) * ROW_GAP;
}

function rowHeight(cells: number): number {
  return cells === 1 ? 170 : cells === 2 ? 150 : cells === 3 ? 126 : 104;
}

/** A small, cached copy is enough for the dots. Other addresses are used as they are. */
export function piecePictureUrl(url: string): string {
  return url.replace(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?=v\d+\/)/, "$1c_limit,w_480,h_480/f_png/");
}

/** One picture per product picture, in the order of the list. */
export function pieceUrls(items: ReadonlyArray<{ image?: string | null }>): string[] {
  const urls = items.map((item) => item.image?.trim() ?? "").filter((url) => /^(https:\/\/|\/(?!\/))/.test(url));
  return [...new Set(urls)].slice(0, MAX_PIECES);
}

type Tone = { width: number; height: number; tone: Float32Array; cover: Float32Array; outline: boolean };

/**
 * Some product pictures stand on a light sheet instead of a clear one. The sheet is
 * the light tone that fills the picture's edge and everything of that tone connected
 * to it; the same tone inside the product stays. Null when the picture has no sheet.
 */
function findSheet({ width, height, data }: Picture): Uint8Array | null {
  const edge: number[] = [];
  for (let x = 0; x < width; x += 1) edge.push(x, (height - 1) * width + x);
  for (let y = 0; y < height; y += 1) edge.push(y * width, y * width + width - 1);
  const darkest = (at: number) => Math.min(data[at * 4], data[at * 4 + 1], data[at * 4 + 2]);
  const light = edge.filter((at) => data[at * 4 + 3] > 250 && darkest(at) > 200);
  if (light.length < edge.length * 0.8) return null;
  const tones = light.map(darkest).sort((a, b) => a - b);
  const floor = tones[Math.floor(tones.length / 2)] - 16;
  const sheet = new Uint8Array(width * height);
  const queue: number[] = [];
  const visit = (at: number) => {
    if (sheet[at] || darkest(at) < floor) return;
    sheet[at] = 1;
    queue.push(at);
  };
  light.forEach(visit);
  while (queue.length > 0) {
    const at = queue.pop()!;
    const x = at % width;
    if (x > 0) visit(at - 1);
    if (x < width - 1) visit(at + 1);
    if (at >= width) visit(at - width);
    if (at + width < sheet.length) visit(at + width);
  }
  return sheet;
}

/** Trims the empty margin, scales by area average and spreads the tones. */
function toTone(picture: Picture, maxWidth: number, maxHeight: number): Tone | null {
  const { width, height, data } = picture;
  let left = width; let right = -1; let top = height; let bottom = -1;
  const sheet = findSheet(picture);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (sheet?.[y * width + x] || data[(y * width + x) * 4 + 3] <= 40) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  const sourceWidth = right - left + 1;
  const sourceHeight = bottom - top + 1;
  if (sourceWidth < 8 || sourceHeight < 8) return null;
  const scale = Math.min(maxWidth / sourceWidth, maxHeight / sourceHeight);
  const outWidth = Math.max(1, Math.round(sourceWidth * scale));
  const outHeight = Math.max(1, Math.round(sourceHeight * scale));
  const tone = new Float32Array(outWidth * outHeight);
  const cover = new Float32Array(outWidth * outHeight);
  for (let y = 0; y < outHeight; y += 1) {
    const y0 = top + Math.floor(y / scale);
    const y1 = Math.min(bottom + 1, Math.max(y0 + 1, top + Math.floor((y + 1) / scale)));
    for (let x = 0; x < outWidth; x += 1) {
      const x0 = left + Math.floor(x / scale);
      const x1 = Math.min(right + 1, Math.max(x0 + 1, left + Math.floor((x + 1) / scale)));
      let light = 0; let alpha = 0; let count = 0;
      for (let sy = y0; sy < y1; sy += 1) {
        for (let sx = x0; sx < x1; sx += 1) {
          const index = (sy * width + sx) * 4;
          const a = sheet?.[sy * width + sx] ? 0 : data[index + 3] / 255;
          light += (data[index] * 0.299 + data[index + 1] * 0.587 + data[index + 2] * 0.114) / 255 * a;
          alpha += a;
          count += 1;
        }
      }
      const at = y * outWidth + x;
      cover[at] = count ? alpha / count : 0;
      tone[at] = alpha > 0 ? light / alpha : 1;
    }
  }
  const sorted = Array.from(tone.filter((_, index) => cover[index] > 0.5)).sort((a, b) => a - b);
  const darkest = sorted[Math.floor(sorted.length * 0.01)] ?? 0;
  const high = sorted[Math.floor(sorted.length * 0.99)] ?? 1;
  const range = Math.max(0.15, high - darkest);
  // A product of one flat colour keeps its own lightness: white stays white, black stays black.
  const low = darkest - (range - (high - darkest)) * high;
  for (let index = 0; index < tone.length; index += 1) {
    const spread = ((tone[index] - low) / range - 0.5) * 1.25 + 0.5;
    tone[index] = Math.min(1, Math.max(0, spread));
  }
  return { width: outWidth, height: outHeight, tone, cover, outline: sheet === null };
}

/** Pieces that cannot be read are left out; null when none is left. */
export function drawPieces(pictures: ReadonlyArray<Picture>): DotSheet | null {
  const usable = pictures.slice(0, MAX_PIECES);
  const width = SHEET_WIDTH;
  const height = piecesSheetHeight(usable.length);
  const paper = new Float32Array(width * height).fill(1);
  const lines: number[] = [];
  let next = 0; let base = 0; let drawn = 0;
  rowsFor(usable.length).forEach((cells, rowIndex) => {
    base += (rowIndex > 0 ? ROW_GAP + LINE : 0) + rowHeight(cells);
    lines.push(base);
    const cellWidth = (width - GAP * (cells + 1)) / cells;
    const row = usable.slice(next, next + cells)
      .map((picture) => toTone(picture, Math.min(cellWidth, 300), rowHeight(cells)))
      .filter((piece): piece is Tone => piece !== null);
    next += cells;
    drawn += row.length;
    const space = (width - row.reduce((sum, piece) => sum + piece.width, 0)) / (row.length + 1);
    let x = space;
    for (const piece of row) {
      place(paper, width, piece, Math.round(x), base - piece.height);
      x += piece.width + space;
    }
  });
  if (drawn === 0) return null;
  const dots = dither(paper, width, height);
  for (const line of lines) dots.fill(1, line * width, (line + LINE) * width);
  return { width, height, dots };
}

function place(paper: Float32Array, width: number, piece: Tone, left: number, top: number) {
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < piece.width && y < piece.height
    && piece.cover[y * piece.width + x] > 0.5;
  for (let y = 0; y < piece.height; y += 1) {
    for (let x = 0; x < piece.width; x += 1) {
      const from = y * piece.width + x;
      const to = (top + y) * width + left + x;
      const cover = piece.cover[from];
      paper[to] = paper[to] * (1 - cover) + piece.tone[from] * cover;
      // A thin outline keeps white and clear products visible on the paper. A picture on
      // a sheet has a soft shadow instead, which an outline would turn into a ragged edge.
      if (piece.outline && inside(x, y) && !(inside(x - 1, y) && inside(x + 1, y) && inside(x, y - 1) && inside(x, y + 1))) {
        paper[to] = Math.min(paper[to], 0.12);
      }
    }
  }
}

/** Floyd–Steinberg, alternating direction, as thermal printers do. */
function dither(paper: Float32Array, width: number, height: number): Uint8Array {
  const dots = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    const step = y % 2 === 0 ? 1 : -1;
    for (let i = 0; i < width; i += 1) {
      const x = step === 1 ? i : width - 1 - i;
      const at = y * width + x;
      const ink = paper[at] <= 0.5;
      dots[at] = ink ? 1 : 0;
      const error = paper[at] - (ink ? 0 : 1);
      if (error === 0) continue;
      const ahead = x + step >= 0 && x + step < width;
      const behind = x - step >= 0 && x - step < width;
      if (ahead) paper[at + step] += error * 7 / 16;
      if (y + 1 < height) {
        if (behind) paper[at + width - step] += error * 3 / 16;
        paper[at + width] += error * 5 / 16;
        if (ahead) paper[at + width + step] += error / 16;
      }
    }
  }
  return dots;
}
