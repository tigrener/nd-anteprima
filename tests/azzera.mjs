// Prova: azzeramento sicuro dei dati di prova e ripristino della copia dal primo avvio.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), devices = _pw.devices, chromium = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium; // BROWSER=webkit → motore di Safari
const URL = "http://localhost:8765/"; const ok = (m) => console.log("✔", m);
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices["iPad (gen 7)"], acceptDownloads: true }); const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const modal = async (vals) => { for (const [k, v] of Object.entries(vals)) await p.locator(`.modal [name=${k}]`).fill(String(v)); await p.click('.modal [data-x="1"]'); };
const pin = async (s) => { for (const d of s) await p.click(`[data-act=digit][data-d="${d}"]`); await p.click("[data-act=digit][data-d=OK]"); };
await p.goto(URL); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.click("[data-act=ackrec]");
await p.click("text=Punti e buoni"); await p.click("[data-go=cliente]"); await p.click("[data-act=addriq]"); await modal({ punti: 4321, fish: 7 }); await p.waitForSelector("text=4.321");
await p.click("text=‹ Indietro"); await p.click("text=‹ Indietro"); await p.click("text=Catalogo premi"); await p.click("[data-act=newprize]"); await modal({ nome: "Premio prova", punti: 500, qta: 2 }); await p.waitForSelector('.pz:has-text("Premio prova")');
await p.click("text=‹ Indietro"); await p.click("text=Impostazioni"); await p.waitForSelector("[data-act=resetall]");
await p.click("[data-act=resetall]"); await modal({ w: "ciao", pin: "1234" }); await p.waitForSelector("#toast.bad:has-text('AZZERA')"); ok("senza la parola AZZERA: rifiutato");
assert.equal(await p.evaluate(() => window.__g.data.riquadri.length), 1);
await p.click("[data-act=resetall]"); await modal({ w: "AZZERA", pin: "9999" }); await p.waitForSelector("#toast.bad:has-text('PIN non corretto')"); ok("PIN sbagliato: rifiutato, i dati ci sono ancora");
assert.equal(await p.evaluate(() => window.__g.data.riquadri.length), 1);
await p.click("[data-act=resetall]"); const [dl] = await Promise.all([p.waitForEvent("download"), modal({ w: "azzera", pin: "1234" })]);
assert.match(dl.suggestedFilename(), /copia-sicurezza/); const path = await dl.path(); ok("scarica la copia di sicurezza e azzera");
await p.waitForSelector("text=Benvenuto"); const vuoto = await p.evaluate(() => ["riquadri", "prizes", "users", "ledger"].every((k) => window.__g.data[k].length === 0)); assert.ok(vuoto);
assert.equal(await p.evaluate(() => localStorage.getItem("nd_last_backup")), null); ok("archivio vuoto: si riparte dalla schermata di benvenuto");
// ripristino dal primo avvio con la copia di sicurezza
await p.click("[data-act=restore]"); await p.setInputFiles("#rf", path); await p.click('.modal [data-x="1"]'); await p.waitForSelector("text=Chi sei?");
await p.click("[data-act=pickuser]"); await pin("1234"); await p.waitForSelector("text=Nuovo accumulo");
assert.equal(await p.evaluate(() => window.__g.data.riquadri[0].iniziale), 4321); assert.equal(await p.evaluate(() => window.__g.data.prizes[0].nome), "Premio prova"); ok("'Ho già un backup': tutto tornato (4.321 punti, premio) e il PIN di prima funziona");
assert.deepEqual(errs, []); ok("nessun errore nella console"); await b.close(); console.log("\nAZZERA OK");
