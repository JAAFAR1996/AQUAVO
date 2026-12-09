// capture uses up to ten public chat requests, which may incur inference fees.
// Run capture for each authorized backend (or before and after the same deployment),
// then give only review.json to the reviewer. Opening key.json reveals the endpoints.
import { randomInt } from "node:crypto";
import { mkdir, open, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { askShrimp } from "./shrimp-client.mjs";
import { scenarios } from "./shrimp-scenarios.mjs";

const exclusive = { flag: "wx", mode: 0o600 };
const stringify = value => JSON.stringify(value, null, 2) + "\n";

async function snapshotProduct(origin, slug) {
    const response = await fetch(new URL("/api/products?limit=500", origin), { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`Catalog HTTP ${response.status}`);
    const { products } = await response.json();
    const product = products.find(item => item.slug === slug);
    if (!product) return { verification: "missing_from_snapshot", slug };
    return {
        slug, name: product.name, price: product.price, stock: product.stock,
        variants: (product.variants ?? []).map(({ label, price, stock, isArchived, availabilityStatus, priceStatus }) =>
            ({ label, price, stock, isArchived, availabilityStatus, priceStatus })),
    };
}

async function capture(target, revision, destination, ids) {
    if (!target || !revision || !destination) throw new Error("Pass an authorized storefront origin, release label and new capture file.");
    const url = new URL(target);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Use an HTTP(S) storefront origin without credentials.");
    if (ids.some(id => !scenarios.some(scenario => scenario.id === id))) throw new Error("Unknown scenario ID.");
    const selected = scenarios.filter(scenario => !ids.length || ids.includes(scenario.id));
    const output = await open(destination, "wx", 0o600);
    try {
        await output.writeFile(stringify(await collect(url.origin, revision, selected)));
    } finally {
        await output.close();
    }
}

async function collect(origin, revision, selected) {
    const cases = [];
    for (const scenario of selected) {
        const history = [];
        const turns = [];
        const record = { id: scenario.id, locale: scenario.locale, turns };
        cases.push(record);
        if (scenario.catalogSlug) {
            try {
                record.catalog = await snapshotProduct(origin, scenario.catalogSlug);
            } catch (error) {
                record.catalog = { verification: "unavailable", reason: error.message };
            }
        }
        for (const question of scenario.turns) {
            const start = performance.now();
            try {
                const data = await askShrimp(origin, scenario.locale, history, question);
                turns.push({
                    question, answer: data.response, answerSource: data.answerSource ?? null,
                    products: data.products.map(({ name, slug, price, priceDisplay }) => ({ name, slug, price, priceDisplay })),
                    references: data.sources ?? [], elapsedMs: Math.round(performance.now() - start),
                });
            } catch (error) {
                turns.push({ question, error: error.message });
                break; // An incomplete turn must not become invented assistant history.
            }
        }
    }
    return { origin, revision, capturedAt: new Date().toISOString(), cases };
}

async function compare(firstPath, secondPath, directory) {
    if (!firstPath || !secondPath || !directory) throw new Error("Pass two capture files and a new output directory.");
    const inputs = await Promise.all([firstPath, secondPath].map(async path => JSON.parse(await readFile(path, "utf8"))));
    const ids = inputs[0].cases.map(item => item.id);
    if (!ids.length || inputs[1].cases.length !== ids.length || new Set(ids).size !== ids.length) throw new Error("Capture case sets differ.");
    const key = [];
    const pairs = ids.map(id => {
        const scenario = scenarios.find(item => item.id === id);
        if (!scenario) throw new Error(`Unknown scenario: ${id}`);
        const slots = randomInt(2) ? inputs : [...inputs].reverse();
        key.push({ id, A: slots[0].revision, B: slots[1].revision });
        const [A, B] = slots.map(input => {
            const record = input.cases.find(item => item.id === id);
            if (!record || record.locale !== scenario.locale || !record.turns.length || record.turns.length > scenario.turns.length
                || (record.turns.length < scenario.turns.length && !record.turns.at(-1).error)) throw new Error(`Mismatched scenario ${id}`);
            const turns = record.turns.map((turn, i) => {
                if (turn.question !== scenario.turns[i]) throw new Error(`Questions differ in ${id}`);
                return turn.error ? { unavailable: true } : { answer: turn.answer, products: turn.products, references: turn.references };
            });
            return { turns, ...(record.catalog && { catalog: record.catalog }) };
        });
        return { id, locale: scenario.locale, questions: scenario.turns, criteria: scenario.criteria, reference: scenario.reference, A, B,
            review: { A: null, B: null, winner: null, explanation: "" } };
    });
    if (inputs[0].revision === inputs[1].revision) throw new Error("Use distinct release or repeated-run labels.");
    await mkdir(directory); // Keep earlier reviews and keys intact.
    await writeFile(join(directory, "key.json"), stringify({ captures: inputs.map(({ revision, origin, capturedAt }) => ({ revision, origin, capturedAt })), key }), exclusive);
    await writeFile(join(directory, "review.json"), stringify({
        instructions: "Score each conversation as pass, partial, fail, or unverified. Quote the turn that decided it. Mark unavailable replies and unverified prices explicitly. Record A, B, tie, or insufficient as the pairwise winner. A correct clarification can win. Review every case before opening the key.",
        pairs,
    }), exclusive);
}

const [mode, ...args] = process.argv.slice(2);
if (mode === "capture") await capture(args[0], args[1], args[2], args.slice(3));
else if (mode === "compare") await compare(...args);
else if (mode === "list") console.log(scenarios.map(({ id, locale, turns }) => `${id}  ${locale}  ${turns.length} turns`).join("\n"));
else throw new Error("Use list, capture <origin> <release-label> <new.json> [case IDs], or compare <baseline.json> <candidate.json> <new-directory>.");
