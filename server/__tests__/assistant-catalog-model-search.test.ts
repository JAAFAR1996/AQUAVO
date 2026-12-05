import { PGlite } from "@electric-sql/pglite";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { AIToolsExecutor } from "../services/ai-tools.js";
import { getCatalogIntent } from "../services/assistant-catalog.js";

const fixture = vi.hoisted(() => ({ db: null as PgliteDatabase | null }));
vi.mock("../db.js", () => ({ getDb: () => fixture.db }));
const pg = new PGlite();
beforeAll(async () => {
    fixture.db = drizzle(pg);
    await pg.exec(`CREATE TABLE products (id text, name text, slug text, brand text, category text, subcategory text,
        currency text, price numeric, original_price numeric, stock integer, rating numeric, thumbnail text, images jsonb,
        description text, has_variants boolean, variants jsonb, specifications jsonb, deleted_at timestamptz)`);
    await pg.query(`INSERT INTO products (id,name,slug,category,currency,price,stock,has_variants,variants)
        VALUES ('p1','فلتر إسفنجي','sponge-filter','فلاتر','IQD',4000,10,true,$1::jsonb)`, [JSON.stringify([
        { id: "small", sku: "XY-180", label: "صغير", price: 3000, stock: 3 },
        { id: "large", sku: "XY-2835", label: "كبير", price: 5000, stock: 0 },
    ])]);
});
afterAll(() => pg.close());

it("finds a model stored only in option SKU and checks that exact option's stock", async () => {
    const executor = new AIToolsExecutor();
    async function search(code: string) {
        const intent = getCatalogIntent("بشكد " + code + "؟");
        if (intent.kind !== "search") throw new Error("Expected a catalog search");
        const result = await executor.searchProducts(intent.request);
        expect(result.success).toBe(true);
        return result.data;
    }
    expect(await search("XY-180")).toMatchObject([{ price: "3000", stock: 3, options: [{ label: "صغير" }] }]);
    expect(await search("XY-18")).toEqual([]);
    expect(await search("XY-2835")).toEqual([]);
});

it("checks only real thermometers when a shopper explicitly asks to buy one after the goldfish discussion", async () => {
    const question = "عندي حوض 10 لتروبي 4 كولد فش شنو حرارة مناسبة الة";
    expect(getCatalogIntent(question).kind).toBe("none");
    const intent = getCatalogIntent("زين أريد أشتري ميزان حرارة، شنو عدكم؟", [
        { role: "user", content: question }, { role: "assistant", content: "راقب حرارة المي وجودته." },
    ]);
    if (intent.kind !== "search") throw new Error("Expected a thermometer lookup");
    await pg.exec(`INSERT INTO products (id,name,slug,category,currency,price,stock,has_variants) VALUES
        ('thermometer','ميزان حرارة زجاجي للأحواض','glass-thermometer','الفحص والمراقبة','IQD',2000,2,false),
        ('cotton','قطن فلترة أبيض للأحواض','aquarium-filter-floss','فلترة','IQD',4498,5,false),
        ('aquarium','حوض فائق الشفافية بدون إطار','ultra-clear-tank','أحواض','IQD',48400,3,false),
        ('siphon','سيفون تنظيف الحوض وتغيير الماء','aquarium-siphon','تنظيف','IQD',6500,5,false)`);
    const result = await new AIToolsExecutor().searchProducts(intent.request);
    expect(result.data?.map(item => [item.id, item.price])).toEqual([["thermometer", "2000"]]);
    await pg.exec(`INSERT INTO products (id,name,slug,category,currency,price,stock,has_variants) VALUES
        ('digital','ميزان حرارة رقمي للأحواض','digital-thermometer','الفحص والمراقبة','IQD',6985,7,false)`);
    for (const query of [
        "عدكم ميزان حرارة رقمي للأحواض؟ أريد أعرف سعر الرقمي وحده.",
        "أريد ميزان حرارة رقمي، ما أريد الزجاجي",
        "Do you have a digital thermometer?",
        "بشكد ميزان الحرارة الرقمي؟",
    ]) {
        const filtered = getCatalogIntent(query);
        if (filtered.kind !== "search") throw new Error("Expected an explicitly typed request: " + query);
        const matches = await new AIToolsExecutor().searchProducts(filtered.request);
        expect(matches.data?.map(item => [item.id, item.price, item.stock])).toEqual([["digital", "6985", 7]]);
    }
    const glass = getCatalogIntent("بشكد ميزان حرارة زجاجي؟");
    if (glass.kind !== "search") throw new Error("Expected a glass thermometer lookup");
    expect((await new AIToolsExecutor().searchProducts(glass.request)).data?.map(item => item.id)).toEqual(["thermometer"]);
});

it("does not sell the other test option or a thermometer for a measured-substance request", async () => {
    await pg.query(`INSERT INTO products (id,name,slug,category,currency,price,stock,has_variants,variants)
        VALUES ('water-kit','اختبار سائل للأمونيا أو النتريت','water-kit','الفحص والمراقبة','IQD',12000,4,true,$1)`,
    [JSON.stringify([
        { id: "a", label: "اختبار الأمونيا", stock: 0, price: 12000 },
        { id: "n", label: "اختبار النتريت", stock: 4, price: 12000 },
    ])]);
    const executor = new AIToolsExecutor();
    for (const message of [
        "أكدر أشتري بس فحص واحد هسه. حوضي جديد وعندي فحص نتريت بالبيت، بس ما عندي فحص أمونيا. شنو أشتري وشكد سعره إذا متوفر؟",
        "عندي اختبار نتريت، أريد أشتري فحص أمونيا",
        "Do you have an ammonia test?",
    ]) {
        const intent = getCatalogIntent(message);
        expect(intent.kind).toBe("search");
        if (intent.kind !== "search") continue;
        const result = await executor.searchProducts(intent.request);
        expect(result.data).toEqual([]);
        expect(result).toMatchObject({ unavailable: [{ name: "اختبار سائل للأمونيا أو النتريت", label: "اختبار الأمونيا" }] });
    }
    const nitrite = getCatalogIntent("كم سعر فحص النتريت؟");
    if (nitrite.kind !== "search") throw new Error("Expected a testing kit search");
    const stocked = await executor.searchProducts(nitrite.request);
    expect(stocked.data).toMatchObject([{ id: "water-kit", options: [{ label: "اختبار النتريت", price: 12000 }] }]);
});

it("matches what a shopper measures with, distinguishing the requested thermometer from a heater", async () => {
    await pg.exec(`INSERT INTO products (id,name,slug,category,currency,price,stock,has_variants)
        VALUES ('heat','سخان ستانلس','heater','التحكم بالحرارة','IQD',15000,1,false)`);
    const intent = getCatalogIntent("أريد أعرف شكد حرارة المي وبس. أشتري ميزان حرارة لو لازم أشتري سخان حتى يقيسها؟");
    if (intent.kind !== "search") throw new Error("Expected a thermometer search");
    const result = await new AIToolsExecutor().searchProducts(intent.request);
    expect(result.data?.map(p=>p.id).sort()).toEqual(["digital","thermometer"]);
});

it("separates airline tubing, air stones, and siphons from accessories that mention them", async () => {
    await pg.exec(`INSERT INTO products (id,name,slug,category,currency,price,stock,has_variants) VALUES
      ('tube','خرطوم هواء للأحواض','hose','التهوية والأكسجين','IQD',2500,3,false),
      ('fitting','وصلات خرطوم هواء','hose-t','التهوية والأكسجين','IQD',800,2,false),
      ('air-stone','حجر هواء أسطواني','stones','التهوية والأكسجين','IQD',100,3,false),
      ('rock','حجر بركاني أسود','stone','تربة وديكور','IQD',3851,3,false),
      ('line','خيط تثبيت الموس على الحجر','moss','تربة وديكور','IQD',4500,3,false)`);
    const executor = new AIToolsExecutor();
    for (const [query,id] of [["صوندة هوا","tube"],["حجر هوا","air-stone"],["حجر بركاني","rock"],["سيفون","siphon"]]) {
        expect((await executor.searchProducts({query})).data?.map(p=>p.id)).toEqual([id]);
    }
});
