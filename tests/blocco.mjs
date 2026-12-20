// Aggiornamento dell'archivio BLOCCATO da una scheda vecchia ancora aperta (succede se sul telefono resta aperta la versione di prima).
// L'app non deve restare vuota: deve spiegare cosa fare e partire da sola appena la scheda vecchia si chiude.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), devices = _pw.devices, engine = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium;
const INDIRIZZO = "http://localhost:8765/"; const ok = (m) => console.log("✔", m);
const b = await engine.launch(); const ctx = await b.newContext({ ...devices["iPad (gen 7)"] });
const vecchia = await ctx.newPage(); await vecchia.goto(INDIRIZZO + "icon-180.png"); // stessa origine, senza l'app
// la "scheda vecchia": tiene aperta una connessione alla VERSIONE 2 dell'archivio e non sa chiuderla (come il codice di prima)
await vecchia.evaluate(() => new Promise((res, rej) => { const r = indexedDB.open("nd-gestionale", 2); r.onupgradeneeded = () => { for (const s of ["users", "customers", "riquadri", "vouchers", "ledger", "settings", "prizes", "movements"]) r.result.createObjectStore(s, { keyPath: "id" }); }; r.onsuccess = () => { window.__vecchia = r.result; res(); }; r.onerror = () => rej(r.error); }));
const nuova = await ctx.newPage(); const errs = []; nuova.on("pageerror", (e) => errs.push(e.message)); await nuova.goto(INDIRIZZO);
await nuova.waitForTimeout(3500);
const testo = (await nuova.innerText("body")).trim();
assert.ok(testo.length > 20, "PAGINA VUOTA: l'app non dice niente mentre l'aggiornamento è bloccato"); assert.match(testo, /chiud/i); ok("aggiornamento bloccato: l'app NON resta vuota, spiega di chiudere le altre schede");
await vecchia.evaluate(() => window.__vecchia.close()); // la scheda vecchia si chiude
await nuova.waitForSelector("form[data-form=setup]", { timeout: 15000 }); ok("appena la scheda vecchia si chiude l'app parte da sola");
assert.deepEqual(errs.filter((e) => !/Chiudi/.test(e)), []); ok("nessun errore imprevisto"); await b.close(); console.log("\nBLOCCO OK");
