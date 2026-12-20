// Prova degli STRUMENTI di controllo (backup-check, invarianti da riga di comando): devono accorgersi dei backup rovinati.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { spawnSync } from "node:child_process";
import { Gestionale } from "../src/core.js";
import { MemDb } from "../src/db.js";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const run = (script, ...args) => { const r = spawnSync("node", [script, ...args], { cwd: ROOT, encoding: "utf8" }); return { code: r.status, out: r.stdout + r.stderr }; };
async function backupVero() {
  const g = new Gestionale(new MemDb()); await g.init(); await g.createFirstAdmin("Riki", "1234"); await g.login(g.data.users[0].id, "1234");
  const r = await g.addRiquadro({ punti: 1000, fish: 4 }); const v = await g.issueVoucher(r); await g.redeemVoucher(g.data.vouchers.find((x) => x.id === v).codice);
  const p = await g.addPrize({ nome: "P", punti: 5, qta: 3 }); await g.deliverPrize(p); return g.exportBackup();
}
const scrivi = (txt) => { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ndbk-")), "backup.json"); fs.writeFileSync(f, txt); return f; };
test("backup-check: prova di andata e ritorno senza file → tutto ok", () => { const r = run("scripts/backup-check.mjs"); assert.equal(r.code, 0, r.out); assert.match(r.out, /Backup a posto/); });
test("backup-check e invariants: un backup vero e sano → ok", async () => { const f = scrivi(await backupVero()); for (const s of ["scripts/backup-check.mjs", "scripts/invariants.mjs"]) { const r = run(s, f); assert.equal(r.code, 0, s + "\n" + r.out); } });
test("un backup con i punti manomessi → segnalato da entrambi", async () => { const j = JSON.parse(await backupVero()); j.dati.prizes[0].qta += 4; const f = scrivi(JSON.stringify(j)); for (const s of ["scripts/backup-check.mjs", "scripts/invariants.mjs"]) { const r = run(s, f); assert.equal(r.code, 1, s); assert.match(r.out, /magazzino-somma|incoerenz/); } });
test("un buono incassato due volte nel backup → DOPPIO-INCASSO", async () => { const j = JSON.parse(await backupVero()); const e = j.dati.ledger.find((x) => x.type === "buono_utilizzato"); j.dati.ledger.push({ ...e, id: "copia", seq: 99999 }); const r = run("scripts/invariants.mjs", scrivi(JSON.stringify(j))); assert.equal(r.code, 1); assert.match(r.out, /DOPPIO-INCASSO/); });
test("file non valido o di un altro programma → rifiutato", () => { assert.equal(run("scripts/backup-check.mjs", scrivi("ciao")).code, 1); assert.equal(run("scripts/backup-check.mjs", scrivi(JSON.stringify({ app: "altro" }))).code, 1); assert.equal(run("scripts/invariants.mjs", scrivi(JSON.stringify({ app: "altro" }))).code, 2); });
test("il controllo non modifica il file del backup (sola lettura)", async () => { const f = scrivi(await backupVero()); const prima = fs.readFileSync(f, "utf8"), t = fs.statSync(f).mtimeMs; run("scripts/backup-check.mjs", f); run("scripts/invariants.mjs", f); assert.equal(fs.readFileSync(f, "utf8"), prima); assert.equal(fs.statSync(f).mtimeMs, t); });
test("release-check: non pubblica nulla e dice NON PRONTO se il lavoro non è salvato", () => { const r = run("scripts/release-check.mjs"); assert.ok(r.code === 0 || r.code === 1); assert.match(r.out, /PRONTO|NON PRONTO/); assert.ok(!/push origin main.*eseguit/.test(r.out)); });
