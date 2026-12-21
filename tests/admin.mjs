// Pagina di gestione coupon (c/admin.html) con un finto servizio online.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const req = createRequire(import.meta.url), _pw = req("playwright"), engine = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium;
const axePath = req.resolve("axe-core/axe.min.js"), BASE = "http://localhost:8765/", ok = (m) => console.log("✔", m);
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS" };
const b = await engine.launch(); const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: "block", bypassCSP: true }); await ctx.addInitScript(() => { window.__ND_CFG = { projectId: "p", apiKey: "K" }; });
const docs = new Map([["usi/cpA_u1", { fields: { uid: { stringValue: "u1" }, couponId: { stringValue: "cpA" } } }], ["usi/cpA_u2", { fields: { uid: { stringValue: "u2" }, couponId: { stringValue: "cpA" } } }],
  ["coupon/cpA", { fields: { titolo: { stringValue: "Gettone gratis" }, testo: { stringValue: "Un gettone" }, da: { integerValue: String(Date.now() - 86400000) }, a: { integerValue: String(Date.now() + 86400000) }, attivo: { booleanValue: true } } }]]);
let passwordOk = false;
await ctx.route(/googleapis\.com/, async (route) => {
  const u = new URL(route.request().url()), m = route.request().method(), body = route.request().postData() || "";
  const j = (o, s = 200) => route.fulfill({ status: s, contentType: "application/json", headers: CORS, body: JSON.stringify(o) });
  if (m === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
  if (u.host.startsWith("identitytoolkit")) return passwordOk ? j({ idToken: "T", expiresIn: "3600" }) : j({ error: { message: "INVALID_PASSWORD" } }, 400);
  const path = decodeURIComponent(u.pathname.split("/documents/")[1] || "");
  if (m === "GET") { const col = [...docs].filter(([k]) => k.startsWith(path + "/")); return j({ documents: col.map(([k, d]) => ({ name: "x/" + k, ...d })) }); }
  if (m === "PATCH") { docs.set(path, JSON.parse(body)); return j({}); }
  if (m === "DELETE") { docs.delete(path); return j({}); }
  return j({}, 400);
});
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const testo = () => p.locator("main").innerText();
await p.goto(`${BASE}c/admin.html`); await p.waitForSelector("text=Gestione coupon");
// accesso
await p.fill("#e", "op@example.it"); await p.fill("#p", "sbagliata"); await p.click("button[type=submit]"); await p.waitForSelector("text=non corrette"); ok("password sbagliata: messaggio chiaro");
passwordOk = true; await p.fill("#p", "giusta"); await p.click("button[type=submit]"); await p.waitForSelector("text=Coupon (1)"); ok("accesso e elenco dei coupon");
assert.match(await testo(), /usato da 2 clienti/); ok("conteggio degli usi: 2 clienti");
// nuovo coupon: euro rifiutato
await p.click("text=Nuovo coupon"); await p.fill("#t", "Giro alla ruota"); await p.fill("#x", "Sconto di 5 euro"); await p.fill("#a", "2027-01-31"); await p.click("button[type=submit]"); await p.waitForSelector("text=Niente prezzi o euro nei coupon: riscrivi"); ok("testo con euro rifiutato");
await p.fill("#x", "Un giro gratuito alla ruota"); await p.fill("#a", "2020-01-01"); await p.click("button[type=submit]"); await p.waitForSelector("text=data finale è prima"); ok("date incoerenti rifiutate");
await p.fill("#a", "2027-01-31"); await p.click("button[type=submit]"); await p.waitForSelector("text=Coupon (2)");
const nuovo = [...docs].find(([k, d]) => k.startsWith("coupon/c") && !k.endsWith("cpA") && d.fields.titolo.stringValue === "Giro alla ruota"); assert.ok(nuovo); assert.equal(nuovo[1].fields.attivo.booleanValue, true);
assert.ok(Number(nuovo[1].fields.a.integerValue) > Date.parse("2027-01-31T23:00:00")); ok("coupon creato, attivo, valido fino a fine giornata");
// disattiva, modifica, elimina
await p.locator("div.riga:has-text('Giro alla ruota') >> text=Disattiva").first().click(); await p.waitForSelector("text=Coupon disattivato"); assert.equal(docs.get(nuovo[0]).fields.attivo.booleanValue, false); ok("coupon disattivato");
await p.locator("div.riga:has-text('Giro alla ruota') >> text=Modifica").first().click(); await p.fill("#t", "Giro alla ruota gratis"); await p.click("button[type=submit]"); await p.waitForSelector("text=Coupon salvato");
assert.equal(docs.get(nuovo[0]).fields.titolo.stringValue, "Giro alla ruota gratis"); assert.equal(docs.get(nuovo[0]).fields.attivo.booleanValue, false); ok("modifica: il titolo cambia, lo stato resta");
assert.doesNotMatch(await testo(), /fish|omaggio/i);
// accessibilità e 360 px
assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)); await p.addScriptTag({ path: axePath });
const ax = await p.evaluate(() => window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] } })); assert.deepEqual(ax.violations.filter((v) => ["critical", "serious"].includes(v.impact)).map((v) => v.id), []); ok("360 px senza scorrimento orizzontale, accessibilità ok");
await p.locator("div.riga:has-text('Giro alla ruota gratis') >> text=Elimina").first().click(); await p.click("text=Sì, elimina"); await p.waitForSelector("text=Coupon eliminato"); assert.ok(!docs.has(nuovo[0])); assert.ok(docs.has("usi/cpA_u1")); ok("coupon eliminato; gli usi restano registrati");
assert.deepEqual(errs, []); await b.close(); console.log("\nGESTIONE COUPON OK");
