import test from "node:test";
import assert from "node:assert/strict";
import { Gestionale, AppError } from "../src/core.js";
import { MemDb } from "../src/db.js";
import { voucherKey } from "../src/core.js";

const T0 = 1_700_000_000_000, GG = 86400000;
async function setup() {
  const db = new MemDb(); let t = T0; const g = new Gestionale(db, () => t); g.tick = (ms) => { t += ms; };
  await g.init(); await g.createFirstAdmin("Riki", "1234"); await g.login(g.data.users[0].id, "1234");
  const c = await g.addCustomer({ nome: "Marco" }); const r = await g.addRiquadro({ customerId: c, punti: 5000 });
  const vid = await g.issueVoucher(r); const key = await voucherKey(g.data.vouchers.find((v) => v.id === vid).codice);
  await g.linkMember({ uid: "u1", nome: "Marco", email: "m@example.it", consensoOfferte: true, voucherKey: key });
  const cp = { id: "cp1", titolo: "Giro alla ruota gratis", testo: "Un giro gratuito alla ruota", da: T0 - GG, a: T0 + GG, attivo: true };
  await g.setCoupons([cp]); return { g, db, c, cp };
}
const rejects = (p, re) => assert.rejects(p, (e) => e instanceof AppError && (!re || re.test(e.message)));

test("coupon valido: dati del coupon e nome del cliente", async () => {
  const { g } = await setup(); const r = g.checkCoupon("cp1", "u1");
  assert.equal(r.ok, true); assert.equal(r.coupon.titolo, "Giro alla ruota gratis"); assert.equal(r.cliente, "Marco");
});

test("rifiuti con motivo chiaro: sconosciuto, non iscritto, senza consenso, scaduto, non ancora, disattivato", async () => {
  const { g, cp } = await setup();
  assert.match(g.checkCoupon("zzz", "u1").motivo, /non riconosciuto/i);
  assert.match(g.checkCoupon("cp1", "uX").motivo, /non (è )?iscritto|iscritto/i);
  g.data.customers[0].consensoOfferte = false; assert.match(g.checkCoupon("cp1", "u1").motivo, /offerte/i); g.data.customers[0].consensoOfferte = true;
  g.tick(3 * GG); assert.match(g.checkCoupon("cp1", "u1").motivo, /scaduto/i); g.tick(-3 * GG);
  await g.setCoupons([{ ...cp, da: T0 + GG, a: T0 + 2 * GG }]); assert.match(g.checkCoupon("cp1", "u1").motivo, /non è ancora valido/i);
  await g.setCoupons([{ ...cp, attivo: false }]); assert.match(g.checkCoupon("cp1", "u1").motivo, /disattivato|non attivo/i);
});

test("uso: una sola volta per cliente, con storico", async () => {
  const { g } = await setup(); const r = await g.redeemCoupon("cp1", "u1"); assert.equal(r.cliente, "Marco");
  await rejects(g.redeemCoupon("cp1", "u1"), /già usato/i); assert.match(g.checkCoupon("cp1", "u1").motivo, /già usato/i);
  assert.ok(g.data.ledger.some((e) => e.type === "coupon_usato" && e.delta === 0));
});

test("due finestre sullo stesso coupon: un solo uso", async () => {
  const { g, db } = await setup(); const g2 = new Gestionale(db, () => T0); await g2.init(); await g2.login(g2.data.users[0].id, "1234");
  const res = await Promise.allSettled([g.redeemCoupon("cp1", "u1"), g2.redeemCoupon("cp1", "u1")]);
  assert.equal(res.filter((x) => x.status === "fulfilled").length, 1);
});

test("usi in sospeso per l'invio online e conferma", async () => {
  const { g } = await setup(); await g.redeemCoupon("cp1", "u1");
  assert.deepEqual(g.pendingCouponUses().map((u) => [u.couponId, u.uid]), [["cp1", "u1"]]);
  await g.ackCouponUse("cp1", "u1"); assert.deepEqual(g.pendingCouponUses(), []); assert.match(g.checkCoupon("cp1", "u1").motivo, /già usato/i);
});

test("cliente cancellato: l'uso resta ma senza dati personali (il QR non vale più)", async () => {
  const { g, c } = await setup(); await g.redeemCoupon("cp1", "u1"); await g.forgetMember(c);
  assert.doesNotMatch(JSON.stringify(g.data.settings), /m@example\.it|Marco/); assert.match(g.checkCoupon("cp1", "u1").motivo, /iscritto/i);
});

test("setCoupons: sostituisce la copia; solo coupon ben formati", async () => {
  const { g } = await setup(); await g.setCoupons([]); assert.deepEqual(g.coupons, []);
  await g.setCoupons([{ id: "a", titolo: "T", testo: "x", da: 1, a: 2, attivo: true }, { id: "", titolo: "senza id" }, { titolo: "senza id 2" }]); assert.equal(g.coupons.length, 1);
});

test("setConsent: ritiro del consenso → i coupon non valgono più; storico senza toccare i punti", async () => {
  const { g, c } = await setup(); const prima = g.balance(c);
  await g.setConsent("u1", false); assert.match(g.checkCoupon("cp1", "u1").motivo, /offerte/i); assert.equal(g.balance(c), prima);
  await g.setConsent("u1", false); assert.equal(g.data.ledger.filter((e) => e.type === "consenso_cambiato").length, 1); // nessun doppione
  await g.setConsent("u1", true); assert.equal(g.checkCoupon("cp1", "u1").ok, true);
});
