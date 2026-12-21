// La diagnostica locale raccoglie gli errori e li mostra in Impostazioni; non invia nulla all'esterno.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), engine = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium;
const BASE = "http://localhost:8765/", ok = (m) => console.log("✔", m);
const b = await engine.launch(); const ctx = await b.newContext({ viewport: { width: 820, height: 1180 } }); const p = await ctx.newPage();
const esterni = []; p.on("request", (r) => { if (!r.url().startsWith(BASE)) esterni.push(r.url()); });
await p.goto(BASE); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.click("[data-act=ackrec]"); await p.waitForSelector("text=Nuovo accumulo");
await p.click("text=Impostazioni"); await p.waitForSelector("text=Diagnostica"); assert.match(await p.locator("#app").innerText(), /nessuno ✅/); ok("diagnostica: all'inizio nessun errore");
await p.evaluate(() => { setTimeout(() => { throw new Error("errore di prova 123"); }, 0); Promise.reject(new Error("promessa di prova 456")); }); await p.waitForTimeout(300);
await p.click("text=‹ Indietro"); await p.click("text=Impostazioni"); await p.waitForSelector("text=Diagnostica"); const t = await p.locator("#app").innerText();
assert.match(t, /errore di prova 123/); assert.match(t, /promessa di prova 456/); ok("gli errori compaiono nella scheda Diagnostica");
await p.click("[data-act=svuotaerrori]"); await p.waitForSelector("text=nessuno ✅"); ok("l'elenco si svuota");
assert.deepEqual(esterni, [], "nessuna richiesta verso l'esterno: " + esterni.join(", ")); ok("nessun dato inviato all'esterno"); await b.close(); console.log("\nDIAGNOSTICA OK");
