import test from "node:test";
import assert from "node:assert/strict";
import { Gestionale } from "../src/core.js";
import { MemDb } from "../src/db.js";
import { buildMirror, voucherKey } from "../src/mirror.js";

async function setup() {
  const g = new Gestionale(new MemDb(), () => 1_700_000_000_000);
  await g.init(); await g.createFirstAdmin("Riki", "1234"); await g.login(g.data.users[0].id, "1234");
  return g;
}

test("voucherKey: stessa chiave per scritture diverse dello stesso codice, 64 hex", async () => {
  const a = await voucherKey("nd-ab12"), b = await voucherKey("ND AB12");
  assert.equal(a, b); assert.match(a, /^[0-9a-f]{64}$/);
});

test("specchio: punti del membro = somma dei riquadri aperti; buono utilizzato visibile", async () => {
  const g = await setup();
  const c = await g.addCustomer({ nome: "Luca", telefono: "3331234567", note: "segreto" });
  await g.addRiquadro({ customerId: c, punti: 5000, fish: 4 }); await g.addRiquadro({ customerId: c, punti: 3000 });
  const r3 = await g.addRiquadro({ customerId: c, punti: 7000 });
  const vid = await g.issueVoucher(r3); const cod = g.data.vouchers.find((v) => v.id === vid).codice; await g.redeemVoucher(cod);
  const cust = g.data.customers.find((x) => x.id === c); cust.uid = "u1"; cust.email = "a@example.it";
  const m = await buildMirror(g.data, 1_700_000_000_000);
  assert.equal(m.membri.u1.punti, 8000);
  assert.equal(m.membri.u1.buoni[0].stato, "utilizzato");
  assert.equal(m.buoni[await voucherKey(cod)].stato, "utilizzato");
  const j = JSON.stringify(m);
  for (const bad of [/fish/i, /omaggio/i, /euro/i, /€/, /spesa/i, /telefono/i, /segreto/, /email/i, /a@example\.it/, /3331234567/]) assert.doesNotMatch(j, bad);
});

test("specchio catalogo: niente bozze/archiviati, disponibilità senza numeri", async () => {
  const g = await setup();
  await g.addPrize({ nome: "Peluche", descrizione: "", categoria: "", punti: 5000, qta: 10, minimo: 2 });
  await g.addPrize({ nome: "Ultimo", descrizione: "", categoria: "", punti: 6000, qta: 2, minimo: 2 });
  await g.addPrize({ nome: "Finito", descrizione: "", categoria: "", punti: 7000, qta: 0, minimo: 2 });
  await g.importPrizes([{ nome: "Bozza", punti: 0, qta: 0 }]);
  const m = await buildMirror(g.data, 0), by = Object.fromEntries(Object.values(m.catalogo).map((p) => [p.nome, p]));
  assert.equal(by.Peluche.disp, "disponibile"); assert.equal(by.Ultimo.disp, "ultimi"); assert.equal(by.Finito.disp, "esaurito");
  assert.ok(!by.Bozza); assert.deepEqual(Object.keys(by.Peluche).sort(), ["disp", "nome", "punti"]);
});
