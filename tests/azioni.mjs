// Prova delle azioni "senza risultato" dall'interfaccia (prima non aggiornavano lo schermo).
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), devices = _pw.devices, chromium = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium; // BROWSER=webkit → motore di Safari
const URL = "http://localhost:8765/"; const ok = (m) => console.log("✔", m);
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices["iPad (gen 7)"] }); const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const modal = async (vals) => { for (const [k, v] of Object.entries(vals)) { const el = p.locator(`.modal [name=${k}]`); await el.fill(String(v)); } await p.click('.modal [data-x="1"]'); };
const home = async () => { while (await p.locator("text=‹ Indietro").count()) await p.click("text=‹ Indietro"); };
await p.goto(URL); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.click("[data-act=ackrec]"); await p.waitForSelector("text=Nuovo accumulo");

// riquadro + buoni omaggio corretti
await p.click("text=Punti e buoni"); await p.click("[data-go=cliente]"); await p.click("[data-act=addriq]"); await modal({ punti: 5000, fish: 10 }); await p.waitForSelector("text=10 buoni omaggio");
await p.click("[data-act=setfish]"); await modal({ fish: 12, motivo: "contati male" }); await p.waitForSelector("text=12 buoni omaggio"); await p.waitForSelector("#toast:has-text('corretti')"); ok("correggi buoni omaggio: schermo aggiornato (10 → 12)");

// buono + annullamento
await p.locator("[data-act=emetti]").click(); await p.click('.modal [data-x="1"]'); await p.waitForSelector(".qrbox");
await p.click("[data-act=cancelv]"); await modal({ motivo: "stampato male" }); await p.waitForSelector("text=Annullato"); await p.waitForSelector("#toast:has-text('annullato')"); assert.equal(await p.locator("[data-act=cancelv]").count(), 0); ok("annulla buono: stato aggiornato e pulsante sparito");
await p.click("text=‹ Indietro"); await p.click("[data-go=cliente]"); await p.waitForSelector("[data-act=emetti]"); await p.waitForSelector(".pts:has-text(\"5.000\")"); ok("i punti sono tornati nel riquadro (si può riemettere)");

// premio: modifica e archivia
await home(); await p.click("text=Catalogo premi"); await p.click("[data-act=newprize]"); await modal({ nome: "Premio X (PROVA)", punti: 4000, qta: 3 }); await p.waitForSelector('.pz:has-text("Premio X")');
await p.click('.pz:has-text("Premio X")'); await p.click("[data-act=editprize]"); await modal({ nome: "Premio Y (PROVA)", punti: 6000 }); await p.waitForSelector('.sheet h2:has-text("Premio Y")'); await p.waitForSelector('.sheet .pts:has-text("6.000")'); ok("modifica premio: scheda aggiornata subito");
await p.click("[data-act=archprize]"); await p.click('.modal:not(.sheetbg) [data-x="1"]'); await p.waitForSelector(".sheet", { state: "detached" }); assert.equal(await p.locator('.pz:has-text("Premio Y")').count(), 0); ok("archivia premio: scheda chiusa e premio sparito dal catalogo");
await p.click("[data-act=catarch]"); await p.click('.pz:has-text("Premio Y")'); await p.click("[data-act=archprize]"); await p.click('.modal:not(.sheetbg) [data-x="1"]'); await p.waitForSelector(".sheet", { state: "detached" }); await p.click("[data-act=catarch]"); assert.equal(await p.locator('.pz:has-text("Premio Y")').count(), 1); ok("ripristino dall'archivio: torna nel catalogo");

// impostazioni e PIN
await home(); await p.click("text=Impostazioni"); await p.fill("form[data-form=settings] [name=puntiPerEuro]", "500"); await p.click("form[data-form=settings] button"); await p.waitForSelector("#toast:has-text('Impostazioni salvate')"); ok("salva impostazioni: conferma mostrata");
await p.fill("form[data-form=settings] [name=puntiPerEuro]", "0"); await p.click("form[data-form=settings] button"); await p.waitForSelector("#toast.bad"); assert.equal(await p.locator("#toast:has-text('Impostazioni salvate')").count(), 0); ok("impostazioni non valide: errore (non dice 'salvate')");
await p.click("[data-act=pinuser]"); await modal({ pin: "9999" }); await p.waitForSelector("#toast:has-text('PIN cambiato')"); ok("cambia PIN: conferma mostrata");
await home(); await p.click("text=Guida"); await p.waitForSelector("text=1. Il cliente ha fatto dei punti"); const g = await p.innerText("#app"); assert.ok(g.includes("Scansiona QR") && g.includes("GIÀ UTILIZZATO") && g.includes("Consegna premi")); assert.ok(!g.includes("€") && !/fish|euro/i.test(g)); ok("guida per la famiglia: completa, senza euro né dati interni");
await p.click("text=‹ Indietro"); await p.waitForSelector("text=Nuovo accumulo");
assert.deepEqual(errs, []); ok("nessun errore nella console"); await b.close(); console.log("\nAZIONI OK");
