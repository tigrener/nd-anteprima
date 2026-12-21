// Prova: bozza del catalogo dai video + importazione di un elenco + completamento dei premi.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), devices = _pw.devices, chromium = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium; // BROWSER=webkit → motore di Safari
const URL = "http://localhost:8765/"; const ok = (m) => console.log("✔", m);
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices["iPad (gen 7)"] }); const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const modal = async (vals) => { for (const [k, v] of Object.entries(vals)) await p.locator(`.modal [name=${k}]`).fill(String(v)); await p.click('.modal [data-x="1"]'); };
await p.goto(URL); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.click("[data-act=ackrec]"); await p.waitForSelector("text=Nuovo accumulo");
await p.click("text=Catalogo premi"); await p.waitForSelector("text=Il catalogo è vuoto"); await p.waitForSelector("[data-act=importdraft]"); ok("catalogo vuoto + proposta della bozza dai video");
await p.click("[data-act=importdraft]"); await p.click('.modal [data-x="1"]');
await p.waitForSelector(".pz", { timeout: 20000 }); const n = await p.locator(".pz").count(); assert.ok(n >= 35); ok(`bozza caricata: ${n} premi`);
assert.equal(await p.locator("[data-act=importdraft]").count(), 0); ok("il pulsante della bozza sparisce dopo l'uso");
await p.waitForSelector(".pz img"); const conFoto = await p.locator(".pz img").count(); assert.ok(conFoto >= 30); ok(`${conFoto} premi con foto provvisoria`);
const tutti = await p.locator(".pz .ps").allTextContents(); assert.ok(tutti.every((t) => t.includes("Punti da inserire"))); assert.ok((await p.locator(".pz .pp").allTextContents()).every((t) => t.startsWith("—"))); ok("nessun punto e nessuna quantità inventata: tutti 'Punti da inserire'");
await p.waitForSelector("[data-v=completare].on"); await p.screenshot({ path: "/tmp/nd-bozza.png" });
// non si consegna una bozza
await p.click('.pz:has-text("Kimiso")'); assert.equal(await p.locator("[data-act=deliver]").count(), 0); ok("una bozza non si può consegnare");
// completo un premio: punti + pezzi
await p.click("[data-act=editprize]"); await modal({ punti: 15000, qta: 3 });
await p.waitForSelector('.sheet .pts:has-text("15.000")'); await p.waitForSelector('.sheet .tag:has-text("3 pezzi")'); ok("scheda completata: 15.000 punti, 3 pezzi");
await p.click('[data-act=deliver]'); await p.click('.modal:not(.sheetbg) [data-x="1"]'); await p.waitForSelector('.sheet .tag:has-text("2 pezzi")'); ok("ora si può consegnare (3 → 2 pezzi)");
await p.click("[data-act=closesheet]");
const comp = await p.locator("[data-v=completare]").textContent(); assert.match(comp, /Da completare \((\d+)\)/); ok("contatore 'Da completare' aggiornato: " + comp.trim());
// importazione di un elenco scritto
await p.click("[data-act=importtext]"); await p.locator(".modal [name=t]").fill("Peluche delfino; 10.000; 5; Peluche\nBorraccia fantasia;3000;8\nPoco; 10; -2\nCuffie wired");
await p.click('.modal [data-x="1"]'); await p.waitForSelector(".modal:has-text('Importazione fatta')"); const msg = await p.textContent(".modal"); assert.match(msg, /3 premi aggiunti/); assert.match(msg, /Righe da correggere: 3/); ok("elenco scritto: 3 aggiunti, riga 3 (pezzi -2) segnalata");
await p.click('.modal [data-x="1"]');
await p.click("[data-k=stato][data-v=tutti]"); await p.fill("#cq", "peluche"); assert.equal(await p.locator(".pz").count(), 1); assert.match(await p.textContent(".pz"), /10\.000/); assert.match(await p.textContent(".pz"), /5 disponibili/); ok("'Peluche delfino; 10.000; 5' → 10.000 punti, 5 disponibili");
await p.fill("#cq", "");
// inventario non sporcato dalle bozze
await p.click("text=‹ Indietro"); await p.click("text=Inventario"); await p.waitForSelector("text=Storico movimenti");
const low = await p.locator(".grid .card").nth(1).textContent(); assert.match(low, /^\s*1\D/); ok("da riordinare: solo 1 (il premio con 2 pezzi); le 36 bozze non fanno falso allarme");
const inv = await p.locator("#app").innerText(); assert.doesNotMatch(inv, /(^|\s)0 punti/); assert.match(inv, /punti da inserire/); ok("inventario: le bozze dicono 'punti da inserire', non '0 punti'");
// dopo ricarica restano
await p.reload(); await p.click("[data-act=pickuser]"); for (const d of "1234") await p.click(`[data-act=digit][data-d="${d}"]`); await p.click("[data-act=digit][data-d=OK]");
await p.click("text=Catalogo premi"); await p.waitForSelector(".pz img"); assert.ok((await p.locator(".pz").count()) >= 37); ok("dopo la ricarica il catalogo c'è ancora, con le foto");
assert.ok(!(await p.content()).includes("€")); ok("nessun euro in tutto il catalogo");
assert.deepEqual(errs, []); ok("nessun errore nella console"); await b.close(); console.log("\nBOZZA OK");
