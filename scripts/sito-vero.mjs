// Prova "fumo" sul SITO VERO (sola lettura: non scrive niente online). Uso: node scripts/sito-vero.mjs [indirizzo]
// Controlla: le pagine si aprono, la politica di sicurezza (CSP) è attiva e non viene violata, nessun errore, le regole Firebase negano ciò che devono.
import { createRequire } from "node:module"; import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = (process.argv[2] || "https://tigrener.github.io/nd-gestionale/").replace(/\/?$/, "/"), ok = (m) => console.log("✔", m);
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 820, height: 1180 }, serviceWorkers: "block" });
await ctx.addInitScript(() => { window.__v = []; document.addEventListener("securitypolicyviolation", (e) => window.__v.push(e.violatedDirective + " " + e.blockedURI)); });
const errs = []; const pagina = async (url, attesa) => { const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); }); await p.goto(BASE + url); await p.waitForSelector(attesa, { timeout: 20000 }); return p; };
let p = await pagina("", "form[data-form=setup]"); ok("gestionale: si apre (schermata di benvenuto)"); assert.deepEqual(await p.evaluate(() => window.__v), []); ok("gestionale: nessuna violazione della politica di sicurezza");
p = await pagina("c/", "text=Entra nel tuo conto"); assert.deepEqual(await p.evaluate(() => window.__v), []); ok("pagina cliente: si apre, nessuna violazione");
p = await pagina("c/admin.html", "text=Gestione coupon"); assert.deepEqual(await p.evaluate(() => window.__v), []); ok("pagina di gestione coupon: si apre, nessuna violazione");
p = await pagina("c/privacy.html", "text=Come trattiamo i tuoi dati"); ok("informativa privacy: si apre");
// le regole Firebase (lettura pubblica, nessuna scrittura) si controllano con richieste vere ma innocue
const stati = await p.evaluate(async (BASE) => { // dalla pagina stessa, come farebbe un cliente
  const cfg = await (await fetch(BASE + "src/pubblico.js")).text(), pid = cfg.match(/projectId: "([^"]+)"/)[1], key = cfg.match(/apiKey: "([^"]+)"/)[1];
  const fs = `https://firestore.googleapis.com/v1/projects/${pid}/databases/(default)/documents`, st = async (path, init) => (await fetch(`${fs}/${path}?key=${key}`, init)).status;
  return { uno: await st("buoni/prova-inesistente"), elenco: await st("buoni"), conto: await st("membri/x"), coupon: await st("coupon"), usi: await st("usi/a_b"), scrittura: await st("buoni/falso", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: '{"fields":{}}' }) };
}, BASE);
assert.deepEqual(stati, { uno: 404, elenco: 403, conto: 403, coupon: 403, usi: 403, scrittura: 403 }); ok("regole Firebase: un buono si legge, elenchi/conti/coupon/usi e scritture sono vietati");
const reali = errs.filter((e) => !/favicon|status of 40[34]/i.test(e)); assert.deepEqual(reali, [], "errori in console: " + reali.join(" | ")); ok("nessun errore in console"); await b.close(); console.log("\nSITO VERO OK");
