import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { calcolaPunti, scenariMagg, similarita, analizzaBozze, validaProposta, proposteDaRicerca } from "../src/assistente.js";
import { Gestionale, AppError } from "../src/core.js";
import { MemDb } from "../src/db.js";

test("punti: 1 € = 1.000 punti, arrotondati a 500", () => {
  assert.equal(calcolaPunti(5), 5000); assert.equal(calcolaPunti(10), 10000); assert.equal(calcolaPunti(100), 100000);
  assert.equal(calcolaPunti(263), 263000); assert.equal(calcolaPunti(79.99), 80000); assert.equal(calcolaPunti(23.99), 24000);
  assert.equal(calcolaPunti(0.1), 500, "mai meno di un gradino");
  assert.equal(calcolaPunti(10, { puntiPerEuro: 2000 }), 20000, "la regola dei punti si legge dalle Impostazioni");
});
test("punti: maggiorazione configurabile (0 = nessuna), valori non validi → null", () => {
  assert.equal(calcolaPunti(263, { maggiorazione: 0 }), 263000); assert.equal(calcolaPunti(263, { maggiorazione: 10 }), 289500); assert.equal(calcolaPunti(100, { maggiorazione: 20 }), 120000);
  for (const v of [null, undefined, 0, -5, NaN, "abc"]) assert.equal(calcolaPunti(v), null);
  assert.equal(calcolaPunti(10, { maggiorazione: -100 }), 500, "una maggiorazione assurda non dà punti negativi");
});
test("scenari: mostra come cambia il risultato", () => {
  const s = scenariMagg(263, {}, [0, 10, 20]); assert.deepEqual(s.map((x) => x.punti), [263000, 289500, 315500]); assert.deepEqual(s.map((x) => x.pct), [0, 10, 20]);
});
test("similarità tra nomi: ignora accenti, maiuscole e parole vuote", () => {
  assert.ok(similarita("Macchina del caffè De'Longhi", "macchina caffe delonghi") > 0.5);
  assert.ok(similarita("Drone", "Fontana di cioccolato") < 0.1); assert.equal(similarita("", "x"), 0);
});
test("le 37 bozze reali: il controllo trova foto mancanti, nomi generici e prodotti troppo simili", () => {
  const j = JSON.parse(fs.readFileSync(new URL("../data/bozza/lista.json", import.meta.url)));
  const r = analizzaBozze(j.premi.map((p) => ({ id: p.id, nome: p.nome, categoria: p.categoria, foto: !!p.foto, punti: 0 })));
  assert.equal(r.totale, 37);
  assert.equal(r.riepilogo.senzaFoto, 5, "Boombox, Action cam, Petra, Tostapane digitale, Videocamera Pocket");
  assert.equal(r.riepilogo.senzaPunti, 37);
  const generici = r.problemi.filter((p) => p.tipo === "nome_generico").map((p) => p.nome);
  for (const n of ["Drone", "Occhiali da sole", "Tostapane digitale"]) assert.ok(generici.includes(n), n + " è generico");
  assert.ok(!generici.includes("Frullatore Tefal Blendforce"), "con marca e modello non è generico");
  assert.ok(r.gruppi.some((g) => g.tipo === "famiglia" && g.nomi.filter((n) => /cassa|speaker/i.test(n)).length >= 5), "tante casse bluetooth simili");
  assert.ok(r.gruppi.some((g) => g.nomi.includes("Piastra elettrica per capelli") && g.nomi.includes("Piastre per capelli Bellissima")));
  assert.ok(r.gruppi.some((g) => g.nomi.includes("Macchina del caffè Petra") && g.nomi.includes("Macchina del caffè De'Longhi Active Line")));
});
test("proposta: validazione, il prezzo è solo interno e la foto deve essere vera", () => {
  const p = validaProposta({ nome: " Tostapane Ariete 159 ", categoria: "Piccoli elettrodomestici", valoreEuro: "23,99", fontePrezzo: { url: "https://www.yeppon.it/x", nome: "Yeppon", data: "2026-12-22" } });
  assert.equal(p.nome, "Tostapane Ariete 159"); assert.equal(p.valoreEuro, 23.99); assert.equal(p.stato, "bozza"); assert.equal(p.foto, null); assert.equal(p.immagine.stato, "mancante");
  assert.throws(() => validaProposta({ nome: "" }), /nome/i);
  assert.throws(() => validaProposta({ nome: "X", fontePrezzo: { url: "javascript:alert(1)" } }), /indirizzo/i);
  assert.throws(() => validaProposta({ nome: "X", foto: "http://esempio.it/a.jpg" }), /foto/i);
  assert.throws(() => validaProposta({ nome: "X", foto: "data:image/jpeg;base64,AAAA" }), /fonte|provenienza/i, "una foto senza fonte viene rifiutata");
  assert.equal(validaProposta({ nome: "Senza prezzo" }).valoreEuro, null);
  assert.equal(validaProposta({ nome: "X", stato: "approvata" }).stato, "bozza", "dall'esterno si entra SEMPRE come bozza");
});
test("file della ricerca: tutte le proposte valide, fonti presenti, nessuna approvata e nessun prezzo inventato", () => {
  const j = JSON.parse(fs.readFileSync(new URL("../data/assistente/proposte.json", import.meta.url)));
  const r = proposteDaRicerca(j); assert.ok(r.proposte.length >= 30, "almeno 30 proposte"); assert.deepEqual(r.errori, []);
  const ids = new Set(); for (const p of r.proposte) { assert.ok(!ids.has(p.id), "id doppio " + p.id); ids.add(p.id); assert.equal(p.stato, "bozza"); if (p.valoreEuro != null) { assert.ok(p.fontePrezzo?.url?.startsWith("https://"), "senza fonte: " + p.nome); assert.ok(p.fontePrezzo.data, "senza data: " + p.nome); } else assert.ok(p.avvisi.some((a) => /prezzo/i.test(a)), "prezzo mancante non segnalato: " + p.nome); }
  assert.ok(r.proposte.some((p) => /iphone/i.test(p.nome) && /ricondizionat/i.test(p.nome)), "iPhone ricondizionati");
  for (const p of r.proposte.filter((x) => x.foto)) { assert.equal(p.immagine.stato, "inserita"); assert.ok(p.immagine.url.startsWith("https://") && p.immagine.fonte.length > 20, "foto senza fonte: " + p.nome); }
  assert.ok(r.proposte.filter((x) => x.foto).length >= 4, "le foto verificate sono state inserite");
});

async function setup() {
  const g = new Gestionale(new MemDb(), () => 1_700_000_000_000); await g.init(); await g.createFirstAdmin("Riki", "1234"); await g.login(g.data.users[0].id, "1234");
  const op = await g.addUser({ nome: "Mamma", pin: "5678" }); return { g, op };
}
const j = JSON.parse(fs.readFileSync(new URL("../data/assistente/proposte.json", import.meta.url)));
test("importazione: tutto in BOZZA, catalogo e inventario intatti, nessun doppione al secondo import", async () => {
  const { g } = await setup(); await g.addPrize({ nome: "Peluche", punti: 5000, qta: 3 }); const prima = JSON.stringify([g.data.prizes, g.data.movements]);
  const r = await g.importaProposte(j.proposte); assert.ok(r.nuove >= 30);
  assert.equal(JSON.stringify([g.data.prizes, g.data.movements]), prima, "il catalogo ufficiale e l'inventario non cambiano");
  assert.ok(g.assistente.proposte.every((p) => p.stato === "bozza"));
  const r2 = await g.importaProposte(j.proposte); assert.equal(r2.nuove, 0); assert.equal(g.assistente.proposte.length, r.nuove);
});
test("approvazione: solo da amministratore, crea UN premio con quantità 0 e punti calcolati, mai prezzi in euro nel premio", async () => {
  const { g, op } = await setup(); await g.importaProposte(j.proposte);
  const pr = g.assistente.proposte.find((p) => p.valoreEuro === 23.99); const pg = await g.puntiProposta(pr.id); assert.equal(pg, 24000);
  g.logout(); await g.login(op, "5678"); await assert.rejects(g.approvaProposta(pr.id), (e) => e instanceof AppError); g.logout(); await g.login(g.data.users[0].id, "1234");
  const id = await g.approvaProposta(pr.id); const premio = g.data.prizes.find((p) => p.id === id);
  assert.equal(premio.punti, 24000); assert.equal(premio.qta, 0); assert.equal(g.data.movements.length, 0, "nessun movimento di magazzino");
  assert.ok(!JSON.stringify(premio).match(/valoreEuro|euro|€|fontePrezzo/i), "nel premio non c'è nessun prezzo: " + JSON.stringify(premio));
  assert.equal(g.assistente.proposte.find((p) => p.id === pr.id).stato, "approvata");
  await assert.rejects(g.approvaProposta(pr.id), /già/i);
});
test("approvazione bloccata senza punti; modifica di nome/punti; scarta e ripristina", async () => {
  const { g } = await setup(); await g.importaProposte(j.proposte);
  const senza = g.assistente.proposte.find((p) => p.valoreEuro == null); await assert.rejects(g.approvaProposta(senza.id), /punti/i);
  await g.salvaProposta(senza.id, { punti: 3000, nome: "Peluche gigante 80 cm" }); assert.equal(await g.puntiProposta(senza.id), 3000);
  const id = await g.approvaProposta(senza.id); assert.equal(g.data.prizes.find((p) => p.id === id).nome, "Peluche gigante 80 cm");
  const altra = g.assistente.proposte.find((p) => p.stato === "bozza"); await g.scartaProposta(altra.id); assert.equal(g.assistente.proposte.find((p) => p.id === altra.id).stato, "scartata");
  await g.scartaProposta(altra.id, false); assert.equal(g.assistente.proposte.find((p) => p.id === altra.id).stato, "bozza");
});
test("approvazione: nome già nel catalogo → rifiutata, niente doppioni", async () => {
  const { g } = await setup(); await g.importaProposte(j.proposte); const pr = g.assistente.proposte.find((p) => p.valoreEuro > 0);
  await g.addPrize({ nome: pr.nome.toUpperCase(), punti: 1000 }); await assert.rejects(g.approvaProposta(pr.id), /già/i); assert.equal(g.data.prizes.length, 1);
});
test("parametri punti: la maggiorazione cambia il risultato, la regola 1 € = 1.000 punti resta nelle Impostazioni", async () => {
  const { g } = await setup(); await g.importaProposte(j.proposte); const ip = g.assistente.proposte.find((p) => /iphone 13/i.test(p.nome) && p.valoreEuro);
  assert.equal(ip.gruppoMagg, "iphone-ricondizionato"); const base = await g.puntiProposta(ip.id);
  await g.salvaParametriAssistente({ magg: { "iphone-ricondizionato": 10 } }); assert.equal(await g.puntiProposta(ip.id), calcolaPunti(ip.valoreEuro, { maggiorazione: 10 })); assert.ok((await g.puntiProposta(ip.id)) > base);
  await assert.rejects(g.salvaParametriAssistente({ magg: { x: 500 } }), /maggiorazione/i); await assert.rejects(g.salvaParametriAssistente({ arrotonda: 0 }), /arrotond/i);
  assert.equal(g.settings.puntiPerEuro, 1000);
});
test("richieste: l'elenco scritto a mano diventa bozze 'da cercare' senza prezzo", async () => {
  const { g } = await setup(); const r = await g.aggiungiRichieste("Friggitrice ad aria Ninja\n\n  Lucchetto Abus  \nFriggitrice ad aria Ninja"); assert.equal(r.nuove, 2);
  assert.ok(g.assistente.proposte.every((p) => p.stato === "bozza" && p.valoreEuro == null && p.daCercare === true));
});

test("ricaricando la ricerca: una foto nuova arriva sulle bozze vecchie, ma la tua foto non viene mai sostituita", async () => {
  const { g } = await setup(); const senzaFoto = j.proposte.map((x) => ({ ...x, foto: null, immagine: { stato: "mancante", url: "", fonte: "" } }));
  await g.importaProposte(senzaFoto); const id = j.proposte.find((x) => x.foto).id; assert.equal(g.assistente.proposte.find((p) => p.id === id).foto, null);
  const miaFoto = "data:image/jpeg;base64,/9j/BBBB"; const altro = j.proposte.filter((x) => x.foto)[1].id;
  await g.salvaProposta(altro, { foto: miaFoto }); assert.equal(g.assistente.proposte.find((p) => p.id === altro).immagine.stato, "tua", "la foto scelta da te è riconosciuta");
  const r = await g.importaProposte(j.proposte); assert.ok(r.fotoAggiunte >= 3, "foto aggiunte: " + r.fotoAggiunte);
  assert.ok(g.assistente.proposte.find((p) => p.id === id).foto?.startsWith("data:image/jpeg"));
  assert.equal(g.assistente.proposte.find((p) => p.id === altro).foto, miaFoto, "la tua foto non viene sostituita");
  assert.equal((await g.importaProposte(j.proposte)).fotoAggiunte ?? 0, 0, "al secondo giro non c'è più niente da aggiungere");
  assert.equal(g.data.prizes.length, 0, "il catalogo non cambia");
});

test("foto trovate dopo l'approvazione: arrivano anche sul premio senza foto, mai sopra una foto che c'è già, e nient'altro cambia", async () => {
  const { g } = await setup(); const senza = j.proposte.map((x) => ({ ...x, foto: null, immagine: { stato: "mancante", url: "", fonte: "" } }));
  await g.importaProposte(senza); const [a, b] = j.proposte.filter((x) => x.foto).map((x) => x.id);
  const pa = await g.approvaProposta(a), pb = await g.approvaProposta(b); const mia = "data:image/jpeg;base64,/9j/CCCC"; await g.editPrize(pb, { foto: mia });
  const prima = g.data.prizes.find((p) => p.id === pa); await g.importaProposte(j.proposte);
  const dopo = g.data.prizes.find((p) => p.id === pa); assert.ok(dopo.foto?.startsWith("data:image/jpeg"));
  assert.deepEqual({ ...dopo, foto: null }, { ...prima, foto: null }, "cambia solo la foto");
  assert.equal(g.data.prizes.find((p) => p.id === pb).foto, mia); assert.equal(g.data.movements.length, 0);
});
