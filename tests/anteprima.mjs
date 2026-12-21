// L'anteprima (/anteprima/) e la produzione (/) condividono lo stesso "dominio": devono restare SEPARATE in tutto
// (archivio dati, copie sull'iPad, memoria del browser, copie offline, messaggi tra finestre). Se no, provare la nuova grafica metterebbe a rischio i dati veri.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), engine = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium;
const BASE = "http://localhost:8765", ok = (m) => console.log("✔", m);
const b = await engine.launch(); const ctx = await b.newContext({ viewport: { width: 1180, height: 820 } });
const crea = async (p, pin, nome) => { await p.fill("[name=nome]", nome); await p.fill("[name=pin]", pin); await p.fill("[name=pin2]", pin); await p.click("form button"); await p.click("[data-act=ackrec]"); await p.waitForSelector("text=Nuovo accumulo"); };
// 1) produzione: dati e impostazioni "vere"
const prod = await ctx.newPage(); await prod.goto(`${BASE}/`); await crea(prod, "1111", "Produzione");
await prod.evaluate(async () => { const g = window.__g; const c = await g.addCustomer({ nome: "Cliente VERO" }); await g.addRiquadro({ customerId: c, punti: 5000 }); localStorage.setItem("nd_cloud_url", "https://script.google.com/macros/s/VERO/exec"); localStorage.setItem("nd_fid_password", "PASSWORD-VERA"); });
await prod.waitForTimeout(500); await prod.evaluate(() => navigator.serviceWorker.ready); await prod.reload(); await prod.waitForTimeout(800);
const cachesProd = await prod.evaluate(() => caches.keys()); assert.ok(cachesProd.some((k) => /^nd-gest-v\d+$/.test(k))); ok("produzione: ha la sua copia offline " + cachesProd.join(", "));
// 2) anteprima: parte vuota, non vede niente di vero
const ant = await ctx.newPage(); await ant.goto(`${BASE}/anteprima/`); await ant.waitForSelector("form[data-form=setup]"); ok("anteprima: parte VUOTA (non vede i dati veri)");
await crea(ant, "2222", "Anteprima"); assert.equal(await ant.evaluate(() => window.__g.data.customers.length), 0); assert.match(await ant.locator("#app").innerText(), /ANTEPRIMA/); ok("anteprima: fascia 'ANTEPRIMA' ben visibile e nessun cliente vero");
assert.equal(await ant.evaluate(() => localStorage.getItem("nd_cloud_url")), null); assert.equal(await ant.evaluate(() => localStorage.getItem("nd_fid_password")), null); ok("anteprima: NON vede indirizzo Drive né password della produzione");
assert.equal(await ant.evaluate(() => window.__online.configured), false); ok("anteprima: collegamento ai clienti online NON attivo (non può scrivere sui dati veri)");
await ant.evaluate(async () => { const g = window.__g; await g.addCustomer({ nome: "Cliente di PROVA" }); localStorage.setItem("nd_cloud_url", "https://esempio.invalid/anteprima"); });
await ant.evaluate(() => navigator.serviceWorker.ready); await ant.waitForTimeout(500);
// 3) la produzione è rimasta intatta
await prod.reload(); await prod.waitForSelector("text=Chi sei?", { timeout: 15000 }).catch(() => {});
const nomi = await prod.evaluate(async () => { await window.__g.refresh?.(); return window.__g.data.customers.map((c) => c.nome); }); assert.deepEqual(nomi, ["Cliente VERO"]); ok("produzione: dati intatti (solo il cliente vero)");
assert.equal(await prod.evaluate(() => localStorage.getItem("nd_cloud_url")), "https://script.google.com/macros/s/VERO/exec"); assert.equal(await prod.evaluate(() => localStorage.getItem("nd_fid_password")), "PASSWORD-VERA"); ok("produzione: indirizzo Drive e password intatti");
// 4) copie offline separate: l'anteprima non cancella quelle di produzione
const tutte = await prod.evaluate(() => caches.keys()); assert.ok(tutte.some((k) => /^nd-gest-v\d+$/.test(k))); assert.ok(tutte.some((k) => /^anteprima-nd-gest-v\d+$/.test(k))); ok("copie offline: produzione e anteprima hanno ciascuna la sua (" + tutte.join(", ") + ")");
const dbs = await prod.evaluate(async () => (await indexedDB.databases()).map((d) => d.name).sort()); assert.ok(dbs.includes("nd-gestionale") && dbs.includes("anteprima-nd-gestionale")); ok("archivi dati separati: " + dbs.join(", "));
await b.close(); console.log("\nANTEPRIMA OK");
