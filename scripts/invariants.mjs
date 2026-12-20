// VERIFICATORE DI COERENZA dei dati: punti, buoni, magazzino, storico. Funziona in SOLA LETTURA su un file di backup.
// Uso:  node scripts/invariants.mjs percorso/del/backup.json     (esce con 1 se trova incoerenze)
// Usato anche dai test (fuzz) e dalle skill inventario-check / backup-check.
import fs from "node:fs";

/** @param dati oggetto con users, customers, riquadri, vouchers, ledger, settings, prizes, movements */
export function checkInvariants(dati) {
  const bad = []; const v = (id, msg) => bad.push({ id, msg });
  const S = (k) => dati[k] || [];
  const riq = new Map(S("riquadri").map((r) => [r.id, r])), vou = new Map(S("vouchers").map((x) => [x.id, x])), cus = new Map(S("customers").map((c) => [c.id, c]));
  const priz = new Map(S("prizes").map((p) => [p.id, p])), usr = new Map(S("users").map((u) => [u.id, u]));
  const dup = (arr, f, id) => { const seen = new Set(); for (const x of arr) { const k = f(x); if (k === undefined || k === null) continue; if (seen.has(k)) v(id, `valore ripetuto: ${k}`); seen.add(k); } };
  for (const [k, arr] of Object.entries({ riquadri: S("riquadri"), vouchers: S("vouchers"), ledger: S("ledger"), prizes: S("prizes"), movements: S("movements"), customers: S("customers"), users: S("users") })) dup(arr, (x) => x.id, `id-doppi-${k}`);
  const led = S("ledger"), mov = S("movements");

  // --- punti: il residuo di ogni riquadro = somma dei suoi movimenti nello storico ---
  for (const r of riq.values()) {
    const sum = led.filter((e) => e.riquadroId === r.id).reduce((n, e) => n + (e.delta || 0), 0);
    if (!Number.isInteger(r.iniziale) || r.iniziale <= 0) v("riquadro-iniziale", `riquadro ${r.id}: punti iniziali non validi (${r.iniziale})`);
    if (!Number.isInteger(r.residuo) || r.residuo < 0) v("punti-negativi", `riquadro ${r.id}: residuo ${r.residuo}`);
    if (sum !== r.residuo) v("punti-storico", `riquadro ${r.id}: residuo ${r.residuo} ma lo storico somma ${sum}`);
    if (r.stato === "aperto" && !(r.residuo > 0 && !r.voucherId)) v("riquadro-aperto", `riquadro ${r.id} "aperto" con residuo ${r.residuo} e buono ${r.voucherId}`);
    if (r.stato === "esaurito" && !(r.residuo === 0 && !r.voucherId)) v("riquadro-esaurito", `riquadro ${r.id} "esaurito" incoerente`);
    if (r.stato === "convertito") { const b = vou.get(r.voucherId); if (!b || r.residuo !== 0 || b.stato === "annullato") v("riquadro-convertito", `riquadro ${r.id} convertito ma buono ${r.voucherId} mancante/annullato/residuo ${r.residuo}`); }
    if (!["aperto", "esaurito", "convertito"].includes(r.stato)) v("riquadro-stato", `riquadro ${r.id}: stato sconosciuto ${r.stato}`);
    if (r.customerId && !cus.has(r.customerId)) v("riquadro-cliente", `riquadro ${r.id}: cliente ${r.customerId} inesistente`);
    if (r.fish !== undefined && (!Number.isInteger(r.fish) || r.fish < 0)) v("omaggi", `riquadro ${r.id}: omaggi non validi (${r.fish})`);
  }
  // --- buoni ---
  dup(S("vouchers"), (x) => x.codice, "codice-doppio"); dup(S("vouchers").filter((x) => x.numero), (x) => x.numero, "numero-doppio");
  for (const b of vou.values()) {
    const emessi = led.filter((e) => e.type === "buono_emesso" && e.voucherId === b.id), usati = led.filter((e) => e.type === "buono_utilizzato" && e.voucherId === b.id), annullati = led.filter((e) => e.type === "buono_annullato" && e.voucherId === b.id);
    if (!/^ND-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(b.codice || "")) v("codice-formato", `buono ${b.id}: codice ${b.codice}`);
    if (emessi.length !== 1) v("buono-emissione", `buono ${b.codice}: ${emessi.length} emissioni nello storico`);
    else if (-emessi[0].delta !== b.punti) v("buono-punti", `buono ${b.codice}: ${b.punti} punti ma l'emissione ne ha tolti ${-emessi[0].delta}`);
    if (b.stato === "utilizzato") { if (usati.length !== 1) v("DOPPIO-INCASSO", `buono ${b.codice}: utilizzato ${usati.length} volte nello storico`); if (!b.usato || !b.usatoDa) v("buono-uso", `buono ${b.codice}: manca data o operatore dell'uso`); }
    else if (usati.length) v("DOPPIO-INCASSO", `buono ${b.codice}: stato "${b.stato}" ma lo storico lo mostra incassato`);
    if (b.stato === "annullato" && annullati.length !== 1) v("buono-annullo", `buono ${b.codice}: annullato ma ${annullati.length} annulli nello storico`);
    if (b.stato !== "annullato" && annullati.length) v("buono-annullo", `buono ${b.codice}: ha un annullo ma stato "${b.stato}"`);
    if (!["disponibile", "utilizzato", "annullato"].includes(b.stato)) v("buono-stato", `buono ${b.codice}: stato sconosciuto ${b.stato}`);
    if (b.riquadroId && !riq.has(b.riquadroId)) v("buono-riquadro", `buono ${b.codice}: riquadro ${b.riquadroId} inesistente`);
    if (b.stato === "disponibile" && riq.get(b.riquadroId)?.voucherId !== b.id) v("buono-collegamento", `buono disponibile ${b.codice} non collegato al suo riquadro`);
    if (b.customerId && !cus.has(b.customerId)) v("buono-cliente", `buono ${b.codice}: cliente inesistente`);
    for (const k of Object.keys(b)) if (/fish|omagg|euro|spesa/i.test(k)) v("PRIVACY-BUONO", `buono ${b.codice}: contiene il campo interno "${k}"`);
  }
  // --- storico ---
  dup(led.filter((e) => e.seq), (e) => e.seq, "seq-storico-doppio");
  for (const e of led) { if (!e.ts || !e.type) v("storico-incompleto", `voce ${e.id} senza data o tipo`); if (e.riquadroId && !riq.has(e.riquadroId)) v("storico-riquadro", `voce ${e.id}: riquadro inesistente`); if (e.voucherId && !vou.has(e.voucherId)) v("storico-buono", `voce ${e.id}: buono inesistente`); }
  // --- magazzino: pezzi = somma dei movimenti, e la catena dei saldi torna ---
  dup(mov.filter((m) => m.seq), (m) => m.seq, "seq-movimenti-doppio");
  for (const p of priz.values()) {
    const ms = mov.filter((m) => m.prizeId === p.id).sort((a, b) => (a.seq || 0) - (b.seq || 0) || a.ts - b.ts); const sum = ms.reduce((n, m) => n + m.delta, 0);
    if (!Number.isInteger(p.qta) || p.qta < 0) v("pezzi-negativi", `premio "${p.nome}": ${p.qta} pezzi`);
    if (sum !== p.qta) v("magazzino-somma", `premio "${p.nome}": ${p.qta} pezzi ma i movimenti sommano ${sum}`);
    let run = 0; for (const m of ms) { run += m.delta; if (m.saldo !== run) { v("magazzino-catena", `premio "${p.nome}": movimento ${m.tipo} dice saldo ${m.saldo}, la catena dà ${run}`); break; } }
    if (p.bozza && (p.punti !== 0 || ms.some((m) => m.tipo === "consegna"))) v("bozza", `premio "${p.nome}": bozza con punti o consegne`);
    if (!p.bozza && !(p.punti > 0)) v("premio-punti", `premio "${p.nome}": senza punti e non è una bozza`);
    for (const k of Object.keys(p)) if (/euro|costo|prezzo|cost$/i.test(k)) v("PRIVACY-PREMIO", `premio "${p.nome}": contiene il campo di costo "${k}"`);
  }
  for (const m of mov) {
    if (!priz.has(m.prizeId)) v("movimento-premio", `movimento ${m.id}: premio inesistente`);
    if (m.tipo === "consegna" && m.delta >= 0) v("movimento-segno", `consegna con delta ${m.delta}`); if ((m.tipo === "carico" || m.tipo === "reso") && m.delta <= 0) v("movimento-segno", `${m.tipo} con delta ${m.delta}`); if (m.tipo === "scarico" && m.delta >= 0) v("movimento-segno", `scarico con delta ${m.delta}`);
    if (m.voucherId && !vou.has(m.voucherId)) v("movimento-buono", `movimento ${m.id}: buono inesistente`);
    if (m.saldo < 0) v("pezzi-negativi", `movimento ${m.id}: saldo negativo`);
  }
  // --- utenti e sicurezza ---
  if (S("users").length && !S("users").some((u) => u.ruolo === "admin" && u.attivo)) v("admin", "nessun amministratore attivo");
  const rec = S("settings").find((s) => s.id === "recovery"); if (rec && !usr.get(rec.userId)) v("recupero", "il codice di recupero punta a un utente inesistente");
  for (const u of S("users")) for (const k of Object.keys(u)) if (/^pin$|password|^codice$/i.test(k)) v("PIN-IN-CHIARO", `utente ${u.nome}: campo "${k}" (il PIN non deve essere salvato in chiaro)`);
  if (/AIza|ghp_|BEGIN PRIVATE/.test(JSON.stringify(dati))) v("segreto-nel-backup", "il backup contiene qualcosa che sembra una chiave segreta");
  return bad;
}

// ---- riga di comando ----
if (process.argv[1] && process.argv[1].endsWith("invariants.mjs")) {
  const f = process.argv[2]; if (!f) { console.log("Uso: node scripts/invariants.mjs backup.json"); process.exit(2); }
  const j = JSON.parse(fs.readFileSync(f, "utf8")); if (j.app !== "nd-gestionale" && !j.users) { console.log("❌ Non è un backup di Night and Day Claudi"); process.exit(2); }
  const dati = j.dati || j, n = (k) => (dati[k] || []).length;
  console.log(`Controllo (sola lettura): ${n("riquadri")} riquadri, ${n("vouchers")} buoni, ${n("prizes")} premi, ${n("ledger")} operazioni, ${n("movements")} movimenti di magazzino`);
  const bad = checkInvariants(dati);
  if (!bad.length) { console.log("✅ Tutto coerente: punti, buoni, magazzino e storico tornano."); process.exit(0); }
  for (const b of bad.slice(0, 50)) console.log(`❌ [${b.id}] ${b.msg}`); console.log(`\n${bad.length} incoerenze`); process.exit(1);
}
