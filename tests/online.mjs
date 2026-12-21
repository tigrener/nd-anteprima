// Schermata "Clienti online" sull'iPad con un finto servizio. Il lavoro (scansione, convalida) non deve dipendere da nulla di tutto questo.
import { createRequire } from "node:module";
import crypto from "node:crypto";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), engine = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium;
const BASE = "http://localhost:8765/", ok = (m) => console.log("✔", m);
const key = (c) => crypto.createHash("sha256").update(c.toUpperCase().replace(/[^A-Z0-9]/g, "")).digest("hex");
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS" };
const b = await engine.launch(); const ctx = await b.newContext({ viewport: { width: 820, height: 1180 }, serviceWorkers: "block" }); const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const modal = async (vals) => { for (const [k, v] of Object.entries(vals)) await p.fill(`.modal [name=${k}]`, v); await p.click('.modal [data-x="1"]'); };

// finto servizio
const docs = new Map(); let loginOk = false, offline = false;
await ctx.route(/googleapis\.com/, async (route) => {
  const u = new URL(route.request().url()), m = route.request().method(), body = route.request().postData() || "";
  const j = (o, s = 200) => route.fulfill({ status: s, contentType: "application/json", headers: CORS, body: JSON.stringify(o) });
  if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
  if (offline) return route.abort("internetdisconnected");
  if (u.host.startsWith("identitytoolkit")) return loginOk ? j({ idToken: "T", expiresIn: "3600" }) : j({ error: { message: "INVALID_PASSWORD" } }, 400);
  const path = decodeURIComponent(u.pathname.split("/documents/")[1] || "");
  if (m === "GET") { const col = [...docs].filter(([k]) => k.startsWith(path + "/") && !k.slice(path.length + 1).includes("/")); return j({ documents: col.map(([k, d]) => ({ name: "x/" + k, ...d })) }); }
  if (m === "PATCH") { docs.set(path, JSON.parse(body)); return j({}); }
  if (m === "DELETE") { docs.delete(path); return j({}); }
  return j({}, 400);
});

await p.goto(BASE); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.click("[data-act=ackrec]");
// (a) senza configurazione
let t = await p.locator("#app").innerText(); assert.match(t, /Conto sul telefono dei clienti/); assert.doesNotMatch(t, /errore|non riesco/i); ok("senza configurazione: nessun errore in home");
await p.click("text=Punti e buoni"); await p.click("[data-act=newcust]"); await modal({ nome: "Marco" });
await p.click("[data-act=addriq]"); await modal({ punti: "24000", fish: "18" }); await p.locator("[data-act=emetti]").click(); await p.click('.modal [data-x="1"]'); await p.waitForSelector(".qrbox");
const cod = (await p.textContent(".code")).trim();
await p.evaluate(() => window.__g.addPrize({ nome: "Peluche", descrizione: "", categoria: "", punti: 5000, qta: 10, minimo: 2 }));
await p.goto(BASE); await p.click("[data-act=pickuser]"); for (const d of "1234") await p.click(`[data-act=digit][data-d="${d}"]`); await p.click("[data-act=digit][data-d=OK]");
await p.click("[data-go=online]"); await p.waitForSelector("form[data-form=online]");
assert.equal(await p.inputValue("[name=projectId]"), "nd-fidelizzazione"); assert.match(await p.inputValue("[name=apiKey]"), /^AIza/); assert.equal(await p.inputValue("[name=email]"), ""); ok("nome progetto e chiave già precompilati; email e password vuote");
// (b) dati sbagliati
await p.fill("[name=projectId]", "p1"); await p.fill("[name=apiKey]", "K"); await p.fill("[name=email]", "op@example.it"); await p.fill("[name=password]", "sbagliata");
await p.click("form[data-form=online] .pri"); await p.waitForSelector("text=controlla email e password"); ok("dati sbagliati: messaggio semplice, nessun blocco");
// (c) dati giusti + richiesta in attesa
loginOk = true; const K = key(cod); docs.set(`richieste/${K}`, { fields: { uid: { stringValue: "u1" }, nome: { stringValue: "Marco R." }, email: { stringValue: "m@example.it" }, consensoOfferte: { booleanValue: true }, ts: { integerValue: "1" } } });
await p.fill("[name=password]", "giusta"); await p.click("form[data-form=online] .pri"); await p.waitForSelector("text=Aggiornato alle", { timeout: 10000 }); ok("collegamento riuscito e sincronizzazione: 'Aggiornato alle'");
assert.ok(docs.has("membri/u1") && docs.get("membri/u1").fields.punti.integerValue === "0" || docs.has("membri/u1")); assert.ok(!docs.has(`richieste/${K}`)); assert.ok([...docs.keys()].some((k) => k.startsWith("catalogo/"))); ok("iscritto agganciato, richiesta consumata, catalogo online");
const dump = JSON.stringify([...docs]); assert.doesNotMatch(dump, /fish|omaggio|euro|€|"spesa|telefono|email/i); ok("nulla di interno (fish/omaggi/euro) è stato inviato online");
// (d) la password non è nei backup
const bk = await p.evaluate(() => window.__g.exportBackup()); assert.doesNotMatch(bk, /giusta|sbagliata|nd_fid/); ok("la password del servizio NON è nel backup");
// iscritto visibile e rimovibile
await p.reload(); await p.click("[data-act=pickuser]"); for (const d of "1234") await p.click(`[data-act=digit][data-d="${d}"]`); await p.click("[data-act=digit][data-d=OK]"); await p.click("[data-go=online]"); await p.waitForSelector("text=Clienti iscritti (1)");
await p.click("[data-act=onforget]"); await p.click('.modal [data-x="1"]'); await p.waitForSelector("text=Clienti iscritti (0)"); ok("iscritto rimosso dalla schermata");
await p.waitForTimeout(800);
// il lavoro continua con il servizio giù
offline = true; await p.click("[data-act=onsync]"); await p.waitForSelector("text=funziona normalmente", { timeout: 6000 }).catch(async () => { console.log((await p.locator("#app").innerText()).slice(0, 700)); throw new Error("manca avviso"); }); ok("servizio giù: avviso gentile, gestionale integro");
const r = await p.evaluate(async (c) => { const t0 = performance.now(); const v = await window.__g.redeemVoucher(c); return { ms: performance.now() - t0, stato: v.stato }; }, cod);
assert.equal(r.stato, "utilizzato"); assert.ok(r.ms < 500, "redeem lento: " + r.ms); ok(`convalida del buono con il servizio giù: ${Math.round(r.ms)} ms`);
assert.deepEqual(errs, []); await b.close(); console.log("\nCLIENTI ONLINE OK");
