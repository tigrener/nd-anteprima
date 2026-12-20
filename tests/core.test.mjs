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
  await g.addRiquadro({ customerId: c, punti: 10000 });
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

// ---------- catalogo premi e inventario ----------
test("catalogo: solo admin crea/modifica/archivia; i premi hanno SOLO punti (nessun euro)", async () => {
  const { g, opId } = await setup();
  const id = await g.addPrize({ nome: "Peluche delfino", descrizione: "Blu, morbido", punti: 10000, qta: 5, categoria: "Peluche" });
  const p = g.data.prizes.find((x) => x.id === id);
  assert.equal(p.qta, 5); assert.equal(p.punti, 10000);
  assert.ok(!Object.keys(p).some((k) => /euro|costo|prezzo|cost/i.test(k)));
  assert.equal(g.data.movements.length, 1); assert.equal(g.data.movements[0].tipo, "carico");
  await rejects(g.addPrize({ nome: "peluche DELFINO", punti: 5 }), /già un premio/);
  await rejects(g.addPrize({ nome: "", punti: 5 }), /nome/); await rejects(g.addPrize({ nome: "X", punti: 0 }), /punti/);
  await g.editPrize(id, { punti: 12000 }); assert.equal(g.data.prizes[0].punti, 12000);
  assert.match(g.history()[0].note, /punti 10000→12000/);
  g.logout(); await g.login(opId, "5678");
  await rejects(g.addPrize({ nome: "Y", punti: 5 }), /permesso/); await rejects(g.editPrize(id, { punti: 1 }), /permesso/);
  await rejects(g.setPrizeArchived(id, true), /permesso/); await rejects(g.stockIn(id, 1), /permesso/);
});

test("inventario: carico, scarico, reso, correzione tracciati con saldo e motivo; mai sotto zero", async () => {
  const { g } = await setup();
  const id = await g.addPrize({ nome: "Cuffie", punti: 20000, qta: 2 });
  await g.stockIn(id, 10, "arrivo ordine"); await g.stockOut(id, 1, "rotto"); await g.stockReturn(id, 1, "cliente"); await g.stockCorrect(id, 9, "conta serale");
  assert.equal(g.data.prizes[0].qta, 9);
  assert.deepEqual(g.movementsHistory({ prizeId: id }).map((m) => [m.tipo, m.delta, m.saldo]).reverse(), [["carico", 2, 2], ["carico", 10, 12], ["scarico", -1, 11], ["reso", 1, 12], ["correzione", -3, 9]]);
  await rejects(g.stockOut(id, 1, ""), /motivo/); await rejects(g.stockOut(id, 99, "x"), /insufficienti/);
  await rejects(g.stockCorrect(id, 9, "x"), /già questa/); await rejects(g.stockCorrect(id, 5, ""), /motivo/);
  assert.equal(g.data.prizes[0].qta, 9);
});

test("consegna: scala da sola, ESAURITO bloccato, legata al buono, ultimo pezzo atomico", async () => {
  const { g, opId } = await setup();
  const r = await g.addRiquadro({ punti: 30000 }); const vid = await g.issueVoucher(r);
  const id = await g.addPrize({ nome: "Smartwatch", punti: 25000, qta: 3 });
  g.logout(); await g.login(opId, "5678"); // anche un operatore
  assert.equal(await g.deliverPrize(id, { voucherId: vid }), 2);
  const m = g.movementsHistory({ tipo: "consegna" })[0]; assert.equal(m.voucherId, vid); assert.equal(m.punti, 25000); assert.equal(m.userName, "Mamma");
  const res = await Promise.allSettled(Array.from({ length: 10 }, () => g.deliverPrize(id)));
  assert.equal(res.filter((x) => x.status === "fulfilled").length, 2); assert.equal(g.data.prizes[0].qta, 0);
  await rejects(g.deliverPrize(id), /ESAURITO/);
  await rejects(g.deliverPrize("nope"), /non trovato/);
});

test("catalogo: ricerca, fasce di punti, esauriti, scorta bassa, archiviati", async () => {
  const { g } = await setup();
  const a = await g.addPrize({ nome: "Borraccia fantasia", punti: 3000, qta: 10, minimo: 3 });
  const b = await g.addPrize({ nome: "Cuffie wired", descrizione: "con filo", punti: 15000, qta: 2, minimo: 3 });
  const c = await g.addPrize({ nome: "Macchina per gelato", punti: 60000, qta: 0 });
  assert.deepEqual(g.listPrizes().map((p) => p.nome), ["Borraccia fantasia", "Cuffie wired", "Macchina per gelato"]); // per punti
  assert.deepEqual(g.listPrizes({ q: "CON FILO" }).map((p) => p.nome), ["Cuffie wired"]);
  assert.deepEqual(g.listPrizes({ band: "b3" }).map((p) => p.nome), ["Cuffie wired"]);
  assert.deepEqual(g.listPrizes({ band: "b5" }).map((p) => p.nome), ["Macchina per gelato"]);
  assert.deepEqual(g.listPrizes({ stato: "esauriti" }).map((p) => p.nome), ["Macchina per gelato"]);
  assert.deepEqual(g.listPrizes({ stato: "bassa" }).map((p) => p.nome), ["Cuffie wired"]);
  assert.deepEqual(g.lowStock().map((p) => p.nome), ["Macchina per gelato", "Cuffie wired"]);
  await g.setPrizeArchived(a, true);
  assert.equal(g.listPrizes().length, 2); assert.deepEqual(g.listPrizes({ archived: true }).map((p) => p.nome), ["Borraccia fantasia"]);
  await rejects(g.deliverPrize(a), /archiviato/);
  await g.setPrizeArchived(a, false); assert.equal(g.listPrizes().length, 3); void b; void c;
});

test("foto: solo immagini valide; backup e ripristino conservano catalogo e movimenti; vecchi backup senza catalogo si leggono", async () => {
  const { g } = await setup();
  await rejects(g.addPrize({ nome: "A", punti: 1, foto: "http://evil/x.png" }), /foto/);
  const foto = "data:image/jpeg;base64," + "A".repeat(100);
  const id = await g.addPrize({ nome: "A", punti: 1, qta: 4, foto });
  const bk = g.exportBackup(); await g.deliverPrize(id);
  await g.importBackup(bk); assert.equal(g.data.prizes[0].qta, 4); assert.equal(g.data.prizes[0].foto, foto); assert.equal(g.data.movements.length, 1);
  await g.login(g.data.users[0].id, "1234"); // dopo un ripristino si rientra con il PIN
  const old = JSON.parse(bk); delete old.dati.prizes; delete old.dati.movements;
  await g.importBackup(JSON.stringify(old)); assert.deepEqual(g.data.prizes, []);
});

// ---------- recupero PIN, PIN scelto da ognuno, clienti ----------
test("codice di recupero: si vede alla creazione, resetta il PIN, poi ne arriva uno nuovo (il vecchio non vale più)", async () => {
  const g = new Gestionale(new MemDb()); await g.init(); const c1 = await g.createFirstAdmin("Riki", "1234");
  assert.match(c1, /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const admin = g.data.users[0]; assert.ok(!JSON.stringify(g.data).includes(c1.replace(/-/g, "")));
  await rejects(g.resetAdminPin("AAAA-AAAA-AAAA-AAAA", "9999"), /non corretto/); await rejects(g.resetAdminPin(c1, "12"), /PIN/);
  const c2 = await g.resetAdminPin(c1.toLowerCase().replace(/-/g, " "), "9999"); assert.notEqual(c1, c2);
  await rejects(g.login(admin.id, "1234"), /sbagliato/); await g.login(admin.id, "9999");
  await rejects(g.resetAdminPin(c1, "5555"), /non corretto/); await g.resetAdminPin(c2, "5555");
});

test("codice di recupero: dopo 5 errori si blocca; sopravvive a backup e ripristino", async () => {
  const g = new Gestionale(new MemDb(), () => 1e12); await g.init(); const c = await g.createFirstAdmin("R", "1234"); await g.login(g.data.users[0].id, "1234");
  const bk = g.exportBackup();
  for (let i = 0; i < 5; i++) await rejects(g.resetAdminPin("AAAA-AAAA-AAAA-AAAA", "1111"), /non corretto/);
  await rejects(g.resetAdminPin(c, "1111"), /Troppi tentativi/);
  await g.importBackup(bk); g.fails = { n: 0, until: 0 }; await g.resetAdminPin(c, "2222");
});

test("utente creato senza PIN: sceglie il suo al primo accesso, una volta sola", async () => {
  const { g, admin } = await setup(); const id = await g.addUser({ nome: "Melany" }); const u = g.data.users.find((x) => x.id === id);
  assert.equal(u.pinHash, null); g.logout();
  await rejects(g.login(id, "1234"), /deve ancora scegliere/); await rejects(g.setInitialPin(id, "1"), /PIN/);
  await g.setInitialPin(id, "4321"); await g.login(id, "4321"); assert.equal(g.user.nome, "Melany");
  await rejects(g.setInitialPin(id, "1111"), /già stato scelto/); g.logout(); await rejects(g.login(id, "1111"), /sbagliato/); void admin;
});

test("clienti: modifica da chiunque, archivio solo admin e solo senza punti aperti", async () => {
  const { g, opId } = await setup(); const c = await g.addCustomer({ nome: "Luka Rosi" });
  g.logout(); await g.login(opId, "5678"); await g.editCustomer(c, { nome: "Luca Rossi", telefono: "333" });
  assert.equal(g.data.customers[0].nome, "Luca Rossi"); assert.match(g.history()[0].note, /Luka Rosi → Luca Rossi/);
  await rejects(g.editCustomer(c, { nome: "" }), /nome/); await rejects(g.archiveCustomer(c), /permesso/);
  g.logout(); await g.login(g.data.users[0].id, "1234"); const r = await g.addRiquadro({ customerId: c, punti: 100 });
  await rejects(g.archiveCustomer(c), /punti aperti/); await g.adjustRiquadro(r, -100, "tutto"); await g.archiveCustomer(c);
  assert.equal(g.searchCustomers("rossi").length, 0); assert.equal(g.data.customers.length, 1);
});

// ---------- importazione premi ----------
import { parsePrizeLines } from "../src/core.js";
test("elenco scritto a mano: separatori, numeri con il punto, righe vuote e commenti, errori chiari", () => {
  const { rows, errors } = parsePrizeLines("Peluche delfino; 10.000; 5; Peluche\n\n# commento\nBorraccia;3000\nCuffie\t20000\t2\nSolo nome\n;100\nBrutto; abc\nPoco; 10; -2");
  assert.deepEqual(rows.map((r) => [r.nome, r.punti, r.qta, r.categoria]), [["Peluche delfino", 10000, 5, "Peluche"], ["Borraccia", 3000, 0, ""], ["Cuffie", 20000, 2, ""], ["Solo nome", 0, 0, ""]]);
  assert.deepEqual(errors.map((e) => e.riga), [7, 8, 9]);
});

test("importazione: senza punti = bozza da completare (non consegnabile, non fa allarme scorte), duplicati saltati, solo admin", async () => {
  const { g, opId } = await setup();
  const r = await g.importPrizes([{ nome: "Cassa A", punti: 5000, qta: 4 }, { nome: "Cassa B" }, { nome: "cassa a" }, { nome: "" }, { nome: "X", punti: -1 }]);
  assert.equal(r.creati, 2); assert.deepEqual(r.saltati, ["cassa a"]); assert.equal(r.errori.length, 2);
  const a = g.data.prizes.find((p) => p.nome === "Cassa A"), b = g.data.prizes.find((p) => p.nome === "Cassa B");
  assert.equal(a.bozza, false); assert.equal(a.qta, 4); assert.equal(b.bozza, true); assert.equal(b.punti, 0);
  assert.equal(g.data.movements.length, 1); assert.deepEqual(g.lowStock(), []); assert.equal(g.stockState(b), "bozza");
  assert.deepEqual(g.listPrizes({ stato: "completare" }).map((p) => p.nome), ["Cassa B"]); assert.deepEqual(g.listPrizes({ band: "b1" }).map((p) => p.nome), ["Cassa A"]);
  assert.deepEqual(g.listPrizes({ stato: "esauriti" }), []);
  await rejects(g.deliverPrize(b.id), /Mancano i punti/);
  await g.editPrize(b.id, { punti: 8000 }); assert.equal(g.data.prizes.find((p) => p.id === b.id).bozza, false);
  await g.stockIn(b.id, 3, "Quantità iniziale"); assert.equal(await g.deliverPrize(b.id), 2);
  assert.equal((await g.importPrizes([{ nome: "Cassa B" }])).creati, 0);
  g.logout(); await g.login(opId, "5678"); await rejects(g.importPrizes([{ nome: "Z" }]), /permesso/);
});

test("importazione con foto: accetta solo immagini valide; backup e ripristino conservano le bozze", async () => {
  const { g } = await setup(); const foto = "data:image/jpeg;base64," + "A".repeat(50);
  const r = await g.importPrizes([{ nome: "Con foto", foto }, { nome: "Foto falsa", foto: "http://x/y.jpg" }]);
  assert.equal(r.creati, 1); assert.equal(r.errori.length, 1);
  const bk = g.exportBackup(); await g.importBackup(bk); assert.equal(g.data.prizes[0].foto, foto); assert.equal(g.data.prizes[0].bozza, true);
});

// ---------- azzeramento e ripristino a archivio vuoto ----------
test("azzera tutto: solo admin, chiede di nuovo il PIN, ritorna una copia che si può ripristinare a archivio vuoto", async () => {
  const { g, opId } = await setup(); await g.addRiquadro({ punti: 1234 }); await g.addPrize({ nome: "P", punti: 10, qta: 2 });
  g.logout(); await g.login(opId, "5678"); await rejects(g.resetEverything("5678"), /permesso/);
  g.logout(); await g.login(g.data.users[0].id, "1234");
  await rejects(g.resetEverything("0000"), /PIN non corretto/); assert.equal(g.data.riquadri.length, 1);
  const sic = await g.resetEverything("1234");
  assert.equal(g.needsSetup, true); assert.ok(["users", "riquadri", "prizes", "movements", "ledger", "vouchers"].every((k) => g.data[k].length === 0)); assert.equal(g.user, null);
  await rejects(g.importBackup(sic), /PIN/); // senza admin non si usa importBackup…
  await g.restoreOnSetup(sic); assert.equal(g.data.riquadri[0].iniziale, 1234); assert.equal(g.data.prizes.length, 1);
  await g.login(g.data.users[0].id, "1234"); // …e il PIN di prima funziona di nuovo
  await rejects(g.restoreOnSetup(sic), /solo su un archivio vuoto/); // non si può usare per scavalcare il PIN su archivio pieno
  assert.equal((await g.addRiquadro({ punti: 5 })) !== undefined, true);
});

test("dopo l'azzeramento si può creare un nuovo amministratore da zero", async () => {
  const { g } = await setup(); await g.resetEverything("1234");
  const code = await g.createFirstAdmin("Nuovo", "4444"); assert.match(code, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/); await g.login(g.data.users[0].id, "4444");
  assert.equal(g.data.riquadri.length, 0); await g.addRiquadro({ punti: 1 }); assert.equal(g.history().length, 1);
});

// ---------- audit: funzioni prima mai provate ----------
test("customerVouchers: solo i buoni premio di QUEL cliente; snapshotData non richiede PIN e coincide con il backup", async () => {
  const { g } = await setup(); const c1 = await g.addCustomer({ nome: "A" }), c2 = await g.addCustomer({ nome: "B" });
  const r1 = await g.addRiquadro({ customerId: c1, punti: 10 }), r2 = await g.addRiquadro({ customerId: c2, punti: 20 }), r0 = await g.addRiquadro({ punti: 30 });
  await g.issueVoucher(r1); await g.issueVoucher(r2); await g.issueVoucher(r0);
  assert.deepEqual(g.customerVouchers(c1).map((v) => v.punti), [10]); assert.deepEqual(g.customerVouchers(c2).map((v) => v.punti), [20]);
  const dump = g.exportBackup(); const snapshot = JSON.parse(g.snapshotData()).dati; assert.deepEqual(snapshot, JSON.parse(dump).dati);
  g.logout(); assert.doesNotThrow(() => g.snapshotData()); assert.throws(() => g.exportBackup(), /PIN/);
});

test("l'email sul buono non è più scritta nel codice: parte vuota e si imposta da Impostazioni", async () => {
  const { g } = await setup(); assert.equal(g.settings.emailBuono, "");
  await g.saveSettings({ puntiPerEuro: 1000, emailBuono: "nome@esempio.it" }); assert.equal(g.settings.emailBuono, "nome@esempio.it");
});

// ---------- PIÙ FINESTRE sullo stesso archivio (Safari + icona Home): nessun doppio incasso, nessun punto perso ----------
async function dueFinestre() {
  const db = new MemDb(); const mk = async () => { const g = new Gestionale(db); await g.init(); return g; };
  const A = await mk(); await A.createFirstAdmin("Riki", "1234"); await A.login(A.data.users[0].id, "1234"); const B = await mk(); await B.login(B.data.users[0].id, "1234");
  return { db, A, B };
}
test("finestre: il buono incassato in A non si può incassare di nuovo in B (anche se B ha dati vecchi)", async () => {
  const { A, B } = await dueFinestre(); const r = await A.addRiquadro({ punti: 5000 }); const v = await A.issueVoucher(r); await B.refresh();
  const code = A.data.vouchers.find((x) => x.id === v).codice;
  assert.equal(B.lookupVoucher(code).stato, "disponibile"); // B lo vede disponibile
  await A.redeemVoucher(code); assert.equal(B.lookupVoucher(code).stato, "disponibile"); // B NON ha ancora riletto: dati vecchi
  await rejects(B.redeemVoucher(code), /GIÀ UTILIZZATO/); // ma la scrittura rilegge e ricontrolla
  assert.equal(A.data.ledger.filter((e) => e.type === "buono_utilizzato").length, 1);
});
test("finestre: incasso SIMULTANEO dello stesso buono da A e B → ne passa uno solo (100 volte)", async () => {
  for (let i = 0; i < 100; i++) {
    const { A, B } = await dueFinestre(); const r = await A.addRiquadro({ punti: 10 }); const v = await A.issueVoucher(r); await B.refresh(); const code = A.data.vouchers.find((x) => x.id === v).codice;
    const res = await Promise.allSettled([A.redeemVoucher(code), B.redeemVoucher(code), A.redeemVoucher(code), B.redeemVoucher(code)]);
    assert.equal(res.filter((x) => x.status === "fulfilled").length, 1, "giro " + i);
    assert.equal((await A.refresh(), A.data.ledger.filter((e) => e.type === "buono_utilizzato").length), 1);
  }
});
test("finestre: due sottrazioni dallo stesso riquadro non perdono aggiornamenti né vanno sotto zero", async () => {
  const { A, B } = await dueFinestre(); const r = await A.addRiquadro({ punti: 1000 }); await B.refresh();
  await A.adjustRiquadro(r, -600, "A"); await rejects(B.adjustRiquadro(r, -600, "B"), /insufficienti/);
  await B.adjustRiquadro(r, -300, "B2"); await A.refresh(); assert.equal(A.data.riquadri[0].residuo, 100); assert.equal(B.data.riquadri[0].residuo, 100);
  assert.equal(A.history({ riquadroId: r }).filter((e) => e.type === "sottrazione").length, 2);
});
test("finestre: l'ultimo pezzo consegnato da A e B insieme viene consegnato una volta sola; movimenti coerenti", async () => {
  const { A, B } = await dueFinestre(); const p = await A.addPrize({ nome: "Ultimo", punti: 10, qta: 1 }); await B.refresh();
  const res = await Promise.allSettled([A.deliverPrize(p), B.deliverPrize(p)]); assert.equal(res.filter((x) => x.status === "fulfilled").length, 1);
  await A.refresh(); assert.equal(A.data.prizes[0].qta, 0); assert.equal(A.data.movements.filter((m) => m.tipo === "consegna").length, 1);
  const tot = A.data.movements.reduce((n, m) => n + m.delta, 0); assert.equal(tot, A.data.prizes[0].qta);
});
test("finestre: numeri progressivi dello storico e dei buoni senza doppioni", async () => {
  const { A, B } = await dueFinestre(); const ra = await A.addRiquadro({ punti: 5 }), rb = await B.addRiquadro({ punti: 5 });
  await Promise.all([A.issueVoucher(ra), B.issueVoucher(rb), A.addCustomer({ nome: "x" }), B.addCustomer({ nome: "y" })]); await A.refresh();
  const nums = A.data.vouchers.map((v) => v.numero).sort(); assert.deepEqual(nums, [1, 2]);
  const seqs = A.data.ledger.map((e) => e.seq); assert.equal(new Set(seqs).size, seqs.length, "numeri dello storico ripetuti: " + seqs);
});
test("finestre: un utente disattivato in A non può più operare in B; il ripristino in A azzera B", async () => {
  const { A, B } = await dueFinestre(); const op = await A.addUser({ nome: "Mamma", pin: "5678" }); B.logout(); await B.login(op, "5678");
  await A.setUserActive(op, false); await rejects(B.addRiquadro({ punti: 1 }), /Sessione non più valida|PIN/); assert.equal(B.user, null);
  const bk = A.exportBackup(); await A.addRiquadro({ punti: 9 }); await A.importBackup(bk); await B.refresh(); assert.equal(B.data.riquadri.length, 0); // B ha riletto l'archivio ripristinato
});
test("finestre: un salvataggio che fallisce non cambia nulla in nessuna finestra", async () => {
  const { db, A, B } = await dueFinestre(); const r = await A.addRiquadro({ punti: 100 }); await B.refresh();
  db.failNext = true; await assert.rejects(B.adjustRiquadro(r, -10, "x")); await A.refresh(); assert.equal(A.data.riquadri[0].residuo, 100); assert.equal(B.data.riquadri[0].residuo, 100);
  await B.adjustRiquadro(r, -10, "x"); await A.refresh(); assert.equal(A.data.riquadri[0].residuo, 90);
});
