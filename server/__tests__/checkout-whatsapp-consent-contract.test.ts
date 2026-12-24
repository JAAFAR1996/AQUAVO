import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const read=(path:string)=>readFileSync(resolve(process.cwd(),path),"utf8");

describe("checkout WhatsApp consent contract",()=>{
  it("uses one required checkbox for the terms and the WhatsApp messages",()=>{
    const view=read("client/src/components/cart/checkout/confirmation-view.tsx");
    expect(view).toContain('id="agree"');
    expect(view).toContain("setAgreed(accepted)");
    expect(view).toContain("setWhatsappMarketingOptIn(accepted)");
    expect(view).not.toContain('id="whatsapp-marketing-opt-in"');
    expect(view.match(/<Checkbox/g)).toHaveLength(1);
    for (const file of ["pages/checkout.tsx","components/cart/checkout-dialog.tsx","components/cart/checkout/confirmation-view.tsx"]) {
      expect(read(`client/src/${file}`)).toContain('whatsappConsentControl: "terms-bundled-v1"');
    }
    for (const file of ["pages/checkout.tsx","components/cart/checkout-dialog.tsx"]) {
      const source=read(`client/src/${file}`);
      expect(source).toContain("const [agreed, setAgreed] = useState(false)");
      expect(source).toMatch(/const handleBack = \(\) => \{\s+setAgreed\(false\);\s+setWhatsappMarketingOptIn\(false\);/);
    }
  });

  it("names the WhatsApp messages in the checkbox label in every language",()=>{
    const suffix=(l:string)=>JSON.parse(read(`client/src/locales/${l}/checkout.json`)).confirm.agreeSuffix;
    expect(suffix("ar")).toMatch(/عروض.*واتساب.*الإيقاف/);
    expect(suffix("en")).toMatch(/offers.*WhatsApp.*stop/);
    expect(suffix("ckb")).toMatch(/ئۆفەر.*واتساپ.*وەستاندن/);
    for (const l of ["ar","en","ckb"]) expect(suffix(l)).toContain("AQUAVO");
  });

  it("keeps WhatsApp communication terms inside the terms page",()=>{
    const terms=read("client/src/pages/terms.tsx");
    expect(terms).toContain('t("terms.s66")');
    expect(terms).toContain('t("terms.s67")');
    expect(terms).toContain('t("terms.s68")');
  });
});
