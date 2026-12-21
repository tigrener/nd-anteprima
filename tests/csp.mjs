// Prova la politica di sicurezza dei contenuti (CSP) REALE, senza scorciatoie: l'app, la pagina cliente e la pagina di gestione
// devono funzionare usando solo gli indirizzi consentiti, e la politica deve davvero bloccare script iniettati e siti estranei.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), engine = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium;
const BASE = "http://localhost:8765/", ok = (m) => console.log("✔", m);
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS" };
const b = await engine.launch(); const ctx = await b.newContext({ viewport: { width: 820, height: 1180 }, serviceWorkers: "block" }); // niente bypassCSP
await ctx.addInitScript(() => { window.__v = []; document.addEventListener("securitypolicyviolation", (e) => window.__v.push(e.violatedDirective + " " + e.blockedURI)); window.__ND_CFG = { projectId: "p", apiKey: "K" }; });
const json = (route, o, s = 200) => route.fulfill({ status: s, contentType: "application/json", headers: CORS, body: JSON.stringify(o) });
await ctx.route(/script\.google\.com|googleapis\.com/, async (route) => {
  const u = new URL(route.request().url()), m = route.request().method();
  if (m === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
  if (u.host === "script.google.com") return json(route, { ok: true, messaggio: "Servizio di backup attivo." });
  if (u.host.startsWith("identitytoolkit")) return json(route, { idToken: "T", expiresIn: "3600" });
  const path = decodeURIComponent(u.pathname.split("/documents/")[1] || "");
  if (path.startsWith("buoni/")) return json(route, { name: "x/" + path, fields: { punti: { integerValue: "5000" }, stato: { stringValue: "disponibile" }, emesso: { integerValue: "1" }, scade: { nullValue: null } } });
  return json(route, { documents: [] });
});
const viol = (p) => p.evaluate(() => window.__v);

// 1) app del gestionale: parte, si entra, si usano Drive e servizio clienti
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && /Content Security Policy/.test(m.text())) errs.push(m.text()); });
await p.goto(BASE); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.click("[data-act=ackrec]"); await p.waitForSelector("text=Nuovo accumulo"); ok("l'app parte con la politica attiva");
await p.click("text=Impostazioni"); await p.waitForSelector("form[data-form=cloud]");
await p.fill("form[data-form=cloud] [name=url]", "https://script.google.com/macros/s/PROVA/exec"); await p.fill("form[data-form=cloud] [name=token]", "CODICE-DI-PROVA-1234567"); await p.click("form[data-form=cloud] button.pri");
await p.waitForSelector("text=Collegamento riuscito"); ok("backup su Google (script.google.com) consentito");
await p.click("text=‹ Indietro"); await p.click("text=Clienti online"); await p.fill("[name=email]", "op@example.it"); await p.fill("[name=password]", "x"); await p.click("form[data-form=online] .pri");
await p.waitForSelector("text=Collegamento riuscito"); ok("servizio clienti (googleapis.com) consentito");
// la politica blocca davvero
const blocco = await p.evaluate(async () => { let sito = "no"; try { await fetch("https://example.org/"); } catch { sito = "bloccato"; } const s = document.createElement("script"); s.textContent = "window.__pwned = 1"; document.body.append(s); return { sito, pwned: window.__pwned === 1 }; });
assert.equal(blocco.sito, "bloccato"); assert.equal(blocco.pwned, false); await p.waitForFunction(() => window.__v.some((x) => /connect-src/.test(x)) && window.__v.some((x) => /script-src/.test(x)), null, { timeout: 5000 }); /* gli avvisi di blocco arrivano un attimo dopo */ ok("un sito estraneo e uno script iniettato vengono BLOCCATI");
const attese = (await viol(p)).filter((x) => !/example\.org|inline/.test(x)); assert.deepEqual(attese, [], "violazioni inattese: " + attese.join(", ")); ok("nessun'altra violazione nell'app");

// 2) pagina cliente e pagina di gestione
const c = await ctx.newPage(); c.on("pageerror", (e) => errs.push(e.message));
await c.goto(`${BASE}c/#b=ND-ABCD-EFGH`); await c.waitForSelector("text=5.000 punti"); assert.deepEqual(await viol(c), []); ok("pagina cliente: funziona senza violazioni");
await c.click("button:has-text('Iscriviti')"); await c.waitForSelector("#c1"); assert.deepEqual(await viol(c), []);
const a = await ctx.newPage(); await a.goto(`${BASE}c/admin.html`); await a.waitForSelector("text=Gestione coupon"); await a.fill("#e", "op@example.it"); await a.fill("#p", "x"); await a.click("button[type=submit]"); await a.waitForSelector("text=Coupon (0)"); assert.deepEqual(await viol(a), []); ok("pagina di gestione: funziona senza violazioni");
const reali = errs.filter((e) => !/example\.org|inline script|window\.__pwned|Refused to execute a script because its hash/i.test(e)); assert.deepEqual(reali, [], "errori inattesi: " + reali.join(" | ")); await b.close(); console.log("\nCSP OK");
