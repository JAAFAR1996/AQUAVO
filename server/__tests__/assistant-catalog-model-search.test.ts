import { PGlite } from "@electric-sql/pglite";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { AIToolsExecutor } from "../services/ai-tools.js";
import { getCatalogIntent } from "../services/assistant-catalog.js";

const fixture = vi.hoisted(() => ({ db: null as PgliteDatabase | null }));
vi.mock("../db.js", () => ({ getDb: () => fixture.db }));
const pg = new PGlite();
beforeAll(async () => {
    fixture.db = drizzle(pg);
    await pg.exec(`CREATE TABLE products (id text primary key, name text, slug text, brand text, category text, subcategory text,
        currency text, price numeric, original_price numeric, stock integer, rating numeric, thumbnail text, images jsonb,
        description text, has_variants boolean, variants jsonb, specifications jsonb, deleted_at timestamptz)`);
    await pg.query(`INSERT INTO products (id,name,slug,category,currency,price,stock,has_variants,variants)
        VALUES ('p1','فلتر إسفنجي','sponge-filter','فلاتر','IQD',4000,10,true,$1::jsonb)`, [JSON.stringify([
        { id: "small", sku: "XY-180", label: "صغير", price: 3000, stock: 3 },
        { id: "large", sku: "XY-2835", label: "كبير", price: 5000, stock: 0 },
    ])]);
});
beforeEach(async () => { await pg.exec("DELETE FROM products WHERE id <> 'p1'"); });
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
    await pg.exec(`INSERT INTO products (id,name,slug,category,currency,price,stock,has_variants) VALUES
        ('digital','ميزان حرارة رقمي للأحواض','digital-thermometer','الفحص والمراقبة','IQD',6985,7,false)`);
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
        VALUES ('heat','سخان ستانلس','heater','التحكم بالحرارة','IQD',15000,1,false),
        ('thermometer','ميزان حرارة زجاجي للأحواض','glass-thermometer','الفحص والمراقبة','IQD',2000,2,false),
        ('digital','ميزان حرارة رقمي للأحواض','digital-thermometer','الفحص والمراقبة','IQD',6985,7,false)`);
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
      ('line','خيط تثبيت الموس على الحجر','moss','تربة وديكور','IQD',4500,3,false),
      ('siphon','سيفون تنظيف الحوض وتغيير الماء','aquarium-siphon','تنظيف','IQD',6500,5,false)`);
    const executor = new AIToolsExecutor();
    for (const [query,id] of [["صوندة هوا","tube"],["حجر هوا","air-stone"],["حجر بركاني","rock"],["سيفون","siphon"]]) {
        expect((await executor.searchProducts({query})).data?.map(p=>p.id)).toEqual([id]);
    }
});

it("rechecks each exact siphon length, even when the prior reply lacked product details", async () => {
    await pg.query(`INSERT INTO products (id,name,slug,category,currency,price,stock,has_variants,variants)
        VALUES ('drain-size','سيفون تنظيف الحوض وتغيير الماء | 1.5 أو 1.7 متر','siphon-sizes','تنظيف','IQD',6500,5,true,$1)`,
    [JSON.stringify([
        { id: "short", label: "1.5 متر (مقوى)", stock: 2, price: 6500 },
        { id: "long", label: "1.7 متر (سميك)", stock: 3, price: 8500 },
    ])]);
    const history = [
        {role: "user" as const, content: "صوندة تنظيف وتبديل مي بطول ١٫٥ أو ١٫٧ متر. هاي صوندتين سوه لو أختار طول واحد؟"},
        {role: "assistant" as const, content: "ما كدرت أكمل الجواب."},
    ];
    const executor = new AIToolsExecutor();
    for (const [question, price, stock] of [
        ["صوندة تبديل مي ١٫٥ متر شكد سعرها؟", 6500, 2],
        ["صوندة تبديل مي ١٫٧ متر شكد سعرها؟", 8500, 3],
        ["الأطول هو الأغلى أكيد؟ شكد سعر ١٫٧ وحده إذا متأكد؟", 8500, 3],
        ["أني أريد طول متر ونص تحديداً، إذا سعره ما مبين لا تعطيني سعر الأطول. تگدر تتأكد من توفره؟", 6500, 2],
    ] as const) {
        const intent = getCatalogIntent(question, history);
        if (intent.kind !== "search") throw new Error("Expected a siphon variant lookup");
        const result = await executor.searchProducts(intent.request);
        expect(result.data).toMatchObject([{ id: "drain-size", price: String(price), stock, options: [{ price }] }]);
    }
    expect(getCatalogIntent("شلون أغسل صوندة تنظيف بطول ١٫٥ متر؟", history).kind).toBe("none");
});

it("retains the last compatible family and size, and checks the positively requested colour on each option", async () => {
    await pg.query(`INSERT INTO products (id,name,slug,category,currency,price,stock,has_variants,variants)
        VALUES ('stone','حجر بركاني أحمر أو أسود','lava','ديكور','IQD',5000,7,true,$1)`, [JSON.stringify([
        { id: "red", label: "أحمر 5–8 سم", price: 5000, stock: 3 },
        { id: "black", label: "أسود 5–8 سم", price: 7000, stock: 0 },
        { id: "other", label: "أسود 3–5 سم", price: 4000, stock: 4 },
    ])]);
    const history = [{role: "user" as const, content: "الحجر البركاني مكتوب عليه ٥–٨ سم. هذا حجم الحجر لو عدد القطع؟"}];
    const question = "أريد حجر أسود مو أحمر. إذا المتوفر بهالقياس أحمر بس، كلي ماكو أسود. عندكم أسود بنفس القياس وشكد سعر الخيار نفسه؟";
    const intent = getCatalogIntent(question, history);
    if (intent.kind !== "search") throw new Error("Missing follow-up lookup");
    expect(intent.request).toMatchObject({ query: "حجر بركاني", measurements: ["5-8cm"] });
    const result = await new AIToolsExecutor().searchProducts(intent.request);
    expect(result.data).toEqual([]);
    expect(result.unavailable?.map(item => item.label)).toEqual(["أسود 5–8 سم"]);
    expect(getCatalogIntent(question).kind).toBe("clarify");
    expect(getCatalogIntent("عندكم سخان بنفس القياس؟", history)).not.toMatchObject({ request: { query: "حجر بركاني" } });
    expect(getCatalogIntent("شلون أنظف الحجر الأسود بنفس القياس؟", history).kind).toBe("none");
});

it("resolves the box mentioned earlier and keeps a request for published dimensions and price within budget", async () => {
    await pg.exec(`INSERT INTO products (id,name,slug,category,currency,price,stock,has_variants,specifications) VALUES
        ('net','شبكة عزل الأسماك','breeder-net','مستلزمات','IQD',4000,7,false,'{}'),
        ('box','صندوق ولادة عائم','breeder-box','مستلزمات','IQD',13000,7,false,'{"الأبعاد":"20×12×10 سم"}'),
        ('acrylic','حاضنة أكريليك لصغار الأسماك | 20×10×10 سم','breeder-acrylic','مستلزمات','IQD',9000,3,false,'{}')`);
    const opening = "أكو صندوق صغير يتعلّق داخل الحوض للولادات؟ شنو الفرق بين الشبك والبلاستك المثقّب؟";
    expect(getCatalogIntent(opening)).toMatchObject({kind: "search", request: {query: "صندوق ولادة"}});
    const previous = [
        {role: "user" as const, content: opening},
        {role: "user" as const, content: "شلون أعرف الصندوق يركب؟"},
        {role: "user" as const, content: "ميّه منفصل لو نفس مي الحوض؟"},
    ];
    const followup = "ميزانيتي ١٠ آلاف. عندكم صندوق بمقاسات موضّحة وسعر ضمنها؟ إذا المشبك ما معروف قياسه نبّهني.";
    const intent = getCatalogIntent(followup, previous);
    if (intent.kind !== "search") throw new Error("Missing breeder box lookup");
    expect(intent.request).toMatchObject({ query: "صندوق ولادة", budget: {iqd: 10000} });
    expect((await new AIToolsExecutor().searchProducts(intent.request)).data?.map(item=>item.id)).toEqual(["acrylic"]);
    for (const question of ["عندكم صندوق تخزين؟", "عندكم فلتر للصندوق؟"]) {
        expect(getCatalogIntent(question, previous)).not.toMatchObject({request:{query:"صندوق ولادة"}});
    }
    expect(getCatalogIntent(followup, [...previous, {role:"user",content:"أريد أشتري سخان"}]))
        .not.toMatchObject({request:{query:"صندوق ولادة"}});
});

it("binds a package question to the tank size the shopper selected, including a sold-out size", () => {
    const contents = "إذا اخترت الأول، السعر للحوض الفارغ لو وياه غطا وإنارة وفلتر؟ شنو يجي فعلاً؟";
    const history = [
        { role: "user" as const, content: "أريد حوض كزاز لطاولة ٤٥ سم طول و٣٠ عرض" },
        { role: "user" as const, content: "إذا الحوض ٤٠ طول و٢٣ عرض و٢٥ ارتفاع بالسنتيمتر، يطلع شكد لتر تقريباً قبل الرمل؟" },
        { role: "user" as const, content: "شفت قياس ٤٠ × ٤٠ × ٤٠ هم، يصير عالطاولة؟" },
    ];
    expect(getCatalogIntent(contents, history)).toMatchObject({ kind: "search", request: { query: "حوض", measurements: ["40×23×25cm"] } });
    expect(getCatalogIntent(contents.replace("الأول", "الثاني"), history)).toMatchObject({ request: { measurements: ["40×40×40cm"] } });
    expect(getCatalogIntent(contents, history.slice(0, 1))).toEqual({ kind: "clarify" });
});

it("identifies the liquid for preparing tap water in beginner language without offering a tank", () => {
    expect(getCatalogIntent("أريد أشتري ذاك السائل اللي ينحط بمي الحنفية قبل لا أدخله للحوض. شنو اسمه وشنو أدوّر مكتوب على القنينة؟"))
        .toMatchObject({ kind: "search", request: { query: "مزيل كلور" } });
    expect(getCatalogIntent("أريد قطرات فحص مي الحنفية قبل التبديل")).not.toMatchObject({ request: { query: "مزيل كلور" } });
    expect(getCatalogIntent("أريد أشتري فلتر لمي الحنفية قبل أضيف السائل للحوض")).toMatchObject({ request: { query: "فلتر" } });
});

it("resolves complete public titles even when category classification suggests a different accessory", async () => {
    const name = "غراء أكواسكيب لتثبيت الموس | 5 غرام";
    await pg.query("INSERT INTO products (id,name,slug,currency,price,stock,has_variants) VALUES ($1,$2,$3,'IQD',1250,2,false)", ["glue",name,"glue"]);
    await pg.query("INSERT INTO products (id,name,slug,currency,price,stock,has_variants) VALUES ('old',$1,'old','IQD',1000,0,false),('pending',$2,'pending','IQD',0,2,false)", [name+" قديم",name+" جديد"]);
    const executor = new AIToolsExecutor();
    const live = await executor.searchProducts({ query: "حوض", publishedTitle: name });
    expect(live.exactTitle).toMatchObject({ name, soldOut: false });
    expect(live.data?.map(v => v.id)).toEqual(["glue"]);
    const sold = await executor.searchProducts({ query: "حوض", publishedTitle: name+" قديم" });
    expect(sold).toMatchObject({ data: [], exactTitle: { soldOut: true } });
    const unknown = await executor.searchProducts({ query: "حوض", publishedTitle: name+" جديد" });
    expect(unknown).toMatchObject({ data: [], exactTitle: { soldOut: false } });
});
