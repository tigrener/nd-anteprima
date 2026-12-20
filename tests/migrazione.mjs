// Aggiornamento senza perdere dati: crea dati con la versione IN PRODUZIONE (origin/main), poi apre la versione nuova
// sulla stessa memoria del browser e controlla che i dati ci siano ancora e che tutto funzioni.
// Uso: node tests/migrazione.mjs [riferimento-git]   (di default origin/main)
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), devices = _pw.devices, chromium = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium; // BROWSER=webkit → motore di Safari
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), ".."), REF = process.argv[2] || "origin/main", PORT = 8771;
const ok = (m) => console.log("✔", m);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ndmig-")), prod = path.join(tmp, "prod"), prof = path.join(tmp, "profilo");
execSync(`git worktree add --detach "${prod}" ${REF}`, { cwd: ROOT, stdio: "ignore" });
// piccolo server statico che si comporta come GitHub Pages: ETag e "controlla sempre" (così il browser non riusa file vecchi)
const serve = (dir) => new Promise((res) => {
  const mime = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg" };
  const s = http.createServer((q, r) => { let f = path.join(dir, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    const b = fs.readFileSync(f), et = '"' + crypto.createHash("sha1").update(b).digest("hex") + '"'; if (q.headers["if-none-match"] === et) { r.writeHead(304, { ETag: et, "Cache-Control": "no-cache" }); return r.end(); }
    r.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream", ETag: et, "Cache-Control": "no-cache" }); r.end(b); });
  s.listen(PORT, () => res({ kill: () => s.close(), on: (_, cb) => s.on("close", cb) }));
});const INDIRIZZO = `http://localhost:${PORT}/`; const pin = async (p, s) => { for (const d of s) await p.click(`[data-act=digit][data-d="${d}"]`); await p.click("[data-act=digit][data-d=OK]"); };
const ctxOpts = { ...devices["iPad (gen 7)"] };
let srv = await serve(prod);
try {
  // 1) versione in produzione: crea dati
  let c = await chromium.launchPersistentContext(prof, ctxOpts); let p = c.pages()[0] || await c.newPage();
  await p.goto(INDIRIZZO); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.waitForSelector("[data-act=ackrec]"); const rec = await p.$("[data-act=ackrec]"); if (rec) await rec.click(); await p.waitForSelector("text=Nuovo accumulo");
  const prima = await p.evaluate(async () => { const g = window.__g; await g.addCustomer({ nome: "Cliente di prova" }); const r = await g.addRiquadro({ punti: 4321, fish: 9 }); const v = await g.issueVoucher(r); const r2 = await g.addRiquadro({ punti: 777 }); await g.addPrize({ nome: "Premio di prova", punti: 50, qta: 4 }); await g.addUser({ nome: "Mamma", pin: "5678" });
    return { codice: g.data.vouchers.find((x) => x.id === v).codice, ledger: g.data.ledger.length, riq: g.data.riquadri.length, r2 }; });
  const dbv = await p.evaluate(() => new Promise((res) => { const r = indexedDB.open("nd-gestionale"); r.onsuccess = () => { const v = r.result.version; r.result.close(); res(v); }; }));
  ok(`versione in produzione (${REF}): archivio versione ${dbv}, ${prima.riq} riquadri, ${prima.ledger} operazioni nello storico`);
  await c.close(); await new Promise((r) => { srv.on("exit", r); srv.kill(); }); await new Promise((r) => setTimeout(r, 500));
  // 2) versione nuova sulla stessa memoria
  srv = await serve(ROOT); const swNuovo = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8"), swServito = await (await fetch(INDIRIZZO + "sw.js")).text(); assert.equal(swServito, swNuovo, "il server non serve la versione nuova"); // niente scorciatoie
  c = await chromium.launchPersistentContext(prof, ctxOpts); p = c.pages()[0] || await c.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(INDIRIZZO); await p.waitForSelector("text=Chi sei?", { timeout: 15000 });
  const dbv2 = await p.evaluate(() => new Promise((res) => { const r = indexedDB.open("nd-gestionale"); r.onsuccess = () => { const v = r.result.version, s = [...r.result.objectStoreNames]; r.result.close(); res({ v, s }); }; }));
  assert.ok(dbv2.v >= dbv && dbv2.v >= 3 && dbv2.s.includes("meta")); ok(`archivio: versione ${dbv} → ${dbv2.v}${dbv2.v > dbv ? " (aggiornato, nuova tabella \"meta\")" : " (già aggiornato)"}`);
  await p.click("[data-act=pickuser]:has-text('Riki')"); await pin(p, "1234"); await p.waitForSelector("text=Nuovo accumulo"); ok("PIN di prima funziona dopo l'aggiornamento");
  const dopo = await p.evaluate((codice) => { const g = window.__g; return { riq: g.data.riquadri.map((r) => [r.iniziale, r.fish ?? 0, r.stato]), cli: g.data.customers.map((x) => x.nome), premi: g.data.prizes.map((x) => [x.nome, x.qta]), utenti: g.data.users.map((u) => u.nome), ledger: g.data.ledger.length, stato: g.lookupVoucher(codice)?.stato, omaggio: g.lookupVoucher(codice)?.omaggio, punti: g.lookupVoucher(codice)?.punti }; }, prima.codice);
  assert.deepEqual(dopo.riq.map((r) => r[0]).sort((a, b) => a - b), [777, 4321]); assert.deepEqual(dopo.cli, ["Cliente di prova"]); assert.deepEqual(dopo.premi, [["Premio di prova", 4]]); assert.deepEqual(dopo.utenti.sort(), ["Mamma", "Riki"]);
  assert.equal(dopo.ledger, prima.ledger); assert.equal(dopo.stato, "disponibile"); assert.equal(dopo.punti, 4321); assert.equal(dopo.omaggio, 9); ok("TUTTI i dati ci sono: riquadri, cliente, premio, utenti, storico, buono ancora valido (4.321 punti, 9 omaggi)");
  const post = await p.evaluate(async (codice) => { const g = window.__g; await g.redeemVoucher(codice); let doppio = "no"; try { await g.redeemVoucher(codice); doppio = "SI"; } catch { /* atteso */ } await g.deliverPrize(g.data.prizes[0].id); return { doppio, qta: g.data.prizes[0].qta }; }, prima.codice);
  assert.equal(post.doppio, "no"); assert.equal(post.qta, 3); ok("dopo l'aggiornamento: incasso, doppio incasso rifiutato, consegna premio");
  const rev = await p.evaluate(() => window.__g.db.getRev()); assert.ok(rev >= 2); ok(`contatore di revisione attivo (${rev})`);
  assert.deepEqual(errs, []); ok("nessun errore nella console"); await c.close(); console.log("\nMIGRAZIONE OK");
} finally { srv.kill(); try { execSync(`git worktree remove --force "${prod}"`, { cwd: ROOT, stdio: "ignore" }); } catch { /* già rimosso */ } fs.rmSync(tmp, { recursive: true, force: true }); }
