import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isolateNumericRanges } from "../../shared/i18n/bidi.js";
import { LOCALES, type Locale } from "../../shared/i18n/locales.js";
import { drawPieces, type Picture } from "../../shared/receipt-pieces.js";
import { RECEIPT_STRINGS } from "../../shared/receipt-strings.js";

/**
 * The receipt the site prints after an order, drawn as one PNG for WhatsApp.
 * Same paper, order of lines and wording as
 * client/src/components/cart/order-receipt-printer.tsx. Like that receipt it
 * carries no customer name, phone or address, so a mistyped number leaks nothing.
 */
export type ReceiptImageOrder = {
  orderNumber: string;
  createdAt: Date;
  locale: Locale;
  items: ReadonlyArray<{ name: string; variantLabel?: string; quantity: number; total: number }>;
  deliveryFee: number;
  discount: number;
  total: number;
  isPaid: boolean;
  /** The bought pieces' own pictures, printed as dots like the site printer does. */
  pieces?: ReadonlyArray<Picture>;
};

const ASSETS = join(process.cwd(), "server/assets");
const WEIGHTS = ["400Regular", "600SemiBold", "800ExtraBold"];
/** Cairo is the site's receipt font. It lacks Sorani letters, which Noto covers. */
const FONTS = {
  Cairo: WEIGHTS.map((weight) => join(ASSETS, `receipt-fonts/Cairo_${weight}.ttf`)),
  "Noto Sans Arabic": WEIGHTS.map((weight) => join(ASSETS, `receipt-fonts/NotoSansArabic_${weight}.ttf`)),
} as const;

const PAPER_WIDTH = 340;
const MARGIN = 22;
const PADDING = 24;
const WIDTH = PAPER_WIDTH + MARGIN * 2;
const LEFT = MARGIN + PADDING;
const RIGHT = MARGIN + PAPER_WIDTH - PADDING;
const CENTER = WIDTH / 2;
const SCALE = 3;
const INK = "#0B1E28";
const PAPER = "#FFFEFB";
const DESK = "#F6F4EF";
/** WhatsApp shows long pictures badly; the remaining lines are summed in one row. */
const MAX_ITEMS = 25;

type TextStyle = { size: number; weight?: 400 | 600 | 800; opacity?: number; anchor?: "start" | "middle" | "end"; ltr?: boolean };

/** Characters the receipt font lacks, or that would break the picture's markup. */
function clean(value: string): string {
  return value
    .replace(/²/g, "2")
    .replace(/³/g, "3")
    .replace(/[\p{Extended_Pictographic}\p{Cc}\p{Cs}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Runs after isolateNumericRanges, which strips earlier marks. Keeps sizes such as 20×30 from being read as 30×20 inside right-to-left text. */
function isolateSizes(value: string): string {
  return value.replace(/\d+(?:\.\d+)?(?:\s?[×x]\s?\d+(?:\.\d+)?)+/g, (size) => `\u2066${size}\u2069`);
}

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function textNode(x: number, y: number, value: string, style: TextStyle): string {
  // An isolate keeps Arabic order correct around embedded numbers and Latin names.
  const content = style.ltr ? value : `\u2067${isolateSizes(isolateNumericRanges(value))}\u2069`;
  return `<text x="${x}" y="${y}" font-size="${style.size}" font-weight="${style.weight ?? 400}" `
    + `fill="${INK}" fill-opacity="${style.opacity ?? 1}" text-anchor="${style.anchor ?? "start"}">${escapeXml(content)}</text>`;
}

export async function renderOrderReceiptImage(order: ReceiptImageOrder): Promise<Buffer> {
  const { Resvg } = await import("@resvg/resvg-js");
  // An order can hold Kurdish product names whatever its own language is.
  const sorani = order.locale === "ckb" || order.items.some((item) => /[ڕڵۆێەڤ]/u.test(`${item.name}${item.variantLabel ?? ""}`));
  const family = sorani ? "Noto Sans Arabic" : "Cairo";
  const font = { fontFiles: [...FONTS[family]], loadSystemFonts: false, defaultFontFamily: family };
  const strings = RECEIPT_STRINGS[order.locale];
  const { intl, dir } = LOCALES[order.locale];
  const rtl = dir === "rtl";
  const startX = rtl ? RIGHT : LEFT;
  const endX = rtl ? LEFT : RIGHT;
  const startAnchor = rtl ? "end" as const : "start" as const;
  const endAnchor = rtl ? "start" as const : "end" as const;
  const currency = order.locale === "en" ? "IQD" : "د.ع";
  const price = (amount: number) => `${new Intl.NumberFormat(intl, { maximumFractionDigits: 0 }).format(amount)} ${currency}`;

  const widthOf = (value: string, style: TextStyle): number => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="60" font-family="${family}">${textNode(0, 40, value, { ...style, anchor: "start" })}</svg>`;
    return new Resvg(svg, { font }).getBBox()?.width ?? 0;
  };
  const wrap = (value: string, maxWidth: number, style: TextStyle): string[] => {
    if (widthOf(value, style) <= maxWidth) return [value];
    const lines: string[] = [];
    let line = "";
    for (const word of value.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (line && widthOf(next, style) > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    return [...lines, line];
  };

  const nodes: string[] = [];
  let y = MARGIN + 28;
  const text = (x: number, value: string, style: TextStyle) => nodes.push(textNode(x, y, value, { ltr: !rtl, ...style }));
  const rule = () => nodes.push(
    `<path d="M${LEFT} ${y}H${RIGHT}" stroke="${INK}" stroke-opacity=".3" stroke-dasharray="4 3"/>`);
  const row = (label: string, value: string, style: TextStyle) => {
    text(startX, label, { ...style, anchor: startAnchor });
    text(endX, value, { ...style, anchor: endAnchor, ltr: true });
  };

  // Official logo export, embedded unchanged.
  const logo = readFileSync(join(ASSETS, "aquavo-v2-icon.svg"), "utf8")
    .replace(/<svg\b/, `<svg x="${CENTER - 32}" y="${y}" width="64" height="36"`);
  nodes.push(logo.slice(logo.indexOf("<svg")));
  y += 56;
  nodes.push(`<text x="${CENTER}" y="${y}" font-size="16" font-weight="800" letter-spacing="1.3" fill="${INK}" text-anchor="middle">AQUAVO</text>`);
  y += 24;
  text(CENTER, `${strings.number}: \u2066${order.orderNumber}\u2069`, { size: 12, weight: 600, anchor: "middle" });
  y += 19;
  text(CENTER, order.createdAt.toLocaleString(intl, {
    day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Baghdad",
  }), { size: 11.5, opacity: .7, anchor: "middle" });
  y += 20;
  rule();

  y += 28;
  text(startX, strings.items, { size: 14, weight: 800, anchor: startAnchor });
  y += 8;
  const shown = order.items.length > MAX_ITEMS ? order.items.slice(0, MAX_ITEMS - 1) : order.items;
  const rest = order.items.slice(shown.length);
  const itemStyle: TextStyle = { size: 13, weight: 600, anchor: startAnchor };
  const lines = rest.length
    ? [...shown, { name: `+${rest.length}`, quantity: rest.reduce((sum, item) => sum + item.quantity, 0), total: rest.reduce((sum, item) => sum + item.total, 0) }]
    : shown;
  for (const item of lines) {
    const amount = price(item.total);
    y += 20;
    text(endX, amount, { size: 12, weight: 800, anchor: endAnchor, ltr: true });
    const available = RIGHT - LEFT - widthOf(amount, { size: 12, weight: 800, ltr: true }) - 14;
    const variant = "variantLabel" in item && item.variantLabel ? clean(item.variantLabel) : "";
    const name = clean(item.name);
    wrap(name, available, itemStyle).forEach((line, index) => {
      if (index > 0) y += 19;
      text(startX, line, itemStyle);
    });
    // Newer orders already carry the option inside the product name.
    if (variant && !name.endsWith(variant)) {
      for (const line of wrap(variant, available, { size: 12 })) {
        y += 18;
        text(startX, line, { size: 12, opacity: .7, anchor: startAnchor });
      }
    }
    y += 18;
    text(startX, `× ${item.quantity}`, { size: 12, opacity: .65, anchor: startAnchor, ltr: true });
    y += 7;
  }
  y += 11;
  rule();

  const subtotal = order.items.reduce((sum, item) => sum + item.total, 0);
  const rounding = order.total - (subtotal + order.deliveryFee - order.discount);
  y += 26;
  row(strings.subtotal, price(subtotal), { size: 13 });
  y += 23;
  row(strings.delivery, price(order.deliveryFee), { size: 13 });
  if (order.discount > 0) {
    y += 23;
    row(strings.discount, `-${price(order.discount)}`, { size: 13 });
  }
  if (rounding >= 1) {
    y += 23;
    row(strings.rounding, price(rounding), { size: 13 });
  }
  y += 18;
  rule();
  y += 31;
  row(strings.total, price(order.total), { size: 17, weight: 800 });
  y += 28;
  text(startX, strings.payment, { size: 12, weight: 800, anchor: startAnchor });
  y += 19;
  text(startX, order.isPaid ? strings.paid : strings.cash, { size: 12, anchor: startAnchor });
  y += 17;
  rule();
  const sheet = order.pieces?.length ? drawPieces(order.pieces) : null;
  if (sheet) {
    y += 18;
    const dot = (RIGHT - LEFT) / sheet.width;
    let runs = "";
    for (let line = 0; line < sheet.height; line += 1) {
      for (let x = 0; x < sheet.width; x += 1) {
        if (!sheet.dots[line * sheet.width + x]) continue;
        const from = x;
        while (x + 1 < sheet.width && sheet.dots[line * sheet.width + x + 1]) x += 1;
        runs += `M${from} ${line}h${x - from + 1}v1H${from}z`;
      }
    }
    nodes.push(`<path transform="translate(${LEFT} ${y}) scale(${dot})" d="${runs}" fill="${INK}" shape-rendering="crispEdges"/>`);
    y += sheet.height * dot;
  }
  y += 27;
  text(CENTER, strings.thanks, { size: 12, opacity: .7, anchor: "middle" });

  y += 16;
  const bars = 21;
  for (let index = 0; index < bars; index += 1) {
    const x = CENTER - (bars * 8 - 3) / 2 + index * 8;
    nodes.push(`<path d="M${x} ${y}h2v38h-2zM${x + 4} ${y}h1v38h-1z" fill="${INK}"/>`);
  }
  y += 54;
  text(CENTER, order.orderNumber, { size: 11, opacity: .65, anchor: "middle", ltr: true });
  y += 28;

  const bottom = y;
  const teeth = 40;
  const tooth = PAPER_WIDTH / teeth;
  let edge = `M${MARGIN} ${MARGIN}H${MARGIN + PAPER_WIDTH}V${bottom}`;
  for (let index = 0; index < teeth; index += 1) edge += `l${-tooth / 2} 5l${-tooth / 2} -5`;
  edge += "Z";
  const height = bottom + 5 + MARGIN;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${height}" viewBox="0 0 ${WIDTH} ${height}" font-family="${family}">`
    + `<defs><filter id="s" x="-10%" y="-5%" width="120%" height="112%"><feDropShadow dx="0" dy="5" stdDeviation="7" flood-color="${INK}" flood-opacity=".22"/></filter></defs>`
    + `<rect width="100%" height="100%" fill="${DESK}"/><path d="${edge}" fill="${PAPER}" filter="url(#s)"/>${nodes.join("")}</svg>`;
  return new Resvg(svg, { font, fitTo: { mode: "zoom", value: SCALE } }).render().asPng();
}
