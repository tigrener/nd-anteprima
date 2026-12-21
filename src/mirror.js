// Specchio online (SOLA LETTURA per i clienti): funzioni pure, nessun dato interno (fish, euro, telefoni, note, email).
import { normCode } from "./core.js";

/** chiave pubblica del buono: SHA-256 (esadecimale) del codice normalizzato. Il codice non si può ricavare dalla chiave. */
export async function voucherKey(codice) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normCode(codice)));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const stato = (v, now) => (v.stato === "disponibile" && v.scade && now > v.scade ? "scaduto" : v.stato);

export async function buildMirror(data, now) {
  const buoni = {}, membri = {}, catalogo = {};
  const keyOf = new Map();
  for (const v of data.vouchers) {
    if (v.kind !== "premio") continue;
    const key = await voucherKey(v.codice); keyOf.set(v.id, key);
    buoni[key] = { punti: v.punti, stato: stato(v, now), emesso: v.emesso, scade: v.scade ?? null };
  }
  for (const c of data.customers) {
    if (!c.uid) continue;
    const punti = data.riquadri.filter((r) => r.customerId === c.id && r.stato === "aperto").reduce((s, r) => s + r.residuo, 0);
    const lista = data.vouchers.filter((v) => v.kind === "premio" && v.customerId === c.id)
      .map((v) => ({ key: keyOf.get(v.id), punti: v.punti, stato: stato(v, now), emesso: v.emesso })).sort((a, b) => b.emesso - a.emesso);
    membri[c.uid] = { nome: c.nome, punti, buoni: lista, aggiornato: now };
  }
  for (const p of data.prizes) {
    if (p.archiviato || p.bozza || !(p.punti > 0)) continue;
    catalogo[p.id] = { nome: p.nome, punti: p.punti, disp: p.qta <= 0 ? "esaurito" : p.qta <= p.minimo ? "ultimi" : "disponibile" };
  }
  return { buoni, membri, catalogo };
}
