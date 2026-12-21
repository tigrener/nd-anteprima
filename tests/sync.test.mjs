import test from "node:test";
import assert from "node:assert/strict";
import { Gestionale } from "../src/core.js";
import { MemDb } from "../src/db.js";
import { MemCloud, CloudError } from "../src/cloud.js";
import { SyncEngine } from "../src/sync.js";
import { voucherKey } from "../src/mirror.js";

async function setup() {
  const g = new Gestionale(new MemDb(), () => 1_700_000_000_000);
  await g.init(); await g.createFirstAdmin("Riki", "1234"); await g.login(g.data.users[0].id, "1234");
  const c = await g.addCustomer({ nome: "Marco" }); const r = await g.addRiquadro({ customerId: c, punti: 9000, fish: 3 });
  const vid = await g.issueVoucher(r); const cod = g.data.vouchers.find((x) => x.id === vid).codice;
  const r2 = await g.addRiquadro({ customerId: c, punti: 4000 });
  const cloud = new MemCloud(); const s = new SyncEngine({ g, cloud, now: () => 1_700_000_000_000 });
  return { g, c, cod, r2, cloud, s, key: await voucherKey(cod) };
}
const richiesta = (cloud, key, uid = "u1") => cloud.set(`richieste/${key}`, { uid, nome: "Marco R.", email: "m@example.it", consensoOfferte: true, ts: 1 });

test("run: aggancia la richiesta, scrive lo specchio con i punti giusti e toglie la richiesta", async () => {
  const { g, cloud, s, key } = await setup(); await richiesta(cloud, key);
  const st = await s.run();
  assert.equal(st.errore, null); assert.ok(st.ultimoOk);
  assert.equal(cloud.docs.get("membri/u1").punti, 4000);
  assert.equal(cloud.docs.get(`buoni/${key}`).stato, "disponibile");
  assert.ok(!cloud.docs.has(`richieste/${key}`));
  assert.equal(g.data.customers[0].uid, "u1");
});

test("secondo run senza cambi: nessuna scrittura", async () => {
  const { cloud, s, key } = await setup(); await richiesta(cloud, key); await s.run(); await s.run();
  const w = cloud.writes; await s.run(); assert.equal(cloud.writes, w);
});

test("un cambio sull'iPad arriva online al giro dopo", async () => {
  const { g, cloud, s, key, c } = await setup(); await richiesta(cloud, key); await s.run();
  await g.addRiquadro({ customerId: c, punti: 1000 }); await s.run(); assert.equal(cloud.docs.get("membri/u1").punti, 5000);
});

test("rete assente: errore tipizzato, nessuna eccezione, il lavoro dell'iPad non rallenta", async () => {
  const { g, cloud, s, cod } = await setup(); cloud.failWith(new CloudError("rete", "giù"));
  const st = await s.run(); assert.equal(st.errore.code, "rete");
  const t0 = Date.now(); await g.redeemVoucher(cod); assert.ok(Date.now() - t0 < 100);
  cloud.failWith(null); const ok = await s.run(); assert.equal(ok.errore, null); assert.equal(cloud.docs.get(`buoni/${await voucherKey(cod)}`).stato, "utilizzato");
});

test("rete che non risponde mai: redeemVoucher non aspetta", async () => {
  const { g, cod, s, cloud } = await setup(); cloud.signIn = () => new Promise(() => {}); cloud.set = () => new Promise(() => {}); cloud.list = () => new Promise(() => {});
  void s.run(); const t0 = Date.now(); await g.redeemVoucher(cod); assert.ok(Date.now() - t0 < 100);
});

test("due run simultanei: una sola esecuzione", async () => {
  const { cloud, s } = await setup(); const [a, b] = await Promise.all([s.run(), s.run()]);
  assert.equal(a, b); const w = cloud.writes; await s.run(); assert.equal(cloud.writes, w);
});

test("richiesta per un buono già agganciato a un altro: non cambia l'aggancio, la richiesta viene scartata", async () => {
  const { g, cloud, s, key } = await setup(); await richiesta(cloud, key, "u1"); await s.run();
  await richiesta(cloud, key, "u2"); await s.run();
  assert.equal(g.data.customers[0].uid, "u1"); assert.ok(!cloud.docs.has(`richieste/${key}`));
  assert.equal(cloud.docs.get(`rifiutate/${key}`)?.uid, "u2");
});

test("iscritto dimenticato: membri e profili spariscono online, anche dopo un riavvio", async () => {
  const { g, cloud, s, key, c } = await setup(); await richiesta(cloud, key); await cloud.set("profili/u1", { nome: "x" }); await s.run();
  await g.forgetMember(c);
  const s2 = new SyncEngine({ g, cloud, now: () => 1_700_000_000_000 }); await s2.run();
  assert.ok(!cloud.docs.has("membri/u1")); assert.ok(!cloud.docs.has("profili/u1")); assert.deepEqual(g.pendingForget(), []);
});

test("senza utente entrato (iPad bloccato) lo specchio si aggiorna ma le richieste aspettano", async () => {
  const { g, cloud, s, key } = await setup(); await richiesta(cloud, key); g.logout();
  const st = await s.run(); assert.equal(st.errore, null); assert.ok(cloud.docs.has(`richieste/${key}`)); assert.equal(st.richiesteNuove, 1);
});

test("richiesta di cancellazione del cliente: solo l'admin la esegue; dati personali via, richiesta consumata", async () => {
  const { g, cloud, s, key } = await setup(); await richiesta(cloud, key); await s.run();
  await cloud.set("cancellazioni/u1", { uid: "u1", ts: 5 });
  await g.addUser({ nome: "Mamma", pin: "5678" }); g.logout(); await g.login(g.data.users.find((u) => u.nome === "Mamma").id, "5678");
  await s.run(); assert.ok(cloud.docs.has("cancellazioni/u1")); assert.equal(g.data.customers[0].uid, "u1"); // operatore semplice: aspetta
  g.logout(); await g.login(g.data.users.find((u) => u.ruolo === "admin").id, "1234");
  await s.run(); assert.ok(!g.data.customers[0].uid && !g.data.customers[0].email); assert.ok(!cloud.docs.has("cancellazioni/u1")); assert.ok(!cloud.docs.has("membri/u1"));
});

const cpDoc = { titolo: "Giro alla ruota gratis", testo: "Un giro gratuito", da: 1_699_000_000_000, a: 1_701_000_000_000, attivo: true };
async function conIscritto() { const s = await setup(); await richiesta(s.cloud, s.key); await s.s.run(); return s; }

test("coupon: il giro scarica le definizioni e le tiene sull'iPad", async () => {
  const { g, cloud, s } = await conIscritto(); await cloud.set("coupon/cp1", cpDoc); await s.run();
  assert.equal(g.coupons.length, 1); assert.equal(g.coupons[0].id, "cp1"); assert.equal(g.checkCoupon("cp1", "u1").ok, true);
  await cloud.delete("coupon/cp1"); await s.run(); assert.equal(g.coupons.length, 0);
});

test("coupon: senza rete le definizioni già scaricate restano valide", async () => {
  const { g, cloud, s } = await conIscritto(); await cloud.set("coupon/cp1", cpDoc); await s.run();
  cloud.failWith(new CloudError("rete", "giù")); const st = await s.run(); assert.equal(st.errore.code, "rete"); assert.equal(g.checkCoupon("cp1", "u1").ok, true);
  await g.redeemCoupon("cp1", "u1");
});

test("coupon: l'uso fatto sull'iPad arriva online e non si ripete", async () => {
  const { g, cloud, s } = await conIscritto(); await cloud.set("coupon/cp1", cpDoc); await s.run(); await g.redeemCoupon("cp1", "u1");
  cloud.failWith(new CloudError("rete", "giù")); await s.run(); assert.equal(g.pendingCouponUses().length, 1); // offline: resta in coda
  cloud.failWith(null); await s.run();
  assert.equal(cloud.docs.get("usi/cp1_u1").uid, "u1"); assert.equal(g.pendingCouponUses().length, 0);
  const w = cloud.writes; await s.run(); assert.equal(cloud.writes, w);
});

test("coupon: lo specchio online non contiene il nome dell'operatore né dati interni", async () => {
  const { g, cloud, s } = await conIscritto(); await cloud.set("coupon/cp1", cpDoc); await s.run(); await g.redeemCoupon("cp1", "u1"); await s.run();
  assert.doesNotMatch(JSON.stringify(cloud.docs.get("usi/cp1_u1")), /fish|omaggio|euro|€|Riki/i);
});

test("consenso offerte: se il cliente lo cambia dal suo conto, l'iPad lo sa (anche il ritiro del consenso)", async () => {
  const { g, cloud, s } = await conIscritto(); assert.equal(g.data.customers[0].consensoOfferte, true);
  await cloud.set("profili/u1", { nome: "Marco", email: "m@example.it", consensoConto: true, consensoOfferte: false, ts: 2 }); s.forza(); await s.run();
  assert.equal(g.data.customers[0].consensoOfferte, false); assert.ok(g.data.ledger.some((e) => e.type === "consenso_cambiato"));
  assert.equal(g.checkCoupon("zz", "u1").ok, false);
  await cloud.set("profili/u1", { nome: "Marco", email: "m@example.it", consensoConto: true, consensoOfferte: true, ts: 3 }); s.forza(); await s.run();
  assert.equal(g.data.customers[0].consensoOfferte, true);
});

test("consenso offerte: i profili si leggono ogni 30 minuti (non a ogni giro): quota gratuita al sicuro", async () => {
  let t = 1_700_000_000_000; const { g, cloud } = await setup(); const s = new SyncEngine({ g, cloud, now: () => t }); await richiesta(cloud, await voucherKey(g.data.vouchers[0].codice)); await s.run();
  await cloud.set("profili/u1", { nome: "M", email: "m@example.it", consensoConto: true, consensoOfferte: false, ts: 2 });
  t += 60_000; await s.run(); assert.equal(g.data.customers[0].consensoOfferte, true); // troppo presto: non riletto
  t += 31 * 60_000; await s.run(); assert.equal(g.data.customers[0].consensoOfferte, false);
});
