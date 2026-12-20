// Due schede/finestre dello STESSO iPad (Safari + icona Home) condividono i dati: il buono non deve poter essere incassato due volte
// e i punti non devono andare persi o scendere sotto zero. Uso: server su :8765, poi  node tests/schede.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), devices = _pw.devices, chromium = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium; // BROWSER=webkit → motore di Safari
const URL = "http://localhost:8765/"; const ok = (m) => console.log("✔", m); let falliti = 0;
const prova = async (nome, fn) => { try { await fn(); ok(nome); } catch (e) { falliti++; console.log("✘", nome, "→", String(e.message).split("\n")[0].slice(0, 160)); } };
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices["iPad (gen 7)"] });
const A = await ctx.newPage(); await A.goto(URL); await A.fill("[name=pin]", "1234"); await A.fill("[name=pin2]", "1234"); await A.click("form button"); await A.click("[data-act=ackrec]"); await A.waitForSelector("text=Nuovo accumulo");
const apri = async () => { const p = await ctx.newPage(); await p.goto(URL); await p.waitForSelector("text=Chi sei?"); await p.click("[data-act=pickuser]"); for (const d of "1234") await p.click(`[data-act=digit][data-d="${d}"]`); await p.click("[data-act=digit][data-d=OK]"); await p.waitForSelector("text=Nuovo accumulo"); return p; };
// chiama un metodo del gestionale dentro la pagina (nessuna valutazione di testo): call(p, "metodo", arg1, arg2…)
const call = (p, metodo, ...args) => p.evaluate(async ([m, a]) => { try { return { ok: true, v: await window.__g[m](...a) }; } catch (x) { return { ok: false, msg: x.message }; } }, [metodo, args]);
const leggi = (p, fn, ...args) => p.evaluate(([f, a]) => ({ lookup: (c) => window.__g.lookupVoucher(c)?.stato, codice: (id) => window.__g.data.vouchers.find((x) => x.id === id).codice, residuo: (id) => window.__g.data.riquadri.find((x) => x.id === id).residuo, usi: () => window.__g.data.ledger.filter((e) => e.type === "buono_utilizzato").length, qta: (id) => window.__g.data.prizes.find((x) => x.id === id).qta, cliente: (n) => window.__g.data.customers.some((c) => c.nome === n) })[f](...a), [fn, args]);
await prova("buono incassato in una scheda: l'altra scheda (già aperta) lo vede come già usato", async () => {
  const r = await call(A, "addRiquadro", { punti: 5000 }); const v = await call(A, "issueVoucher", r.v); const code = await leggi(A, "codice", v.v);
  const B = await apri(); // B carica i dati ADESSO: il buono è disponibile
  assert.equal(await leggi(B, "lookup", code), "disponibile");
  assert.equal((await call(A, "redeemVoucher", code)).v.stato, "utilizzato"); // A incassa
  const second = await call(B, "redeemVoucher", code); // B (dati vecchi in memoria) prova a incassare
  assert.equal(second.ok, false, "DOPPIO INCASSO: la seconda scheda ha incassato di nuovo lo stesso buono!"); assert.match(second.msg, /UTILIZZATO/);
  const usi = await leggi(A, "usi"); assert.equal(usi, 1, "lo storico ha " + usi + " incassi");
  await B.close();
});

await prova("incasso SIMULTANEO dello stesso buono da due schede: ne passa uno solo", async () => {
  const r = await call(A, "addRiquadro", { punti: 700 }); const v = await call(A, "issueVoucher", r.v); const code = await leggi(A, "codice", v.v);
  const B = await apri();
  const res = await Promise.all([call(A, "redeemVoucher", code), call(B, "redeemVoucher", code)]);
  assert.equal(res.filter((x) => x.ok).length, 1, "incassi riusciti: " + res.filter((x) => x.ok).length);
  await B.close();
});

await prova("punti: due schede che sottraggono dallo stesso riquadro non perdono aggiornamenti né vanno sotto zero", async () => {
  const r = await call(A, "addRiquadro", { punti: 1000 }); const B = await apri(); // entrambe vedono 1000
  assert.equal((await call(A, "adjustRiquadro", r.v, -600, "A")).ok, true); // A: 1000 → 400
  const second = await call(B, "adjustRiquadro", r.v, -600, "B"); // B vede ancora 1000: non deve riuscire (restano 400)
  assert.equal(second.ok, false, "PUNTI PERSI: B ha sottratto 600 da un riquadro che ne aveva già solo 400"); assert.match(second.msg, /insufficienti/);
  assert.equal(await leggi(A, "residuo", r.v), 400);
  await B.close();
});

await prova("inventario: l'ultimo pezzo consegnato da due schede insieme viene consegnato una volta sola", async () => {
  const p = await call(A, "addPrize", { nome: "Ultimo pezzo", punti: 10, qta: 1 }); const B = await apri();
  const res = await Promise.all([call(A, "deliverPrize", p.v), call(B, "deliverPrize", p.v)]);
  assert.equal(res.filter((x) => x.ok).length, 1, "consegne riuscite: " + res.filter((x) => x.ok).length);
  assert.equal(await leggi(A, "qta", p.v), 0); await B.close();
});

await prova("la scheda già aperta vede subito i dati cambiati dall'altra (senza ricaricare)", async () => {
  const B = await apri(); const nome = "Cliente " + Math.random().toString(36).slice(2, 6);
  await call(A, "addCustomer", { nome }); await B.waitForTimeout(400);
  assert.equal(await leggi(B, "cliente", nome), true, "B non vede il cliente creato in A"); await B.close();
});
await b.close(); console.log(falliti ? `\n${falliti} PROVE FALLITE` : "\nSCHEDE OK"); process.exit(falliti ? 1 : 0);
