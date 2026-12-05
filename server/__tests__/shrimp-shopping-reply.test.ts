import { describe, expect, it } from "vitest";
import { toAssistantOffer } from "../services/assistant-catalog.js";
import { renderShoppingReply } from "../services/shrimp-shopping-reply.js";

const product = { id:"p", name:"ميزان حرارة رقمي", slug:"thermo", currency:"IQD", stock:3, price:"7000", hasVariants:false } as Parameters<typeof toAssistantOffer>[0];
const offer = toAssistantOffer(product, {query:"ميزان حرارة"})!;
describe("storefront quote rendering", () => {
    it("renders only the product/option the model actually recommends, in the order mentioned", () => {
        const other = { ...offer, id:"other", name:"ميزان حرارة آخر" };
        const result = renderShoppingReply("أرشح [[item:2/1]] لأنك تريد تقيس بس.", [offer, other], "ar")!;
        expect(result.products.map(p=>p.id)).toEqual(["other"]);
        expect(result.text).toContain("7,000"); expect(result.text).not.toContain("[[");
        expect(renderShoppingReply("اللي عندك يكفي.", [offer],"ar")?.products).toEqual([]);
    });
    it.each(["هذي متوفرة بـ٥٬٨٠٠ د.ع", "| الصنف | السعر (د.ع) |\n| ضوء 12w | 5800 |",
        "The total is 40,000 IQD", "إجمالي السعر: ١٢ ألف", "[[item:2]]", "[[item:1/14]]"])("rejects an unverified quote or unresolved SKU: %s", draft=>{
        expect(renderShoppingReply(draft,[offer],"ar")).toBeUndefined();
    });
    it("preserves general advice with non-monetary quantities",()=>{
        expect(renderShoppingReply("لحوض ٤٠ لتر خلّي السخان حسب نوع السمچ.", [], "ar")?.text).toContain("٤٠ لتر");
    });
});
