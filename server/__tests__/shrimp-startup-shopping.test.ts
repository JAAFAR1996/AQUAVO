import { it, expect } from "vitest";
import { quoteStartupEssentials } from "../services/shrimp-startup-shopping.js";
import { toAssistantOffer, type CatalogRequest } from "../services/assistant-catalog.js";

const query = "أول مرة أسوي حوض، عندي ٤٠ ألف وحوض ٤٠ لتر فارغ. شنو أشتري أول شي قبل السمچ؟";
const base = { currency: "IQD", stock: 1, price: "4000", hasVariants: false } as Parameters<typeof toAssistantOffer>[0];
const search = async (request: CatalogRequest) => {
    const name = request.query + " " + (request.testFor?.join(" ") ?? "");
    const found = toAssistantOffer({ ...base, id: name, name, slug: "item", price: request.query === "مزيل كلور" ? "5000" : "12000" }, {query:""});
    return { success: true, data: found ? [found] : [] };
};
it("sums distinct verified necessities and excludes equipment the beginner owns", async()=>{
    const result = await quoteStartupEssentials("رتّبلي قائمة قصيرة تحت الـ٤٠ ألف واستبعد اللي عندي", [
        {role:"user", content:query}, {role:"user", content:"تذكرت عندي فلتر شغال وميزان حرارة."},
    ],"ar", search);
    expect(result?.text).toContain("29,000");
    expect(result?.products.map(p=>p.price)).toEqual(["5000","12000","12000"]);
    expect(result?.products.some(p=>p.name.includes("فلتر"))).toBe(false);
});
it("does not turn a partial or unavailable starter quote into a complete priced bundle", async()=>{
    const result = await quoteStartupEssentials(query, [], "ar", async()=>({success:false}));
    expect(result?.text).toContain("ما كدرت");
    expect(result?.products).toEqual([]);
    expect(result?.text).not.toContain("0 د.ع");
    expect(await quoteStartupEssentials("عندي حوض بحري جديد شنو اشتري اول شي ضمن ميزانيتي 40 ألف",[],"ar",search)).toBeUndefined();
});

it("uses option-level analytes and charges once for a single kit covering both tests", async () => {
    const requests: CatalogRequest[] = [];
    const kit = toAssistantOffer({ ...base, id: "multipanel", slug: "multipanel", name: "فحص أمونيا ونتريت", price: "3000" }, { query: "" })!;
    const quote = await quoteStartupEssentials(query, [], "ar", async request => {
        requests.push(request);
        return { success: true, data: request.testFor ? [kit] : [] };
    });
    expect(requests.flatMap(r => r.testFor ?? [])).toEqual(["ammonia", "nitrite"]);
    expect(quote?.products).toHaveLength(1);
    expect(quote?.text).toContain("3,000");
    expect(quote?.text).not.toContain("6,000");
});
