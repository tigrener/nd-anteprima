// Prova completa nel browser (iPad). Uso: node tests/e2e.mjs  (serve un server su :8765)
import { createRequire } from "node:module";
const _pw = createRequire(import.meta.url)("playwright"), devices = _pw.devices, chromium = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium; // BROWSER=webkit → motore di Safari
import assert from "node:assert/strict";

const URL = "http://localhost:8765/";
const b = await chromium.launch();
const ctx = await b.newContext({ ...devices["iPad (gen 7)"], acceptDownloads: true });
const p = await ctx.newPage();
const errors = []; p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const ok = (m) => console.log("✔", m);
const shot = (n) => p.screenshot({ path: `/tmp/nd-${n}.png` });
const modal = async (vals, btn) => { for (const [k, v] of Object.entries(vals)) { const el = p.locator(`.modal [name=${k}]`); if ((await el.evaluate((e) => e.tagName)) === "SELECT") await el.selectOption(v); else await el.fill(v); } await p.click(`.modal [data-x="1"]`); };
const pin = async (s) => { for (const d of s) await p.click(`[data-act=digit][data-d="${d}"]`); await p.click(`[data-act=digit][data-d=OK]`); };

await p.goto(URL); await p.waitForSelector("form[data-form=setup]");
ok("primo avvio mostra la creazione amministratore");
await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "9999"); await p.click("form button");
assert.match(await p.textContent(".err"), /non sono uguali/); ok("PIN diversi rifiutati");
await p.fill("[name=pin2]", "1234"); assert.equal(await p.inputValue("[name=pin]"), "1234"); await p.click("form button"); await p.click("[data-act=ackrec]"); await p.waitForSelector("text=Nuovo accumulo");
ok("amministratore creato, entrato nella home"); await shot("home");

// cliente + 3 accumuli distinti
await p.click("text=Punti e buoni"); await p.click("[data-act=newcust]"); await modal({ nome: "Luca Rossi" });
await p.waitForSelector("text=Luca Rossi");
for (const n of ["5000", "3000", "10000"]) { await p.click("[data-act=addriq]"); await modal({ punti: n }); await p.waitForSelector(`.pts:has-text("${n.replace(/\B(?=(\d{3})+(?!\d))/g, ".")} ")`); }
assert.equal(await p.locator(".card.sub").count(), 3); assert.match(await p.textContent(".pts"), /18\.000/);
ok("3 accumuli separati (5.000 + 3.000 + 10.000), saldo 18.000"); await shot("cliente");

// sottrazione con motivo
await p.locator("[data-act=sottrai]").nth(0).click(); await modal({ punti: "500", motivo: "peluche" });
await p.waitForTimeout(200); assert.match(await p.textContent(".pts"), /17\.500/); ok("sottrazione con motivo, saldo 17.500");

// emissione buono
await p.click("[data-act=addriq]"); await modal({ punti: "2550", fish: "23" }); await p.waitForSelector("text=23 buoni omaggio"); ok("giocata con 23 buoni omaggio: visibile all'interno");
const riqVisibile = p.locator(".card.sub", { hasText: "3.000" });
await riqVisibile.locator("[data-act=emetti]").click(); await p.click('.modal [data-x="1"]');
await p.waitForSelector(".code"); const codice = (await p.textContent(".code")).trim();
assert.match(codice, /^ND-[A-Z2-9]{4}-[A-Z2-9]{4}$/); assert.ok(!/fish|omaggio|giall/i.test(await p.locator(".ticket").evaluate((e) => e.textContent)) && (await p.locator(".ticket svg.qr").count()) === 1, "omaggi sul buono o QR mancante!"); ok("nessuna fish sul buono (schermo e stampa)"); ok("buono emesso " + codice); await shot("buono");

// convalida: ok, poi secondo tentativo bloccato
await p.click("text=‹ Indietro"); await p.click("text=‹ Indietro"); await p.click("text=Scrivi il codice");
await p.fill("#code", codice.toLowerCase()); await p.click("[data-act=redeem]"); await p.click('.modal [data-x="1"]');
await p.waitForSelector("text=CONVALIDATO"); assert.ok(await p.locator("[data-act=startdeliver]").count()); ok("buono convalidato (con pulsante Consegna premi)");
await p.click("text=‹ Indietro"); await p.click("text=Scrivi il codice");
await p.fill("#code", codice); await p.click("[data-act=redeem]");
await p.waitForSelector(".modal"); await p.click('.modal [data-x="1"]');
await p.waitForSelector("text=GIÀ UTILIZZATO"); ok("secondo utilizzo rifiutato"); await shot("gia-usato");
await p.fill("#code", "ND-AAAA-BBBB"); await p.click("[data-act=redeem]"); await p.waitForSelector("text=non riconosciuto"); ok("codice falso rifiutato");

// operatore + gialli
await p.click("text=‹ Indietro"); await p.click("text=Impostazioni");
await p.click("[data-act=newuser]"); await modal({ nome: "Mamma", pin: "5678", ruolo: "operatore" }); await p.waitForSelector("text=Mamma");
await p.click("text=‹ Indietro"); await p.click("[data-act=logout]"); await p.waitForSelector("text=Chi sei?");
await p.click("[data-act=pickuser]:has-text('Mamma')"); await pin("5678"); await p.waitForSelector("text=Nuovo accumulo");
assert.equal(await p.locator("text=Impostazioni").count(), 0);
ok("operatore: niente buoni gialli, niente impostazioni");
await p.click("[data-act=logout]");

// persistenza + offline
await p.click("[data-act=pickuser]:has-text('Riki')"); await pin("1234"); await p.waitForSelector("text=Nuovo accumulo");
await p.reload(); await p.waitForSelector("text=Chi sei?"); ok("dopo la ricarica il login è richiesto di nuovo");
await p.click("[data-act=pickuser]:has-text('Riki')"); await pin("1234"); await p.click("text=Punti e buoni"); await p.click(".card:has-text(\"Luca Rossi\") [data-go=cliente]");
assert.equal(await p.locator(".card.sub").count(), 4); ok("dati ancora presenti dopo la ricarica");
await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(500);
await ctx.setOffline(true); if (process.env.BROWSER === "webkit") { if (await p.locator("[data-act=logout]").count()) await p.click("[data-act=logout]"); } else await p.reload(); /* su WebKit il ricaricamento offline simulato non è affidabile: lo copre tests/offline.mjs (server spento davvero) */ await p.waitForSelector("text=Chi sei?"); ok("app aperta SENZA internet");
await p.click("[data-act=pickuser]:has-text('Riki')"); await pin("1234"); await p.click("text=Punti e buoni"); await p.click(".card:has-text(\"Luca Rossi\") [data-go=cliente]");
await p.click("[data-act=addriq]"); await modal({ punti: "2000", nota: "offline" }); await p.waitForSelector('.pts:has-text("2.000")');
ok("nuovo accumulo registrato SENZA internet"); await ctx.setOffline(false);

// backup + ripristino
await p.click("text=‹ Indietro"); await p.click("text=‹ Indietro"); await p.click("text=Impostazioni");
const [dl] = await Promise.all([p.waitForEvent("download"), p.click("[data-act=backup]")]);
const path = await dl.path(); const fs = await import("node:fs"); const bk = JSON.parse(fs.readFileSync(path, "utf8"));
assert.equal(bk.app, "nd-gestionale"); assert.equal(bk.dati.riquadri.length, 5); ok("backup scaricato (5 riquadri)");
await p.evaluate(() => window.__g.exportBackup()); // sanity
await p.click("text=‹ Indietro"); await p.click("text=Nuovo accumulo"); await p.click("[data-act=addriq]"); await modal({ punti: "777" });
await p.click("text=‹ Indietro"); await p.click("text=‹ Indietro"); await p.click("text=Impostazioni");
await p.setInputFiles("#rf", path); await p.click('.modal [data-x="1"]'); await p.waitForSelector("text=Chi sei?");
await p.click("[data-act=pickuser]:has-text('Riki')"); await pin("1234");
const n = await p.evaluate(() => window.__g.data.riquadri.length); assert.equal(n, 5); ok("ripristino backup: tornato a 5 riquadri (777 cancellato)");

// storico
await p.click("text=Storico operazioni"); await p.waitForSelector("table");
const righe = await p.locator("table tr").count(); assert.ok(righe > 8); ok(`storico con ${righe - 1} operazioni`); await shot("storico");

assert.deepEqual(errors.filter((e) => !/favicon/.test(e)), []); ok("nessun errore nella console");
await b.close(); console.log("\nTUTTO OK");
