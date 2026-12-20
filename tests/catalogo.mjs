// Prova del catalogo e dell'inventario nel browser (iPad). Premi e foto QUI SOTTO sono solo di PROVA, non veri.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), devices = _pw.devices, chromium = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium; // BROWSER=webkit → motore di Safari
const URL = "http://localhost:8765/", dir = fs.mkdtempSync(path.join(os.tmpdir(), "ndcat-"));
const ok = (m) => console.log("✔", m);
const colors = { peluche: "0x2f80ed", cuffie: "0x222222", borraccia: "0xf2994a", orologio: "0x27ae60" };
for (const [n, c] of Object.entries(colors)) execSync(`ffmpeg -v error -y -f lavfi -i "color=c=${c}:s=1600x1200,drawbox=x=400:y=300:w=800:h=600:color=white@0.8:t=fill" -frames:v 1 ${dir}/${n}.jpg`);
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices["iPad (gen 7)"] }); const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
const modal = async (vals, photo) => { for (const [k, v] of Object.entries(vals)) { const el = p.locator(`.modal [name=${k}]`); await el.fill(String(v)); } if (photo) await p.setInputFiles(".modal [data-photo]", photo); if (photo) await p.waitForSelector(".modal .ph:not([hidden])"); await p.click('.modal [data-x="1"]'); };
const pin = async (s) => { for (const d of s) await p.click(`[data-act=digit][data-d="${d}"]`); await p.click("[data-act=digit][data-d=OK]"); };

await p.goto(URL); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.click("[data-act=ackrec]");
await p.click("text=Catalogo premi"); await p.waitForSelector("text=Il catalogo è vuoto"); ok("catalogo vuoto all'inizio: nessun premio inventato");

for (const [nome, punti, qta, f, extra] of [["Peluche delfino (PROVA)", 10000, 12, "peluche", { descrizione: "Blu e morbido" }], ["Cuffie (PROVA)", 20000, 2, "cuffie", {}], ["Borraccia (PROVA)", 3000, 5, "borraccia", {}], ["Orologio (PROVA)", 60000, 0, "orologio", {}]]) {
  await p.click("[data-act=newprize]"); await modal({ nome, punti, qta, ...extra }, `${dir}/${f}.jpg`); await p.waitForSelector(`.pz:has-text("${nome}")`);
}
assert.equal(await p.locator(".pz").count(), 4); ok("4 premi aggiunti con foto dall'iPad");
const nomi = await p.locator(".pz .pn").allTextContents(); assert.deepEqual(nomi.map((n) => n.split(" ")[0]), ["Borraccia", "Peluche", "Cuffie", "Orologio"]); ok("ordinati per punti");
assert.ok(await p.locator('.pz:has-text("Orologio") .sold').count()); ok("premio con 0 pezzi: ESAURITO");
assert.ok(await p.locator('.pz:has-text("Cuffie") .ps:has-text("Ultimi 2")').count()); ok("2 pezzi (scorta minima 2): 'Ultimi 2'");
await p.screenshot({ path: "/tmp/nd-catalogo.png" });
await p.fill("#cq", "delf"); assert.equal(await p.locator(".pz").count(), 1); ok("ricerca immediata: 'delf' → Peluche"); await p.fill("#cq", "");
await p.click('[data-k=band][data-v=b3]'); assert.equal(await p.locator(".pz").count(), 1); await p.click('[data-k=band][data-v=tutti]'); ok("fascia 10.000–25.000: 1 premio (Cuffie)... e Peluche 10.000 sta nella fascia 5.000–10.000");
await p.click('[data-k=stato][data-v=esauriti]'); assert.equal(await p.locator(".pz").count(), 1); await p.click('[data-k=stato][data-v=tutti]'); ok("filtro esauriti");

// scheda e consegna
await p.click('.pz:has-text("Cuffie")'); await p.waitForSelector(".sheet"); await p.screenshot({ path: "/tmp/nd-scheda.png" });
for (let i = 0; i < 2; i++) { await p.click('[data-act=deliver]'); await p.click('.modal:not(.sheetbg) [data-x="1"]'); await p.waitForTimeout(250); }
await p.waitForSelector('.sheet .tag:has-text("ESAURITO")'); assert.equal(await p.locator('.sheet [data-act=deliver]').count(), 0); ok("2 consegne: pezzi scalati da soli, poi ESAURITO e niente più consegna");
await p.click('[data-act=closesheet]');
// inventario
await p.click("text=‹ Indietro"); await p.click("text=Inventario"); await p.waitForSelector("text=Storico movimenti");
assert.ok(await p.locator('table tr:has-text("Cuffie"):has-text("Consegna")').count() >= 2); ok("inventario: consegne nello storico movimenti");
assert.ok(await p.locator('text=2 da riordinare').count() || await p.locator('.card:has-text("da riordinare")').count()); await p.screenshot({ path: "/tmp/nd-inventario.png" });
// correzione + carico
await p.click('.card:has-text("Cuffie") [data-act=openprize]'); await p.click("[data-act=stockin]"); await modal({ q: 6, m: "ordine" }); await p.waitForSelector('.sheet .tag:has-text("6 pezzi")'); ok("carico +6: 6 pezzi");
await p.click("[data-act=stockfix]"); await modal({ q: 5, m: "conta serale" }); await p.waitForSelector('.sheet .tag:has-text("5 pezzi")'); ok("correzione a 5 con motivo");
await p.click("[data-act=closesheet]");

// operatore: non crea premi ma consegna
await p.click("text=‹ Indietro"); await p.click("text=Impostazioni"); await p.click("[data-act=newuser]");
await p.fill(".modal [name=nome]", "Mamma"); await p.fill(".modal [name=pin]", "5678"); await p.click('.modal [data-x="1"]'); await p.waitForSelector("text=Mamma");
await p.click("text=‹ Indietro"); await p.click("[data-act=logout]"); await p.click("[data-act=pickuser]:has-text('Mamma')"); await pin("5678");
await p.click("text=Catalogo premi"); assert.equal(await p.locator("[data-act=newprize]").count(), 0);
await p.click('.pz:has-text("Peluche")'); assert.equal(await p.locator("[data-act=stockin]").count(), 0); assert.ok(await p.locator("[data-act=deliver]").count()); ok("operatore: può consegnare, non può creare/modificare/caricare");
await p.click('[data-act=closesheet]'); await p.click("text=‹ Indietro"); await p.click("[data-act=logout]"); await p.click("[data-act=pickuser]:has-text('Riki')"); await pin("1234");

// giro completo: buono → scansione codice → convalida → consegna premi
await p.click("text=Punti e buoni"); await p.click("[data-go=cliente]"); await p.click("[data-act=addriq]"); await modal({ punti: 15000, fish: 4 });
await p.locator("[data-act=emetti]").click(); await p.click('.modal [data-x="1"]'); await p.waitForSelector(".qrbox"); const code = (await p.textContent(".code")).trim();
await p.click("text=‹ Indietro"); await p.click("text=‹ Indietro");
await p.click("text=Scrivi il codice"); await p.fill("#code", code); await p.click("[data-act=redeem]"); await p.click('.modal [data-x="1"]'); await p.waitForSelector("text=CONVALIDATO");
await p.click("[data-act=startdeliver]"); await p.waitForSelector("text=Scegli i premi"); assert.match(await p.textContent(".card.sub"), /15\.000/);
await p.click('.pz:has-text("Borraccia")'); await p.click("[data-act=deliver]"); await p.click('.modal:not(.sheetbg) [data-x="1"]'); await p.waitForSelector('.card.sub:has-text("Consegnati: 3.000")'); await p.click("[data-act=closesheet]");
await p.click('.pz:has-text("Cuffie")'); await p.click("[data-act=deliver]"); await p.click('.modal:not(.sheetbg) [data-x="1"]'); await p.waitForSelector('.card.sub:has-text("oltre il valore del buono")');
ok("buono convalidato → consegna premi: totale 23.000 su 15.000 segnalato 'oltre il valore'"); await p.click("[data-act=closesheet]"); await p.screenshot({ path: "/tmp/nd-consegna.png" });
const mv = await p.evaluate(() => window.__g.movementsHistory({ tipo: "consegna" }).filter((m) => m.voucherId).length); assert.equal(mv, 2); ok("le 2 consegne sono legate al buono nello storico");

// velocità con 150 premi con foto
const perf = await p.evaluate(async () => {
  const c = document.createElement("canvas"); c.width = 900; c.height = 675; const x = c.getContext("2d");
  for (let i = 0; i < 40; i++) { x.fillStyle = `hsl(${i * 9},70%,50%)`; x.fillRect(Math.random() * 900, Math.random() * 675, 300, 300); }
  const foto = c.toDataURL("image/jpeg", 0.8); const g = window.__g;
  for (let i = 0; i < 150; i++) await g.addPrize({ nome: "Premio di prova " + i, punti: 1000 + i * 700, qta: 3 + (i % 7), foto });
  return { kb: Math.round(foto.length / 1024) };
});
await p.click("[data-act=logout]"); await p.click("[data-act=pickuser]:has-text('Riki')"); await pin("1234"); await p.click("text=Catalogo premi"); await p.waitForSelector(".pz");
const t = await p.evaluate(async () => { const t0 = performance.now(); const el = document.getElementById("cq"); el.value = "premio di prova 14"; el.dispatchEvent(new Event("input")); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return Math.round(performance.now() - t0); });
ok(`150 premi con foto (${perf.kb} KB ciascuna): la ricerca risponde in ${t} ms`); assert.ok(t < 600, "ricerca troppo lenta: " + t);
await p.reload(); await p.waitForSelector("text=Chi sei?"); await p.click("[data-act=pickuser]:has-text('Riki')"); await pin("1234");
const tl = Date.now(); await p.click("text=Catalogo premi"); await p.waitForSelector(".pz img"); ok(`apertura catalogo con 154 premi: ${Date.now() - tl} ms`);
await ctx.setOffline(true); if (process.env.BROWSER === "webkit") await p.click("[data-act=logout]"); else await p.reload(); /* su WebKit il ricaricamento offline simulato non è affidabile: lo copre tests/offline.mjs (server spento davvero) */ await p.waitForSelector("text=Chi sei?"); await p.click("[data-act=pickuser]:has-text('Riki')"); await pin("1234"); await p.click("text=Catalogo premi"); await p.waitForSelector(".pz img"); ok("catalogo con foto aperto SENZA internet"); await ctx.setOffline(false);
assert.deepEqual(errs.filter((e) => !/favicon/.test(e)), []); ok("nessun errore nella console");
await b.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log("\nCATALOGO OK");
