/** Verify the compiled admin invoice using synthetic, local-only API fixtures. */
import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { chromium, expect } from "@playwright/test";

const root = resolve("dist/public");
const output = resolve(process.env.AQUAVO_VERIFICATION_OUTPUT || "/tmp/aquavo-payment-invoice-verification");
const shell = await readFile(resolve(root, "index.html")).catch(error => {
  if (error.code !== "ENOENT") throw error;
  return readFile("dist/ssr-template/index.html");
});
const types = {
  ".js": "text/javascript", ".css": "text/css", ".woff": "font/woff", ".woff2": "font/woff2",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp",
};
const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://127.0.0.1").pathname;
  if (path === "/admin") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(shell);
    return;
  }
  try {
    const asset = resolve(root, "." + decodeURIComponent(path));
    if (!asset.startsWith(root + sep)) throw new Error("outside build");
    const bytes = await readFile(asset);
    res.writeHead(200, { "content-type": types[extname(asset)] ?? "application/octet-stream" }).end(bytes);
  } catch { res.writeHead(404).end(); }
});

const baseOrder = {
  id: "fixture-order", orderNumber: "TEST-PAYMENT-INVOICE", userId: "fixture-customer",
  customerName: "عميل اختبار", customerEmail: "fixture@example.invalid",
  shippingAddress: { addressLine1: "عنوان اختبار", city: "السليمانية", country: "العراق" },
  items: [{ productId: "fixture-tank", productName: "حوض Ultra Clear", quantity: 1,
    price: 55500, priceAtPurchase: "55500", variantLabel: "40×40×40 سم — كزاز 6 ملم" }],
  total: 60500, roundedTotal: 60500, shippingCost: 5000, discountTotal: 0,
  codReceived: false, archivedAt: null,
  createdAt: "2026-12-01T06:23:19.012Z", updatedAt: "2026-12-01T07:00:03.762Z",
};

const cases = [
  {
    name: "wayl-pending", method: "دفع إلكتروني عبر Wayl", label: "بانتظار تأكيد الدفع الإلكتروني",
    patch: { status: "pending_payment", paymentStatus: "pending", paymentMethod: "wayl", paymentRecordStatus: "pending" },
    forbidden: ["الدفع الإلكتروني مؤكد", "المبلغ المدفوع نقداً"],
  },
  {
    name: "wayl-paid", method: "دفع إلكتروني عبر Wayl", label: "الدفع الإلكتروني مؤكد",
    patch: { status: "pending", paymentStatus: "paid", paymentMethod: "wayl", paymentRecordStatus: "completed" },
    forbidden: ["بانتظار تأكيد الدفع الإلكتروني", "المبلغ المدفوع نقداً"],
  },
  {
    name: "cod-pending", method: "الدفع عند الاستلام", label: "يدفع نقدا للمندوب عند الاستلام",
    patch: { status: "pending", paymentStatus: "pending", paymentMethod: "cod", paymentRecordStatus: "pending", codReceived: false },
    forbidden: ["التحصيل النقدي موثق", "الدفع الإلكتروني مؤكد", "المبلغ المدفوع نقداً"],
  },
  {
    name: "cod-received", method: "الدفع عند الاستلام", label: "التحصيل النقدي موثق",
    patch: { status: "delivered", paymentStatus: "paid", paymentMethod: "cod", paymentRecordStatus: "completed", codReceived: true },
    forbidden: ["التحصيل النقدي غير موثق", "الدفع الإلكتروني مؤكد", "المبلغ المدفوع نقداً"],
  },
  {
    name: "wayl-pending-long", method: "دفع إلكتروني عبر Wayl", label: "بانتظار تأكيد الدفع الإلكتروني",
    patch: { status: "pending_payment", paymentStatus: "pending", paymentMethod: "wayl", paymentRecordStatus: "pending",
      items: Array.from({ length: 12 }, (_, index) => ({
        productId: `fixture-item-${index + 1}`, productName: `منتج اختبار الطباعة ${index + 1}`,
        quantity: 1, price: 4625, priceAtPurchase: "4625",
      })),
    },
    forbidden: ["الدفع الإلكتروني مؤكد", "المبلغ المدفوع نقداً"],
  },
];

async function assertSummaryFits(summary, viewportWidth, description) {
  const box = await summary.boundingBox();
  assert.ok(box, `${description}: payment summary must have a box`);
  assert.ok(box.x >= -1 && box.x + box.width <= viewportWidth + 1, `${description}: summary extends beyond viewport`);
  const metrics = await summary.evaluate(element => {
    const rect = element.getBoundingClientRect();
    const textBounds = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const part of range.getClientRects()) textBounds.push({ left: part.left, right: part.right });
    }
    return { left: rect.left, right: rect.right, client: element.clientWidth, scroll: element.scrollWidth, textBounds };
  });
  assert.ok(metrics.scroll <= metrics.client + 1, `${description}: payment summary has horizontal overflow`);
  for (const text of metrics.textBounds) {
    assert.ok(text.left >= metrics.left - 1 && text.right <= metrics.right + 1,
      `${description}: payment text is clipped horizontally`);
  }
}

async function assertPrintIsolation(page, dialog, description) {
  const layout = await dialog.evaluate(element => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    const footer = element.querySelector('[data-testid="admin-order-invoice-footer"]');
    const footerRect = footer?.getBoundingClientRect();
    const overflowingText = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim() || node.parentElement?.tagName === "STYLE") continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const part of range.getClientRects()) {
        if (part.width === 0 || part.height === 0) continue;
        if (part.top < rect.top - 1 || part.bottom > rect.bottom + 1) {
          overflowingText.push({ text: node.textContent.trim().slice(0, 100), top: part.top, bottom: part.bottom });
        }
      }
    }
    return {
      position: style.position, maxHeight: style.maxHeight, overflowY: style.overflowY,
      transform: style.transform, translate: style.translate,
      height: rect.height, clientHeight: element.clientHeight, scrollHeight: element.scrollHeight,
      top: rect.top, bottom: rect.bottom, footerTop: footerRect?.top, footerBottom: footerRect?.bottom,
      visibleButtons: [...element.querySelectorAll("button")].filter(button => button.getClientRects().length > 0).length,
      outsideVisible: [...document.body.children].filter(sibling => sibling !== element && !sibling.contains(element)
        && sibling.getClientRects().length > 0).map(sibling => ({ tag: sibling.tagName, id: sibling.id })),
      bodyBackground: getComputedStyle(document.body).backgroundColor,
      overflowingText,
    };
  });
  // Keep the measurements even when an invariant fails, so a failed gate is reviewable.
  await writeFile(resolve(output, description + "-print-layout.json"), JSON.stringify(layout, null, 2));
  console.log(`${description} print layout: ${JSON.stringify(layout)}`);
  assert.equal(layout.position, "static", `${description}: invoice must flow across printed pages`);
  assert.equal(layout.maxHeight, "none", `${description}: no viewport-height clipping`);
  assert.equal(layout.overflowY, "visible", `${description}: no scroll container in print`);
  assert.equal(layout.transform, "none", `${description}: no modal transform in print`);
  assert.ok(layout.translate === "none" || layout.translate === "0px", `${description}: no modal translation in print`);
  assert.ok(layout.scrollHeight <= layout.clientHeight + 1, `${description}: all invoice content must fit its print box`);
  assert.deepEqual(layout.overflowingText, [], `${description}: printed text bounds must fit the invoice`);
  assert.ok(layout.footerTop >= layout.top && layout.footerBottom <= layout.bottom + 1,
    `${description}: complete footer must be inside the unclipped invoice`);
  assert.equal(layout.visibleButtons, 0, `${description}: no close/action buttons in print`);
  assert.deepEqual(layout.outsideVisible, [], `${description}: dashboard and backdrop must not print`);
  assert.equal(layout.bodyBackground, "rgb(255, 255, 255)", `${description}: paper background must be white`);
  await expect(page.locator("#root")).toBeHidden();
  await expect(dialog.locator("[data-admin-invoice-screen-only]")).toBeHidden();
  await expect(dialog.getByTestId("admin-order-invoice-footer")).toBeVisible();
  return layout;
}

let browser;
const results = [];
try {
  await mkdir(output, { recursive: true });
  await new Promise((done, reject) => server.once("error", reject).listen(0, "127.0.0.1", done));
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({
    executablePath: process.env.AQUAVO_BROWSER_EXECUTABLE || undefined,
  });
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 1000 }]) {
    for (const scenario of cases) {
      const context = await browser.newContext({ viewport, locale: "en-US", serviceWorkers: "block", reducedMotion: "reduce" });
      const page = await context.newPage();
      const errors = [];
      const externalRequests = [];
      const order = { ...baseOrder, ...scenario.patch };
      const name = `${scenario.name}-${viewport.width}`;
      try {
        page.on("pageerror", error => errors.push(error.message));
        await page.addInitScript(() => localStorage.setItem("aquavo_first_dive_seen_v2", "1"));
        await context.route("**/*", route => {
          const { origin: requestOrigin, pathname } = new URL(route.request().url());
          if (requestOrigin !== origin) {
            externalRequests.push(pathname);
            return route.abort();
          }
          if (!pathname.startsWith("/api/")) return route.continue();
          let data;
          if (pathname === "/api/user") data = { id: "fixture-admin", role: "admin", email: "admin@example.invalid" };
          else if (pathname === "/api/admin/orders") data = [order];
          else if (pathname === "/api/admin/accounting/return-events") data = { data: [] };
          else if (pathname === "/api/metadata/all") data = { success: true, data: { categories: [], brands: [], specifications: [] } };
          else if (pathname.endsWith("/purge-eligibility")) data = { canPurge: false };
          else if (pathname === "/api/admin/customer-messaging/jobs") data = { jobs: [] };
          else if (pathname.endsWith("/events") && pathname.startsWith("/api/admin/fulfillment/")) data = { events: [] };
          // Shapes mirror useOrderDraft/useOrderProfitability/useCartons/useOrderReturnLoss.
          // These local empty states keep unrelated fulfillment fixtures readable;
          // no real draft mutation or financial data is requested.
          else if (pathname === "/api/admin/fulfillment/orders/fixture-order/draft") data = { draft: null };
          else if (pathname === "/api/admin/fulfillment/orders/fixture-order/profitability") data = { breakdown: null };
          else if (pathname === "/api/admin/fulfillment/materials") data = { materials: [] };
          else if (pathname === "/api/admin/fulfillment/reference") data = { manualCategories: [], eventTypes: [] };
          else if (pathname === "/api/admin/packaging/cartons") data = { items: [] };
          else if (pathname === "/api/admin/packaging/orders/fixture-order/return-loss") data = { rows: [], orderTotal: null };
          else if (pathname === "/api/products" || pathname === "/api/products/smart-search") data = { products: [] };
          else return route.fulfill({ status: 404, json: { error: "FIXTURE_NOT_CONFIGURED" } });
          return route.fulfill({ json: data });
        });
        await page.goto(origin + "/admin?section=orders");
        const row = page.getByRole("row").filter({ hasText: baseOrder.orderNumber });
        await expect(row).toBeVisible({ timeout: 25000 });
        if (order.status === "pending_payment") {
          await expect(row).toContainText("بانتظار تأكيد الدفع الإلكتروني");
          await expect(row.getByText("بانتظار تأكيد الدفع", { exact: true })).toBeVisible();
          await expect(row).not.toContainText("بانتظار دفع الزبون");
        }
        await row.getByRole("button").first().click();
        const dialog = page.getByRole("dialog");
        await expect(dialog.getByRole("heading", { name: "فاتورة الطلب", exact: true })).toBeVisible();
        const summary = dialog.getByTestId("admin-order-payment-summary");
        await expect(summary).toBeVisible();
        // Center the complete summary inside the mobile scroll viewport.
        await summary.evaluate(element => element.scrollIntoView({ block: "center" }));
        for (const text of ["إجمالي الطلب:", "60,500", "طريقة الدفع:", "حالة الدفع:", scenario.method, scenario.label]) {
          await expect(summary).toContainText(text);
        }
        for (const text of scenario.forbidden) await expect(summary).not.toContainText(text);
        await assertSummaryFits(summary, viewport.width, name + " screen");
        const screenSummaryBox = await summary.boundingBox();
        const screenDialogBox = await dialog.boundingBox();
        assert.ok(screenSummaryBox.y >= screenDialogBox.y && screenSummaryBox.y + screenSummaryBox.height <= screenDialogBox.y + screenDialogBox.height,
          name + ": complete summary must be inside the screen scroll viewport");
        await page.screenshot({ path: resolve(output, name + "-screen.png") });

        const printButton = dialog.getByRole("button", { name: /طباعة/ });
        await expect(printButton).toHaveCount(1);
        await dialog.evaluate(element => { element.scrollTop = 0; });
        await page.emulateMedia({ media: "print" });
        await expect(printButton).toBeHidden();
        await expect(summary).toBeVisible();
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(summary).toContainText(scenario.label);
        for (const text of scenario.forbidden) await expect(summary).not.toContainText(text);
        // Capture the complete print result before checking geometry, including failures.
        await page.screenshot({ path: resolve(output, name + "-print.png"), fullPage: true });
        if (scenario.name.startsWith("wayl-pending")) {
          await page.pdf({ path: resolve(output, name + "-print.pdf"), format: "A4", preferCSSPageSize: true, printBackground: true });
        }
        const printLayout = await assertPrintIsolation(page, dialog, name);
        await assertSummaryFits(summary, viewport.width, name + " print");
        await expect(dialog.locator("tbody tr")).toHaveCount(order.items.length);
        await expect(dialog.locator("tbody tr").last()).toContainText(order.items.at(-1).productName);
        // The style lives in this portal. Closing it must restore unrelated page printing.
        await page.emulateMedia({ media: "screen" });
        await dialog.getByRole("button", { name: "إغلاق", exact: true }).click();
        await expect(dialog).toBeHidden();
        await page.emulateMedia({ media: "print" });
        await expect(page.locator("#root")).toBeVisible();
        assert.deepEqual(errors, [], name + ": no browser JavaScript exceptions");
        results.push({ name, paymentLabel: scenario.label, amount: 60500, screen: "passed", print: "passed",
          printIsolation: "passed", completeInvoice: "passed", printStyleCleanup: "passed", printLayout,
          horizontalOverflow: false, pageErrors: errors, blockedExternalRequests: externalRequests.length });
        console.log(`${name}: payment labels, complete isolated print, print cleanup and mobile layout passed`);
      } finally { await context.close(); }
    }
  }
  await writeFile(resolve(output, "results.json"), JSON.stringify({ verifiedAt: new Date().toISOString(), results }, null, 2));
  console.log(`Browser verification evidence: ${output}`);
} finally {
  await browser?.close();
  if (server.listening) await new Promise(done => server.close(done));
}
