import test from "node:test";
import assert from "node:assert/strict";
import { Gestionale, AppError, StaleError, DEFAULT_SETTINGS } from "../src/core.js";
import { MemDb } from "../src/db.js";
import { voucherKey } from "../src/mirror.js";

async function setup() {
  const db = new MemDb(); const g = new Gestionale(db, () => 1_700_000_000_000);
  await g.init(); await g.createFirstAdmin("Riki", "1234"); await g.login(g.data.users[0].id, "1234");
  const c = await g.addCustomer({ nome: "Marco", telefono: "333" }); const r = await g.addRiquadro({ customerId: c, punti: 9000, fish: 3 });
  const vid = await g.issueVoucher(r); const v = g.data.vouchers.find((x) => x.id === vid);
  return { g, db, c, v, key: await voucherKey(v.codice) };
}
const dati = (key, uid = "u1") => ({ uid, nome: "Marco R.", email: "m@example.it", consensoOfferte: true, voucherKey: key });

test("linkMember: aggancia il cliente senza toccare i punti", async () => {
  const { g, c, key } = await setup(); const prima = g.balance(c);
  await g.linkMember(dati(key));
  const cust = g.data.customers.find((x) => x.id === c);
  assert.equal(cust.uid, "u1"); assert.equal(cust.email, "m@example.it"); assert.equal(cust.consensoOfferte, true);
  assert.equal(g.balance(c), prima); assert.ok(g.data.ledger.some((e) => e.type === "iscritto_collegato"));
});

test("linkMember: altro uid sullo stesso cliente → errore; stesso uid due volte → ok senza doppio log", async () => {
  const { g, key } = await setup();
  await g.linkMember(dati(key)); await g.linkMember(dati(key));
  assert.equal(g.data.ledger.filter((e) => e.type === "iscritto_collegato").length, 1);
  await assert.rejects(g.linkMember(dati(key, "u2")), (e) => e instanceof AppError && /già collegato/.test(e.message));
  await assert.rejects(g.linkMember(dati("0".repeat(64))), (e) => e instanceof AppError && /non trovato/i.test(e.message));
});

test("forgetMember: svuota i dati personali, lo storico resta anonimo, uid da cancellare online", async () => {
  const { g, c, key } = await setup(); await g.linkMember(dati(key)); await g.forgetMember(c);
  const cust = g.data.customers.find((x) => x.id === c);
  assert.ok(!cust.uid && !cust.email && !cust.consensoOfferte);
  assert.deepEqual(g.pendingForget(), ["u1"]);
  assert.ok(g.data.ledger.length > 0); assert.doesNotMatch(JSON.stringify(g.data.ledger), /m@example\.it/);
  await g.ackForget("u1"); assert.deepEqual(g.pendingForget(), []);
});

test("il backup non contiene mai credenziali cloud e le impostazioni hanno il testo di invito", async () => {
  const { g } = await setup();
  assert.match(DEFAULT_SETTINGS.testoInvito, /iscriviti/); assert.doesNotMatch(g.exportBackup(), /password|apiKey/i);
});

test("due aggancianti concorrenti (due finestre) non producono due uid diversi", async () => {
  const { g, db, key } = await setup();
  const g2 = new Gestionale(db, () => 1_700_000_000_000); await g2.init(); await g2.login(g2.data.users[0].id, "1234");
  const res = await Promise.allSettled([g.linkMember(dati(key, "uA")), g2.linkMember(dati(key, "uB"))]);
  assert.equal(res.filter((r) => r.status === "fulfilled").length, 1);
  await g.refresh(); const uids = g.data.customers.map((c) => c.uid).filter(Boolean); assert.equal(uids.length, 1);
  void StaleError;
});
