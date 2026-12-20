import test from "node:test";
import assert from "node:assert/strict";
import { Gestionale, AppError } from "../src/core.js";
import { MemDb } from "../src/db.js";

async function setup() {
  const db = new MemDb(); let t = 1_700_000_000_000;
  const g = new Gestionale(db, () => t); g.tick = (ms) => { t += ms; };
  await g.init(); await g.createFirstAdmin("Riki", "1234");
  const admin = g.data.users[0]; await g.login(admin.id, "1234");
  const opId = await g.addUser({ nome: "Mamma", pin: "5678" });
  return { g, db, admin, opId };
}
const rejects = (p, re) => assert.rejects(p, (e) => e instanceof AppError && (!re || re.test(e.message)));

test("primo avvio: serve creare un amministratore, PIN valido", async () => {
  const g = new Gestionale(new MemDb()); await g.init();
  assert.equal(g.needsSetup, true);
  await rejects(g.createFirstAdmin("A", "12"), /PIN/);
  await g.createFirstAdmin("A", "1234"); assert.equal(g.needsSetup, false);
  await rejects(g.createFirstAdmin("B", "1234"), /già/);
});

test("PIN sbagliato, blocco dopo 5 tentativi, PIN non salvato in chiaro", async () => {
  const { g, admin, db } = await setup(); g.logout();
  for (let i = 0; i < 5; i++) await rejects(g.login(admin.id, "0000"), /sbagliato/);
  await rejects(g.login(admin.id, "1234"), /Troppi tentativi/);
  g.tick(31000); await g.login(admin.id, "1234");
  assert.ok(!JSON.stringify(db.s.users).includes("1234"));
});

test("riquadri restano separati e il saldo è la somma", async () => {
  const { g } = await setup();
  const c = await g.addCustomer({ nome: "Luca" });
  const a = await g.addRiquadro({ customerId: c, punti: 5000 });
  const b = await g.addRiquadro({ customerId: c, punti: 3000 });
  const d = await g.addRiquadro({ customerId: c, punti: 10000 });
  assert.equal(g.data.riquadri.length, 3);
  assert.equal(g.balance(c), 18000);
  await g.adjustRiquadro(b, -1000, "premio piccolo");
  assert.equal(g.data.riquadri.find((r) => r.id === a).residuo, 5000);
  assert.equal(g.data.riquadri.find((r) => r.id === b).residuo, 2000);
  assert.equal(g.balance(c), 17000);
  assert.equal(g.euro(5000), 5);
});

test("sottrazione: motivo obbligatorio, mai sotto zero, operatore non può aggiungere/correggere", async () => {
  const { g, opId } = await setup();
  const r = await g.addRiquadro({ punti: 1000 });
  await rejects(g.adjustRiquadro(r, -10, ""), /motivo/);
  await rejects(g.adjustRiquadro(r, -1001, "x"), /insufficienti/);
  await rejects(g.adjustRiquadro(r, 1.5, "x"), /intero/);
  g.logout(); await g.login(opId, "5678");
  await rejects(g.adjustRiquadro(r, 500, "x"), /nuovo accumulo/);
  await rejects(g.adjustRiquadro(r, 500, "x", "correzione"), /permesso/);
});

test("correzione admin: registrata con motivo", async () => {
  const { g } = await setup();
  const r = await g.addRiquadro({ punti: 1000 });
  await g.adjustRiquadro(r, 250, "errore di conteggio", "correzione");
  assert.equal(g.data.riquadri[0].residuo, 1250);
  const e = g.history({ riquadroId: r })[0];
  assert.equal(e.type, "correzione"); assert.equal(e.note, "errore di conteggio"); assert.equal(e.userName, "Riki");
});

test("buono: codice unico, prende i punti del riquadro, no doppia emissione", async () => {
  const { g } = await setup();
  const r1 = await g.addRiquadro({ punti: 5000 }); const r2 = await g.addRiquadro({ punti: 3000 });
  const v1 = g.data.vouchers.find((v) => v.id === null) || null; assert.equal(v1, null);
  const id1 = await g.issueVoucher(r1); const id2 = await g.issueVoucher(r2);
  const [a, b] = [id1, id2].map((i) => g.data.vouchers.find((v) => v.id === i));
  assert.match(a.codice, /^ND-[A-Z2-9]{4}-[A-Z2-9]{4}$/); assert.notEqual(a.codice, b.codice);
  assert.equal(a.punti, 5000); assert.equal(b.punti, 3000);
  await rejects(g.issueVoucher(r1), /non si può/);
  assert.equal(g.balance(null), 0);
});

test("convalida: una sola volta, lettura del codice tollerante", async () => {
  const { g } = await setup();
  const r = await g.addRiquadro({ punti: 5000 }); const id = await g.issueVoucher(r);
  const cod = g.data.vouchers.find((v) => v.id === id).codice;
  await rejects(g.redeemVoucher("ND-ZZZZ-ZZZZ"), /non riconosciuto/);
  const v = await g.redeemVoucher(cod.toLowerCase().replace(/-/g, " "));
  assert.equal(v.stato, "utilizzato"); assert.equal(v.usatoDa, "Riki");
  await rejects(g.redeemVoucher(cod), /GIÀ UTILIZZATO/);
});

test("convalida ATOMICA: 20 tentativi simultanei, ne passa 1 solo", async () => {
  const { g } = await setup();
  const r = await g.addRiquadro({ punti: 5000 }); const id = await g.issueVoucher(r);
  const cod = g.data.vouchers.find((v) => v.id === id).codice;
  const res = await Promise.allSettled(Array.from({ length: 20 }, () => g.redeemVoucher(cod)));
  assert.equal(res.filter((x) => x.status === "fulfilled").length, 1);
  assert.equal(g.data.ledger.filter((e) => e.type === "buono_utilizzato").length, 1);
});

test("scadenza: se attiva, il buono scaduto non si convalida", async () => {
  const { g } = await setup();
  await g.saveSettings({ puntiPerEuro: 1000, scadenzaGiorni: 30 });
  const r = await g.addRiquadro({ punti: 1000 }); const id = await g.issueVoucher(r);
  const v = g.data.vouchers.find((x) => x.id === id);
  g.tick(31 * 86400000);
  assert.equal(g.voucherStatus(v), "scaduto"); await rejects(g.redeemVoucher(v.codice), /SCADUTO/);
});

test("annullamento (solo admin): i punti tornano nel riquadro, il buono non vale più", async () => {
  const { g, opId } = await setup();
  const r = await g.addRiquadro({ punti: 4000 }); const id = await g.issueVoucher(r);
  const cod = g.data.vouchers[0].codice;
  g.logout(); await g.login(opId, "5678"); await rejects(g.cancelVoucher(id, "x"), /permesso/);
  g.logout(); await g.login(g.data.users[0].id, "1234");
  await rejects(g.cancelVoucher(id, ""), /motivo/);
  await g.cancelVoucher(id, "stampato male");
  assert.equal(g.data.riquadri[0].residuo, 4000); assert.equal(g.data.riquadri[0].stato, "aperto");
  await rejects(g.redeemVoucher(cod), /ANNULLATO/);
  const id2 = await g.issueVoucher(r); await g.redeemVoucher(g.data.vouchers.find((v) => v.id === id2).codice);
  await rejects(g.cancelVoucher(id2, "tardi"), /ancora disponibile/);
});

test("ogni operazione è nello storico con data, utente e motivo", async () => {
  const { g } = await setup();
  const r = await g.addRiquadro({ punti: 1000, nota: "sera di sabato" });
  await g.adjustRiquadro(r, -100, "peluche"); await g.issueVoucher(r);
  const tipi = g.history({ riquadroId: r }).map((e) => e.type).reverse();
  assert.deepEqual(tipi, ["accumulo", "sottrazione", "buono_emesso"]);
  assert.ok(g.history({ riquadroId: r }).every((e) => e.ts && e.userName));
});

test("se il salvataggio su disco fallisce, in memoria non cambia nulla", async () => {
  const { g, db } = await setup();
  const r = await g.addRiquadro({ punti: 1000 });
  db.failNext = true; await assert.rejects(g.adjustRiquadro(r, -100, "x"));
  assert.equal(g.data.riquadri[0].residuo, 1000);
  await g.adjustRiquadro(r, -100, "x"); assert.equal(g.data.riquadri[0].residuo, 900);
});

test("backup: esporta, ripristina, rifiuta file sbagliati e passa la copia di sicurezza", async () => {
  const { g, db, admin } = await setup();
  const r = await g.addRiquadro({ punti: 7000 }); await g.issueVoucher(r);
  const b = g.exportBackup();
  const r2 = await g.addRiquadro({ punti: 1 });
  await rejects(g.importBackup("non json"), /non è valido/);
  await rejects(g.importBackup(JSON.stringify({ app: "altro" })), /non è un backup/);
  const sic = await g.importBackup(b);
  assert.equal(JSON.parse(sic).dati.riquadri.length, 2);
  assert.equal(g.data.riquadri.length, 1); assert.equal(db.s.riquadri.length, 1);
  await g.login(admin.id, "1234"); assert.equal(g.data.vouchers.length, 1);
  void r2;
});

test("serve il login; l'ultimo amministratore non si può disattivare", async () => {
  const { g, admin } = await setup();
  g.logout(); await rejects(g.addRiquadro({ punti: 10 }), /PIN/);
  await g.login(admin.id, "1234"); await rejects(g.setUserActive(admin.id, false), /almeno un amministratore/);
});

test("impostazioni: conversione modificabile", async () => {
  const { g } = await setup();
  await g.saveSettings({ nomeAttivita: "N&D", puntiPerEuro: 500, scadenzaGiorni: 0 });
  assert.equal(g.euro(5000), 10);
  await rejects(g.saveSettings({ puntiPerEuro: 0 }), /maggiore di zero/);
});

test("fish gialle: salvate per giocata, spesa visibile solo all'admin, correzione con motivo", async () => {
  const { g, opId } = await setup();
  const c = await g.addCustomer({ nome: "Giulia" });
  await g.addRiquadro({ customerId: c, punti: 2550, fish: 23 });
  await g.addRiquadro({ customerId: c, punti: 1000, fish: 229 });
  assert.equal(g.fishTotal(c), 252); assert.equal(g.spesaCliente(c), 1260);
  await rejects(g.addRiquadro({ customerId: c, punti: 10, fish: -1 }), /fish/);
  await g.setFish(g.data.riquadri[0].id, 20, "contate male"); assert.equal(g.fishTotal(c), 249);
  await rejects(g.setFish(g.data.riquadri[0].id, 5, ""), /motivo/);
  g.logout(); await g.login(opId, "5678");
  await rejects(async () => g.spesaCliente(c), /permesso/);
  await rejects(g.setFish(g.data.riquadri[0].id, 1, "x"), /permesso/);
});

test("le fish gialle NON finiscono nel buono del cliente", async () => {
  const { g } = await setup();
  const r = await g.addRiquadro({ punti: 2550, fish: 23 }); const id = await g.issueVoucher(r);
  const v = g.data.vouchers.find((x) => x.id === id);
  assert.ok(!JSON.stringify(v).toLowerCase().includes("fish"));
  assert.equal(v.punti, 2550); // le fish non si sommano ai punti
});

test("scansione QR: mostra punti e buoni omaggio, senza cambiare nulla; codice falso = null", async () => {
  const { g, opId } = await setup();
  const c = await g.addCustomer({ nome: "Marco" });
  const r = await g.addRiquadro({ customerId: c, punti: 24000, fish: 18 }); const id = await g.issueVoucher(r);
  const cod = g.data.vouchers.find((v) => v.id === id).codice;
  g.logout(); await g.login(opId, "5678"); // anche un operatore
  const before = JSON.stringify(g.data);
  const x = g.lookupVoucher(cod.toLowerCase());
  assert.equal(x.punti, 24000); assert.equal(x.omaggio, 18); assert.equal(x.stato, "disponibile"); assert.equal(x.cliente, "Marco");
  assert.equal(JSON.stringify(g.data), before);
  assert.equal(g.lookupVoucher("ND-ZZZZ-ZZZZ"), null);
  await g.redeemVoucher(cod); assert.equal(g.lookupVoucher(cod).stato, "utilizzato");
  g.logout(); assert.throws(() => g.lookupVoucher(cod), /PIN/);
});

import { inLettere } from "../src/lettere.js";
test("numeri in lettere", () => {
  const c = { 0: "zero", 18: "diciotto", 21: "ventuno", 23: "ventitré", 108: "centotto", 123: "centoventitré", 1000: "mille", 2550: "duemilacinquecentocinquanta", 10000: "diecimila", 24000: "ventiquattromila", 124950: "centoventiquattromilanovecentocinquanta", 2000000: "duemilioni" };
  for (const [n, w] of Object.entries(c)) assert.equal(inLettere(n), w);
});

test("i buoni hanno un numero progressivo", async () => {
  const { g } = await setup();
  const a = await g.addRiquadro({ punti: 10 }), b = await g.addRiquadro({ punti: 20 });
  const i1 = await g.issueVoucher(a), i2 = await g.issueVoucher(b);
  assert.deepEqual([i1, i2].map((i) => g.data.vouchers.find((v) => v.id === i).numero), [1, 2]);
});
