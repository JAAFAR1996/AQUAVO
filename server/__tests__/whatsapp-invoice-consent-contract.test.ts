import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const read=(path:string)=>readFileSync(resolve(process.cwd(),path),"utf8");

describe("manual WhatsApp invoice marketing consent",()=>{
  it("uses the linked terms page as the only consent, without a second checkbox",()=>{
    const view=read("client/src/pages/invoice-view.tsx");
    expect(view).not.toContain('type="checkbox"');
    expect(view).toContain('t("invoice-view.s42")');
    expect(view).toContain('localizePath("/terms", locale)');
    expect(view).toContain('whatsappConsentControl: "terms-page-v1"');
    for (const l of ["ar","en","ckb"]) {
      expect(JSON.parse(read(`client/src/locales/${l}/orders.json`))["invoice-view"].termsLink)
        .toBe(JSON.parse(read(`client/src/locales/${l}/checkout.json`)).confirm.terms);
      expect(JSON.parse(read(`client/src/locales/${l}/pages.json`)).terms.s67).toMatch(/فاتورة واتساب|WhatsApp invoice|پسووڵەی واتسئاپ/);
    }
  });

  it("persists the consent on the WhatsApp order before projecting it to CRM",()=>{
    const route=read("server/routes/invoice-v2.ts");
    expect(route).toContain("req.body?.whatsappOptionalMarketingOptIn === true");
    expect(route).toContain("captureOptionalConsent(tx, orderId, consentControl)");
    expect(route).toContain("whatsappMarketingOptIn,");
    expect(route).toContain("whatsappMarketingOptInAt: whatsappMarketingOptIn ? snapshotAt : undefined");
    expect(route).toContain("recordWhatsAppInvoiceMarketingOptIn(outcome.orderId)");
  });

  it("records WhatsApp invoice consent with the real source instead of labelling it checkout",()=>{
    const lifecycle=read("server/services/whatsapp-lifecycle.ts");
    expect(lifecycle).toContain('recordOrderWhatsAppMarketingOptIn(orderIdInput, "checkout")');
    expect(lifecycle).toContain('recordOrderWhatsAppMarketingOptIn(orderIdInput, "whatsapp")');
    expect(lifecycle).toContain("whatsapp_marketing_consent_source=${source}");
    expect(read("server/services/whatsapp-optional-consent.ts")).toContain("'delivery_care_and_replenishment'");
    expect(lifecycle).toContain("CASE WHEN o.source='whatsapp' THEN 'whatsapp' ELSE 'checkout' END AS consent_source");
    expect(lifecycle).toContain('consentSource === "whatsapp"');
  });
});
