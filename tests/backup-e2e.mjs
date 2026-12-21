// Prova del backup automatico nel browser con un FINTO Google Drive locale (come backend/backup.gs).
import http from "node:http";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), devices = _pw.devices, chromium = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium; // BROWSER=webkit → motore di Safari
const TOKEN = "CODICE-DI-PROVA-1234567", files = [];
const drive = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*"); res.setHeader("Access-Control-Allow-Headers", "*");
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  let body = ""; req.on("data", (c) => (body += c)); req.on("end", () => {
    res.setHeader("Content-Type", "application/json"); let b; try { b = JSON.parse(body); } catch { return res.end(JSON.stringify({ ok: false, error: "json" })); }
    if (b.token !== TOKEN) return res.end(JSON.stringify({ ok: false, error: "Codice non corretto." }));
    if (b.action === "ping") return res.end(JSON.stringify({ ok: true }));
    files.push({ nome: b.nome, data: b.data }); res.end(JSON.stringify({ ok: true, nome: b.nome }));
  });
}).listen(8766);
const ok = (m) => console.log("✔", m);
const URL = "http://localhost:8765/";
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices["iPad (gen 7)"], acceptDownloads: true, bypassCSP: true }); const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.addInitScript(() => { localStorage.setItem("nd_debounce_ms", "300"); localStorage.setItem("nd_mincloud_ms", "0"); localStorage.setItem("nd_minsnap_ms", "0"); });
const modal = async (vals) => { for (const [k, v] of Object.entries(vals)) await p.fill(`.modal [name=${k}]`, String(v)); await p.click('.modal [data-x="1"]'); };
const pin = async (s) => { for (const d of s) await p.click(`[data-act=digit][data-d="${d}"]`); await p.click("[data-act=digit][data-d=OK]"); };
const waitFiles = async (n, ms = 8000) => { const t = Date.now(); while (files.length < n && Date.now() - t < ms) await p.waitForTimeout(100); assert.ok(files.length >= n, `attesi ${n} file su Drive, ne ho ${files.length}`); };
const home = async () => { while (await p.locator("text=‹ Indietro").count()) await p.click("text=‹ Indietro"); };
const addAcc = async (punti) => { await home(); await p.click("text=Punti e buoni"); await p.click("[data-go=cliente]"); await p.click("[data-act=addriq]"); await modal({ punti }); };

await p.goto(URL); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.click("[data-act=ackrec]");
await p.waitForSelector("text=Nuovo accumulo"); assert.equal(await p.locator("text=Nessun backup al sicuro").count(), 0); ok("senza dati non c'è l'allarme rosso");
await addAcc(1000); await p.click("text=‹ Indietro"); await p.click("text=‹ Indietro");
await p.waitForSelector("text=Nessun backup al sicuro"); ok("con dati e nessun backup: avviso ROSSO in home"); await p.screenshot({ path: "/tmp/nd-avviso.png" });

// impostazioni: collegamento con codice sbagliato, poi giusto
await p.click("text=Impostazioni"); await p.waitForSelector("form[data-form=cloud]");
await p.fill("form[data-form=cloud] [name=url]", "http://localhost:8766/exec"); await p.fill("form[data-form=cloud] [name=token]", "SBAGLIATO-SBAGLIATO-12"); await p.click("form[data-form=cloud] button.pri");
await p.waitForSelector("#toast.bad:has-text('Codice non corretto')"); ok("codice sbagliato: messaggio chiaro, niente salvato"); assert.equal(files.length, 0);
await p.fill("form[data-form=cloud] [name=token]", TOKEN); await p.click("form[data-form=cloud] button.pri");
await p.waitForSelector("#toast:has-text('Collegamento riuscito')"); await waitFiles(1); ok("collegamento riuscito → primo backup su Drive subito");
const first = JSON.parse(files[0].data); assert.equal(first.app, "nd-gestionale"); assert.equal(first.dati.riquadri.length, 1); ok("il file su Drive è un backup valido (1 riquadro)");
assert.ok(!files[0].data.includes("1234") && !files[0].data.includes(TOKEN)); ok("nel backup né PIN né codice segreto");
await p.click("text=‹ Indietro"); await p.waitForSelector("text=Ultimo backup al sicuro su Drive"); ok("home: 'Ultimo backup al sicuro su Drive' (verde)");

// modifica → backup automatico senza premere niente
const n0 = files.length; await addAcc(2500); await waitFiles(n0 + 1); ok("nuova modifica → backup AUTOMATICO su Drive (senza premere nulla)");
assert.equal(JSON.parse(files.at(-1).data).dati.riquadri.length, 2);

// offline: non salva; online: salva da solo
const n1 = files.length; await ctx.setOffline(true); await addAcc(3000); await p.waitForTimeout(1500); assert.equal(files.length, n1); ok("senza internet: nessun tentativo, il lavoro continua");
await home(); await p.waitForSelector("text=modifiche in attesa di internet"); ok("home: 'modifiche in attesa di internet'");
await ctx.setOffline(false); await waitFiles(n1 + 1, 10000); assert.equal(JSON.parse(files.at(-1).data).dati.riquadri.length, 3); ok("torna internet → salva da solo tutti e 3 i riquadri");

// copie sull'iPad + ripristino
let nsnap = 0; for (let i = 0; i < 20 && nsnap < 2; i++) { await home(); await p.click("text=Impostazioni"); await p.waitForSelector("[data-act=restoresnap]"); nsnap = await p.locator("[data-act=restoresnap]").count(); if (nsnap < 2) await p.waitForTimeout(250); } /* la copia si salva un attimo dopo: si riprova per qualche secondo */ assert.ok(nsnap >= 2); ok(`copie automatiche sull'iPad: ${nsnap}`);
await p.waitForSelector("text=sì ✅", { timeout: 3000 }).catch(() => {}); await p.screenshot({ path: "/tmp/nd-backup-impostazioni.png", fullPage: true });
await p.locator("[data-act=restoresnap]").nth(1).click(); await p.click('.modal [data-x="1"]'); await p.waitForSelector("text=Chi sei?");
await p.click("[data-act=pickuser]"); await pin("1234"); const nr = await p.evaluate(() => window.__g.data.riquadri.length); assert.ok(nr >= 1 && nr < 3); ok(`ripristino da copia sull'iPad: tornato a ${nr} riquadro/i`);

// salva file manuale (download) aggiorna 'al sicuro'
await home(); await p.click("text=Impostazioni"); const [dl] = await Promise.all([p.waitForEvent("download"), p.click("[data-act=backup]")]); assert.match(dl.suggestedFilename(), /^backup-nd-.*\.json$/); ok("Salva file: scarica il backup");
assert.deepEqual(errs, []); ok("nessun errore nella console");
await b.close(); drive.close(); console.log("\nBACKUP OK");
