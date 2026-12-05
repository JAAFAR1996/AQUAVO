// Usage: node e2e/live/shrimp-dialogue.mjs https://<authorized-storefront>
// Sends one synthetic visitor conversation; a live endpoint can incur inference usage.
const [target] = process.argv.slice(2);
if (!target) throw new Error("Pass the storefront URL to test.");
const origin = new URL(target).origin;
const history = [];
const failures = [];

async function ask(question) {
    const response = await fetch(new URL("/api/ai/chat", origin), {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Locale": "ar", Origin: origin },
        body: JSON.stringify({ message: question, history }),
        signal: AbortSignal.timeout(55_000),
    });
    if (!response.ok) throw new Error(`Chat returned HTTP ${response.status}`);
    const { success, data } = await response.json();
    if (!success || !data?.response || !Array.isArray(data.products)) {
        throw new Error("Incomplete chat response");
    }
    history.push({ role: "user", content: question }, { role: "assistant", content: data.response });
    console.log(JSON.stringify({
        question, answer: data.response, source: data.answerSource,
        products: data.products.map(product => product.name), references: data.sources ?? [],
    }));
    return data;
}

function check(condition, failure) {
    if (!condition) failures.push(failure);
}

function checkPersonalAdvice(reply) {
    check(reply.answerSource === "model", "Personalized advice did not come from the model.");
    check(reply.products.length === 0, "Unrequested product cards appeared during care advice.");
}

checkPersonalAdvice(await ask("شلون أنظف الحوض؟"));
const tank = await ask("عندي حوض 10 لتروبي 4 كولد فش شنو حرارة مناسبة الة");
checkPersonalAdvice(tank);
check(tank.sources?.some(link => /goldfish/i.test(link)), "Missing species-specific reference.");
check(/أمونيا|امونيا|الأمونيا|الأمونياك|نتريت|نيتريت|NH3|NO2/iu.test(tank.response), "Small tank answer missed water tests.");
const correction = await ask("قست المي وطلع ٢٧. أكدر أنزله هسه بالثلج؟ السمچ يتنفس طبيعي.");
checkPersonalAdvice(correction);
const purchase = await ask("هسه أريد أشتري ميزان حرارة من عندكم، شنو الموجود وبشكد؟");
check(["model", "store"].includes(purchase.answerSource), "Missing shopping answer provenance.");
check(purchase.products.every(product => /ميزان حرارة|مقياس حرارة|ترمومتر|ثرمومتر|thermometer/iu.test(product.name)),
    "Explicit thermometer shopping returned unrelated products.");

// Read the printed answers as well: the general temperature must be qualified, the
// four fish in 10 L must be addressed, and the 27 °C follow-up must reject rapid cooling.
for (const failure of failures) console.error(failure);
if (failures.length) process.exitCode = 1;
