// FUNZIONAMENTO SENZA INTERNET, in modo VERO: si spegne il server (nessuna simulazione) e si lavora per un'intera sessione.
// Uso: node tests/offline.mjs            (Chrome)      BROWSER=webkit node tests/offline.mjs   (motore di Safari)
import { createRequire } from "node:module";
import http from "node:http";
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import os from "node:os";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), devices = _pw.devices, engine = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium;
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), ".."), PORT = 8772, INDIRIZZO = `http://localhost:${PORT}/`;
const ok = (m) => console.log("✔", m);
const mime = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg" };
const avvia = () => new Promise((res) => { // server come GitHub Pages (ETag, controlla sempre)
  const s = http.createServer((q, r) => { let f = path.join(ROOT, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    const b = fs.readFileSync(f), et = '"' + crypto.createHash("sha1").update(b).digest("hex") + '"'; if (q.headers["if-none-match"] === et) { r.writeHead(304, { ETag: et, "Cache-Control": "no-cache" }); return r.end(); } r.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream", ETag: et, "Cache-Control": "no-cache" }); r.end(b); });
  s.listen(PORT, () => res(s)); });
const spegni = (s) => new Promise((r) => { s.closeAllConnections?.(); s.close(r); });
const modal = async (p, vals) => { for (const [k, v] of Object.entries(vals)) await p.locator(`.modal [name=${k}]`).fill(String(v)); await p.click('.modal [data-x="1"]'); };
const pin = async (p, s) => { for (const d of s) await p.click(`[data-act=digit][data-d="${d}"]`); await p.click("[data-act=digit][data-d=OK]"); };
const home = async (p) => { while (await p.locator("text=‹ Indietro").count()) await p.click("text=‹ Indietro"); };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ndoff-"));
let srv = await avvia();
const b = await engine.launch(); const ctx = await b.newContext({ ...devices["iPad (gen 7)"], acceptDownloads: true }); const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
try {
  // --- ONLINE: installazione ---
  await p.goto(INDIRIZZO); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.click("[data-act=ackrec]"); await p.waitForSelector("text=Nuovo accumulo");
  await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForSelector("text=Chi sei?");
  await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
  const cache = await p.evaluate(async () => { const k = await caches.keys(); const c = await caches.open(k[0]); return { nome: k[0], n: (await c.keys()).length }; });
  assert.ok(cache.n >= 12, "cache troppo piccola: " + cache.n); ok(`installato: ${cache.n} file salvati nella memoria dell'iPad (${cache.nome})`);
  await p.click("[data-act=pickuser]"); await pin(p, "1234"); await p.waitForSelector("text=Nuovo accumulo");
  await p.evaluate(async () => { const g = window.__g; await g.addPrize({ nome: "Premio offline", punti: 300, qta: 5 }); });

  // --- SI SPEGNE IL SERVER: offline vero ---
  await spegni(srv); srv = null;
  await assert.rejects(fetch(INDIRIZZO, { signal: AbortSignal.timeout(1500) })); ok("server spento: nessuna rete verso l'app");
  const t0 = Date.now(); await p.reload(); await p.waitForSelector("text=Chi sei?", { timeout: 20000 }); ok(`ricarico SENZA rete: l'app si apre da sola (${Date.now() - t0} ms)`);
  await p.click("[data-act=pickuser]"); await pin(p, "1234"); await p.waitForSelector("text=Nuovo accumulo"); ok("accesso con il PIN senza rete");

  // --- una sessione di lavoro intera, offline ---
  await p.click("text=Punti e buoni"); await p.click("[data-go=cliente]"); await p.click("[data-act=addriq]"); await modal(p, { punti: 2500, fish: 11, nota: "offline" }); await p.waitForSelector('.pts:has-text("2.500")'); ok("offline: nuovo accumulo (2.500 punti, 11 omaggi)");
  await p.locator("[data-act=emetti]").click(); await p.click('.modal [data-x="1"]'); await p.waitForSelector(".qrbox svg.qr"); const codice = (await p.textContent(".code")).trim();
  const tk = await p.evaluate(() => { const t = document.querySelector(".tk"), im = t.querySelector("img"); return { qr: !!t.querySelector("svg.qr"), logo: im.complete && im.naturalWidth > 0, txt: t.textContent }; });
  assert.ok(tk.qr && tk.logo, "tagliandino offline: QR o logo mancanti"); assert.ok(!/fish|omagg|€|euro/i.test(tk.txt)); ok(`offline: buono ${codice} con QR e logo sul tagliandino (nessun dato interno)`);
  await home(p); await p.click("text=Scrivi il codice"); await p.fill("#code", codice); await p.click("[data-act=redeem]"); await p.click('.modal [data-x="1"]'); await p.waitForSelector("text=CONVALIDATO"); ok("offline: buono convalidato");
  await p.click("[data-act=startdeliver]"); await p.click('.pz:has-text("Premio offline")'); await p.click("[data-act=deliver]"); await p.click('.modal:not(.sheetbg) [data-x="1"]'); await p.waitForSelector('.card.sub:has-text("Consegnati: 300")'); await p.click("[data-act=closesheet]"); ok("offline: consegna del premio dal buono (pezzi scalati)");
  await home(p); await p.click("text=Scrivi il codice"); await p.fill("#code", codice); await p.click("[data-act=redeem]"); await p.waitForSelector(".modal"); await p.click('.modal [data-x="1"]'); await p.waitForSelector("text=GIÀ UTILIZZATO"); ok("offline: il secondo incasso è rifiutato");
  for (const [voce, atteso] of [["Catalogo premi", "Catalogo premi"], ["Inventario", "Storico movimenti"], ["Storico operazioni", "Storico operazioni"], ["Guida", "1. Il cliente"], ["Impostazioni", "Backup"]]) { await home(p); await p.click(`.big:has-text("${voce}")`); await p.waitForSelector(`text=${atteso}`); }
  ok("offline: catalogo, inventario, storico, guida e impostazioni si aprono");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("[data-act=backup]")]); const bk = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
  assert.equal(bk.dati.riquadri.length, 1); assert.equal(bk.dati.prizes[0].qta, 4); ok("offline: backup su file scaricato (1 riquadro, premio a 4 pezzi)");
  const st = await p.evaluate(() => ({ off: !navigator.onLine, v: window.__g.data.vouchers[0].stato })); ok(`stato: ${st.off ? "il browser sa di essere offline" : "il browser crede di avere rete"}, buono ${st.v}`);

  // --- spegnere e riaccendere l'app senza rete: i dati restano ---
  await p.close(); const q = await ctx.newPage(); q.on("pageerror", (e) => errs.push(e.message)); await q.goto(INDIRIZZO); await q.waitForSelector("text=Chi sei?", { timeout: 20000 });
  await q.click("[data-act=pickuser]"); await pin(q, "1234"); await q.waitForSelector("text=Nuovo accumulo");
  const dopo = await q.evaluate(() => ({ r: window.__g.data.riquadri.length, p: window.__g.data.prizes[0].qta, l: window.__g.data.ledger.length })); assert.deepEqual([dopo.r, dopo.p], [1, 4]); ok(`riapro l'app offline in una scheda nuova: i dati ci sono (${dopo.l} operazioni nello storico)`);

  // --- torna la rete: tutto continua ---
  srv = await avvia(); await q.reload(); await q.waitForSelector("text=Chi sei?"); await q.click("[data-act=pickuser]"); await pin(q, "1234"); await q.waitForSelector("text=Nuovo accumulo");
  const fine = await q.evaluate(() => window.__g.data.ledger.length); assert.equal(fine, dopo.l); ok("torna la rete: l'app si aggiorna e i dati sono gli stessi");
  assert.deepEqual(errs.filter((e) => !/Load failed|Failed to fetch|NetworkError/.test(e)), []); ok("nessun errore nella console");
  console.log("\nOFFLINE OK (" + (process.env.BROWSER === "webkit" ? "WebKit/Safari" : "Chrome") + ")");
} finally { if (srv) await spegni(srv); await b.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
