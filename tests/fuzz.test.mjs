// Operazioni CASUALI (con 2 finestre, errori di salvataggio, ripristini): i conti devono sempre tornare.
import test from "node:test";
import assert from "node:assert/strict";
import { Gestionale, AppError } from "../src/core.js";
import { MemDb } from "../src/db.js";
import { checkInvariants } from "../scripts/invariants.mjs";

const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
async function mondo(seed) {
  const db = new MemDb(); let clock = 1_700_000_000_000; const now = () => (clock += 1 + (seed % 7));
  const mk = async () => { const g = new Gestionale(db, now); await g.init(); return g; };
  const A = await mk(); await A.createFirstAdmin("Riki", "1234"); await A.login(A.data.users[0].id, "1234"); const op = await A.addUser({ nome: "Mamma", pin: "5678" });
  const B = await mk(); await B.login(op, "5678"); // B = operatore (meno permessi)
  return { db, A, B, op };
}
async function giro(seed, passi) {
  const R = rng(seed), pick = (a) => a[Math.floor(R() * a.length)], int = (a, b) => a + Math.floor(R() * (b - a + 1));
  const { db, A, B } = await mondo(seed); let backup = null; const cronaca = [];
  for (let i = 0; i < passi; i++) {
    const g = R() < 0.6 ? A : B; const d = g.data;
    const riq = d.riquadri, aperti = riq.filter((r) => r.stato === "aperto"), buoni = d.vouchers, pr = d.prizes;
    const azioni = [
      () => g.addCustomer({ nome: "C" + int(1, 50) }),
      () => g.addRiquadro({ customerId: d.customers.length && R() < 0.6 ? pick(d.customers).id : null, punti: int(1, 20000), fish: int(0, 30) }),
      () => aperti.length && g.adjustRiquadro(pick(aperti).id, -int(1, 8000), "prova"),
      () => riq.length && g.adjustRiquadro(pick(riq).id, int(-3000, 3000) || 1, "correzione", "correzione"),
      () => aperti.length && g.issueVoucher(pick(aperti).id),
      () => g.redeemVoucher(buoni.length && R() < 0.85 ? pick(buoni).codice : "ND-ZZZZ-ZZZZ"),
      () => buoni.length && g.cancelVoucher(pick(buoni).id, "errore"),
      () => g.addPrize({ nome: "P" + int(1, 25), punti: int(1, 90000), qta: int(0, 6) }),
      () => g.importPrizes([{ nome: "B" + int(1, 25) }, { nome: "P" + int(1, 25), punti: int(1, 500), qta: int(0, 3) }]),
      () => pr.length && g.stockIn(pick(pr).id, int(1, 5)),
      () => pr.length && g.stockOut(pick(pr).id, int(1, 5), "rotto"),
      () => pr.length && g.stockReturn(pick(pr).id, int(1, 3)),
      () => pr.length && g.stockCorrect(pick(pr).id, int(0, 8), "conta"),
      () => pr.length && g.deliverPrize(pick(pr).id, { voucherId: buoni.length && R() < 0.5 ? pick(buoni).id : null }),
      () => pr.length && g.editPrize(pick(pr).id, { punti: int(1, 90000) }),
      () => pr.length && g.setPrizeArchived(pick(pr).id, R() < 0.5),
      () => riq.length && g.setFish(pick(riq).id, int(0, 40), "conteggio"),
      () => { db.failNext = true; return g.addRiquadro({ punti: 5 }); }, // salvataggio che fallisce: nessuna traccia
      () => { backup = A.exportBackup(); },
      () => backup && A.importBackup(backup).then(async () => { await A.login(A.data.users[0].id, "1234"); }), // ripristino: torna a uno stato precedente valido
      () => d.customers.length && g.editCustomer(pick(d.customers).id, { nome: "Rinominato" + int(1, 9) }),
    ];
    const idx = Math.floor(R() * azioni.length); cronaca.push(idx);
    try { await azioni[idx](); } catch (e) { if (!(e instanceof AppError) && !/simulato/.test(e.message)) throw new Error(`seed ${seed} passo ${i} azione ${idx}: ${e.message}`, { cause: e }); }
    db.failNext = false;
    if (i % 12 === 11 || i === passi - 1) { await A.refresh(); await B.refresh(); const bad = checkInvariants(structuredClone(A.data)); if (bad.length) throw new Error(`seed ${seed} passo ${i} (azioni ${cronaca.join(",")}): ${bad.slice(0, 4).map((x) => `[${x.id}] ${x.msg}`).join(" | ")}`); assert.deepEqual(A.data.riquadri, B.data.riquadri); assert.deepEqual(A.data.prizes.map((p) => p.qta), B.data.prizes.map((p) => p.qta)); }
  }
  return A.data;
}
test("fuzz: 60 partite casuali da 150 operazioni (2 finestre, errori di salvataggio, ripristini): i conti tornano sempre", { timeout: 280000 }, async () => {
  let ops = 0; for (let seed = 1; seed <= 60; seed++) { await giro(seed, 150); ops += 150; } assert.equal(ops, 9000);
});

// --- il verificatore non deve essere "cieco": dati manomessi → deve segnalarli ---
async function datiBuoni() {
  const { A } = await mondo(999); const r = await A.addRiquadro({ punti: 1000, fish: 3 }), r2 = await A.addRiquadro({ punti: 50 }); await A.issueVoucher(r); const code = A.data.vouchers[0].codice; await A.redeemVoucher(code);
  const p = await A.addPrize({ nome: "P", punti: 10, qta: 5 }); await A.deliverPrize(p); void r2; return structuredClone(A.data);
}
test("verificatore: dati integri → nessuna incoerenza", async () => { assert.deepEqual(checkInvariants(await datiBuoni()), []); });
const guasti = [
  ["punti-storico", (d) => { d.riquadri[1].residuo += 10; }], ["punti-negativi", (d) => { d.riquadri[1].residuo = -5; }],
  ["DOPPIO-INCASSO", (d) => { d.ledger.push({ ...d.ledger.find((e) => e.type === "buono_utilizzato"), id: "x", seq: 9999 }); }],
  ["DOPPIO-INCASSO", (d) => { d.vouchers[0].stato = "disponibile"; d.riquadri[0].voucherId = d.vouchers[0].id; }],
  ["codice-doppio", (d) => { d.vouchers.push({ ...d.vouchers[0], id: "v2" }); }], ["magazzino-somma", (d) => { d.prizes[0].qta += 1; }],
  ["magazzino-catena", (d) => { d.movements[0].saldo += 1; }], ["pezzi-negativi", (d) => { d.prizes[0].qta = -1; d.movements.push({ id: "m", prizeId: d.prizes[0].id, tipo: "correzione", delta: -5, saldo: -1, ts: 1, seq: 99999 }); }],
  ["PRIVACY-BUONO", (d) => { d.vouchers[0].fish = 3; }], ["PRIVACY-PREMIO", (d) => { d.prizes[0].costo = 4; }], ["PIN-IN-CHIARO", (d) => { d.users[0].pin = "1234"; }],
  ["admin", (d) => { d.users.forEach((u) => (u.attivo = false)); }], ["buono-riquadro", (d) => { d.vouchers[0].riquadroId = "nope"; }],
  ["segreto-nel-backup", (d) => { d.settings[0].note = "ghp" + "_" + "abcdefghijklmnopqrstuvwxyz0123456789"; }], ["movimento-segno", (d) => { d.movements.find((m) => m.tipo === "consegna").delta = 2; }],
];
for (const [id, rompi] of guasti) test(`verificatore: segnala "${id}"`, async () => { const d = await datiBuoni(); rompi(d); const bad = checkInvariants(d); assert.ok(bad.some((b) => b.id === id), `non ha segnalato ${id}; ha dato: ${bad.map((b) => b.id).join(",")}`); });
