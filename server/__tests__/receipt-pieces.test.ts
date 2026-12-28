import { afterEach, describe, expect, it, vi } from "vitest";
import { drawPieces, piecePictureUrl, pieceUrls, SHEET_WIDTH, type Picture } from "../../shared/receipt-pieces.js";
import { loadPiecePictures } from "../services/receipt-piece-pictures.js";
import { renderOrderReceiptImage, type ReceiptImageOrder } from "../services/order-receipt-image.js";

type Pixel = readonly [number, number, number, number];
const CLEAR: Pixel = [0, 0, 0, 0];
const WHITE: Pixel = [255, 255, 255, 255];
const DARK: Pixel = [20, 20, 20, 255];

/** A 40×40 block in the middle of a 100×100 picture. */
function block(around: Pixel, inside: Pixel): Picture {
  const data = new Uint8Array(100 * 100 * 4);
  for (let y = 0; y < 100; y += 1) {
    for (let x = 0; x < 100; x += 1) {
      data.set(x >= 30 && x < 70 && y >= 30 && y < 70 ? inside : around, (y * 100 + x) * 4);
    }
  }
  return { width: 100, height: 100, data };
}
const inkIn = (sheet: NonNullable<ReturnType<typeof drawPieces>>, x: number, y: number) => sheet.dots[y * sheet.width + x];

describe("the bought pieces on the receipt", () => {
  it("prints a dark product as ink and leaves the paper around it bare", () => {
    const sheet = drawPieces([block(CLEAR, DARK)])!;
    expect(sheet.width).toBe(SHEET_WIDTH);
    expect(inkIn(sheet, SHEET_WIDTH / 2, 80)).toBe(1);
    expect(inkIn(sheet, 10, 80)).toBe(0);
  });

  it("does not print the white sheet a product was photographed on", () => {
    const sheet = drawPieces([block(WHITE, DARK)])!;
    expect(Array.from(sheet.dots)).toEqual(Array.from(drawPieces([block(CLEAR, DARK)])!.dots));
  });

  it("outlines a white product so it stays visible on the paper", () => {
    const sheet = drawPieces([block(CLEAR, WHITE)])!;
    const row = Array.from(sheet.dots.slice(80 * sheet.width, 81 * sheet.width));
    expect(row.filter(Boolean)).toHaveLength(2);
  });

  it("prints nothing for pictures without a product", () => {
    expect(drawPieces([])).toBeNull();
    expect(drawPieces([block(WHITE, WHITE)])).toBeNull();
    expect(drawPieces([block(CLEAR, CLEAR)])).toBeNull();
  });

  it("keeps up to eight different pictures and only web or site addresses", () => {
    const many = Array.from({ length: 12 }, (_, n) => ({ image: `https://res.cloudinary.com/a/${n}.png` }));
    expect(pieceUrls(many)).toHaveLength(8);
    expect(pieceUrls([{ image: "/images/a.png" }, { image: "/images/a.png" }, { image: "" }, {}, { image: null },
      { image: "//other.test/a.png" }, { image: "javascript:alert(1)" }])).toEqual(["/images/a.png"]);
  });

  it("asks Cloudinary for a small copy and leaves other addresses alone", () => {
    expect(piecePictureUrl("https://res.cloudinary.com/x/image/upload/v12/a/b.webp"))
      .toBe("https://res.cloudinary.com/x/image/upload/c_limit,w_480,h_480/f_png/v12/a/b.webp");
    expect(piecePictureUrl("/images/a.png")).toBe("/images/a.png");
  });
});

describe("the pieces on the WhatsApp picture", () => {
  afterEach(() => vi.unstubAllGlobals());
  const order: ReceiptImageOrder = {
    orderNumber: "FH-1", createdAt: new Date("2026-12-27T10:00:00Z"), locale: "ar",
    items: [{ name: "فلتر", quantity: 1, total: 9000 }], deliveryFee: 5000, discount: 0, total: 14000, isPaid: false,
  };
  const png = async () => {
    const { Resvg } = await import("@resvg/resvg-js");
    return new Resvg('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><rect x="10" y="10" width="40" height="40" fill="#111"/></svg>').render().asPng();
  };
  const height = (image: Uint8Array) => Buffer.from(image).readUInt32BE(20);

  it("adds the pictures to the receipt", async () => {
    const picture = await png();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array(picture))));
    const pieces = await loadPiecePictures(["https://res.cloudinary.com/x/image/upload/v1/a.png"]);
    expect(pieces).toHaveLength(1);
    const plain = await renderOrderReceiptImage(order);
    expect(height(await renderOrderReceiptImage({ ...order, pieces }))).toBeGreaterThan(height(plain));
    expect(height(await renderOrderReceiptImage({ ...order, pieces: [] }))).toBe(height(plain));
  });

  it("leaves out pictures that are missing, broken or on another site", async () => {
    const fetchMock = vi.fn(async (url: URL) => {
      if (url.pathname.endsWith("gone.png")) return new Response("", { status: 404 });
      if (url.pathname.endsWith("page.png")) return new Response("<html>");
      throw new Error("timeout");
    });
    vi.stubGlobal("fetch", fetchMock);
    expect(await loadPiecePictures(["/images/gone.png", "/images/page.png", "/images/slow.png", "https://other.test/a.png"])).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
