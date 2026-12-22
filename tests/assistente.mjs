// Assistente premi nel browser: bozze, approvazione, controllo catalogo, calcolo punti, e mai prezzi in euro per i clienti.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const req = createRequire(import.meta.url), pw = req("playwright");
const BASE = "http://localhost:8765/", ok = (m) => console.log("✔", m);
const b = await pw[process.env.BROWSER === "webkit" ? "webkit" : "chromium"].launch(); const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } }); const p = await ctx.newPage();
const errori = []; p.on("pageerror", (e) => errori.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errori.push(m.text()); });
await p.goto(BASE); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.click("[data-act=ackrec]"); await p.waitForSelector("text=Nuovo accumulo");

await p.click("[data-go=assistente]"); await p.waitForSelector("text=Assistente intelligente premi");
assert.ok(await p.locator("text=Ogni proposta è solo una BOZZA").count()); ok("la sezione Assistente premi si apre dalla Home (amministratore)");
await p.click("[data-act=assimport]"); await p.waitForSelector(".ap.bozza"); await p.click("text=Ho capito");
const n = await p.locator(".ap.bozza").count(); assert.ok(n >= 30, "bozze: " + n); ok(`caricate ${n} proposte, tutte in bozza`);
assert.equal(await p.evaluate(() => window.__g.data.prizes.length), 0, "il catalogo ufficiale resta vuoto"); assert.equal(await p.evaluate(() => window.__g.data.movements.length), 0); ok("catalogo e magazzino non toccati dal caricamento");
const t = await p.locator(".ap.bozza").first().innerText(); assert.ok(/Fonte:/.test(t) && /Valore interno:/.test(t) && /punti/.test(t) && /Foto:/.test(t)); ok("la scheda mostra punti, valore interno, fonte con data e stato della foto");
await p.click("[data-act=assfilter][data-k=cat][data-v='Macchine da caffè']"); assert.equal(await p.locator(".ap.bozza").count(), 4); ok("filtro per categoria: 4 macchine da caffè");
await p.click("[data-act=assfilter][data-k=cat][data-v=tutti]");

// approvazione di una proposta con punti calcolati
const card = p.locator(".ap.bozza", { hasText: "Ariete 159 Toastime" }); assert.ok(/24\.000 punti/.test(await card.innerText())); await card.locator("[data-act=assapprove]").click(); await p.click(".modal [data-x='1']"); await p.waitForTimeout(300);
const prz = await p.evaluate(() => window.__g.data.prizes); assert.equal(prz.length, 1); assert.equal(prz[0].punti, 24000); assert.equal(prz[0].qta, 0); assert.ok(!/valoreEuro|€/.test(JSON.stringify(prz[0]))); ok("approvata: nasce 1 premio da 24.000 punti, quantità 0, senza prezzo");
assert.equal(await p.locator(".ap.bozza", { hasText: "Ariete 159 Toastime" }).count(), 0); await p.click("[data-act=assfilter][data-k=stato][data-v=approvata]"); assert.equal(await p.locator(".ap.approvata").count(), 1); await p.click("[data-act=assfilter][data-k=stato][data-v=bozza]");
// scarta / ripristina
await p.locator(".ap.bozza").first().locator("[data-act=assdiscard]").click(); await p.click("[data-act=assfilter][data-k=stato][data-v=scartata]"); assert.equal(await p.locator(".ap.scartata").count(), 1); await p.locator(".ap.scartata [data-act=assrestore]").click(); await p.click("[data-act=assfilter][data-k=stato][data-v=bozza]"); ok("scarta e ripristina funzionano");
// modifica
await p.locator(".ap.bozza", { hasText: "Nintendo Switch OLED" }).locator("[data-act=assedit]").click(); await p.fill(".modal [name=punti]", "300000"); await p.click(".modal [data-x='1']"); await p.waitForTimeout(300);
assert.ok(/300\.000 punti/.test(await p.locator(".ap.bozza", { hasText: "Nintendo Switch OLED" }).innerText())); ok("modifica: i punti scritti a mano prevalgono sul calcolo");

// punti: la maggiorazione cambia il risultato
await p.click("[data-act=asstab][data-v=punti]"); assert.ok(await p.locator("text=1 € di valore = 1.000 punti").count()); const m = p.locator("[data-magg='iphone-ricondizionato']"); await m.fill("10"); await p.click("[data-act=asssaveparams]"); await p.waitForTimeout(300);
await p.click("[data-act=asstab][data-v=bozze]"); assert.ok(/289\.500 punti/.test(await p.locator(".ap.bozza", { hasText: "iPhone 13 128 GB ricondizionato (condizione Buono)" }).innerText())); ok("con +10% l'iPhone 13 passa da 263.000 a 289.500 punti");
// controllo catalogo
await p.click("[data-act=asstab][data-v=controllo]"); await p.click("[data-act=assanalizza]"); await p.waitForSelector("text=Controllo di 37 bozze"); assert.ok(/5 senza foto/.test(await p.locator(".tag.bad").first().innerText())); assert.ok(await p.locator("text=Premi simili").count()); ok("controllo delle 37 bozze: 5 senza foto, premi simili segnalati");
// cerca
await p.click("[data-act=asstab][data-v=cerca]"); await p.fill("#assrichieste", "Friggitrice ad aria Ninja AF100\nLucchetto Abus Bordo 6000"); await p.click("[data-act=assadd]"); await p.waitForSelector("text=Da cercare (2)"); assert.ok(await p.locator("a[href*='backmarket']").count() >= 2); ok("lista da cercare: 2 righe con i link per cercare");
await p.click("[data-act=assidea][data-v=\"Cuffie bluetooth\"]"); await p.waitForSelector("text=Da cercare (3)"); ok("le idee da sala giochi si aggiungono con un tocco");

// i clienti: nessun euro nel catalogo né nello specchio online
const specchio = await p.evaluate(async () => { const { buildMirror } = await import("/src/mirror.js"); return JSON.stringify(await buildMirror(window.__g.data, Date.now())); });
assert.ok(!/valoreEuro|fontePrezzo|"€"|assistente/i.test(specchio)); ok("lo specchio online dei clienti non contiene proposte né prezzi");
await p.click("text=‹ Indietro"); await p.click("[data-go=catalogo]"); assert.ok(!/€/.test(await p.locator("#app").innerText())); ok("il catalogo non mostra mai euro");
assert.deepEqual(errori, [], "errori in console: " + errori.join(" | ")); await b.close(); console.log("\nASSISTENTE PREMI OK");
