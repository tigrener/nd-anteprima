// Assegnazione punti: pulsanti rapidi (si SOMMANO al totale), tastierino, correzione, azzeramento, buoni omaggio. Chrome e Safari, iPad e telefono.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const req = createRequire(import.meta.url), _pw = req("playwright"), engine = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium;
const BASE = "http://localhost:8765/", ok = (m) => console.log("✔", m);
const b = await engine.launch();
for (const [nome, vp] of [["iPad", { width: 1180, height: 820 }], ["iPhone", { width: 390, height: 844 }]]) {
  const ctx = await b.newContext({ viewport: vp, hasTouch: true, bypassCSP: true }); const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(BASE); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.click("[data-act=ackrec]"); await p.waitForSelector("text=Nuovo accumulo");
  await p.click(".big:has-text('Nuovo accumulo')"); await p.click("[data-act=addriq] >> nth=0"); await p.waitForSelector(".modal .kp");
  await p.addScriptTag({ path: req.resolve("axe-core/axe.min.js") }); await p.click('.modal [data-q="500"]'); const ax = await p.evaluate(() => window.axe.run(document.querySelector(".modal"), { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] } }));
  assert.deepEqual(ax.violations.map((v) => v.id + ":" + v.impact), [], "accessibilità/contrasto della schermata punti"); await p.click('.modal [data-k="C"]'); ok(`${nome}: schermata punti senza problemi di accessibilità e contrasto`);
  const tot = () => p.inputValue(".modal [name=punti]"), conferma = p.locator('.modal [data-x="1"]');
  assert.equal(await tot(), ""); assert.ok(await conferma.isDisabled()); ok(`${nome}: totale vuoto, Conferma spenta`);
  const q = (n) => p.click(`.modal [data-q="${n}"]`), k = (c) => p.click(`.modal [data-k="${c}"]`);
  await q(100); await q(200); await q(500); assert.equal(await tot(), "800"); ok(`${nome}: i pulsanti rapidi si sommano (100+200+500 = 800)`);
  await q(1000); await q(5000); await q(10000); assert.equal(await tot(), "16.800"); ok(`${nome}: 1.000 + 5.000 + 10.000 → 16.800`);
  await k("B"); assert.equal(await tot(), "1.680"); await k("B"); await k("B"); assert.equal(await tot(), "16"); ok(`${nome}: la cancella-cifra corregge l'ultimo numero`);
  await k("C"); assert.equal(await tot(), ""); assert.ok(await conferma.isDisabled()); ok(`${nome}: C azzera il totale`);
  for (const c of "350") await k(c); assert.equal(await tot(), "350"); await q(1000); assert.equal(await tot(), "1.350"); ok(`${nome}: tastierino a mano (350) + rapido 1.000 = 1.350 (non sostituisce)`);
  // tastierino anche per i buoni gialli: si sceglie dove scrive (Punti / Omaggi) e si digita il numero
  await p.click('.modal [data-t="fish"]'); for (const c of "12") await k(c); assert.equal(await p.inputValue(".modal [name=fish]"), "12"); assert.equal(await tot(), "1.350"); ok(`${nome}: tastierino sui buoni gialli (12), i punti restano 1.350`);
  await k("B"); assert.equal(await p.inputValue(".modal [name=fish]"), "1"); await k("C"); assert.equal(await p.inputValue(".modal [name=fish]"), "0"); ok(`${nome}: cancella-cifra e C funzionano anche sui buoni gialli`);
  await p.click(".modal [name=fish]"); await k("7"); assert.equal(await p.inputValue(".modal [name=fish]"), "7"); await p.click(".modal [name=punti]"); await k("5"); assert.equal(await tot(), "13.505"); ok(`${nome}: toccando il campo si sceglie dove scrive il tastierino`);
  await p.click('.modal [data-t="fish"]'); await k("C"); await p.click('.modal [data-t="punti"]'); await k("B"); assert.equal(await tot(), "1.350"); await k("C"); for (const c of "1350") await k(c); assert.equal(await tot(), "1.350");
  await p.click(".modal [data-st='1']"); await p.click(".modal [data-st='1']"); await p.click(".modal [data-st='-1']"); assert.equal(await p.inputValue(".modal [name=fish]"), "1"); ok(`${nome}: buoni omaggio con + e −`);
  await p.fill(".modal [name=nota]", "sabato sera"); assert.ok(await conferma.isEnabled());
  await conferma.click(); await p.waitForSelector("text=somma dei riquadri aperti");
  const r = await p.evaluate(() => window.__g.data.riquadri.at(-1)); assert.equal(r.iniziale, 1350); assert.equal(r.fish, 1); assert.equal(r.nota, "sabato sera"); ok(`${nome}: confermato: 1.350 punti, 1 buono omaggio, nota salvata (calcoli invariati)`);
  // i buoni gialli devono VEDERSI subito dopo la registrazione: etichetta gialla piena accanto ai punti e nell'intestazione del cliente
  const giallo = p.locator(".card.sub .tag.y.gr").first(); await giallo.waitFor(); assert.match(await giallo.innerText(), /1/); const bb = await giallo.boundingBox(); assert.ok(bb && bb.width > 40 && bb.height > 20, "etichetta gialla troppo piccola");
  const sfondo = await giallo.evaluate((e) => getComputedStyle(e).backgroundColor); assert.match(sfondo, /^rgb\(242, 169, 59\)$/, "l'etichetta gialla deve essere gialla piena: " + sfondo); ok(`${nome}: buoni gialli ben visibili dopo la registrazione (etichetta gialla piena sul riquadro)`);
  const testa = p.locator(".card:not(.sub) .tag.y.gr").first(); assert.match(await testa.innerText(), /1/); ok(`${nome}: buoni gialli totali anche nell'intestazione del cliente`);
  // inserimento da campo (come prima) e annullamento
  while (await p.locator("text=‹ Indietro").count()) await p.click("text=‹ Indietro"); await p.click(".big:has-text('Nuovo accumulo')"); await p.click("[data-act=addriq] >> nth=0"); await p.waitForSelector(".modal .kp"); await p.fill(".modal [name=punti]", "24000"); assert.equal(await tot(), "24.000"); await q(500); assert.equal(await tot(), "24.500");
  await p.click('.modal [data-x="0"]'); await p.waitForSelector(".modal", { state: "detached" }); assert.equal(await p.evaluate(() => window.__g.data.riquadri.length), 1); ok(`${nome}: Annulla non registra nulla`);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true); assert.deepEqual(errs, []); await ctx.close();
}
await b.close(); console.log("\nPUNTI OK");
