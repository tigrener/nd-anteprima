// ASSISTENTE PREMI — logica pura (nessuna grafica, nessuna rete): punti, controllo bozze, validazione proposte.
// Il PREZZO IN EURO è un'informazione INTERNA: serve solo a calcolare i punti, non va mai in catalogo clienti, mirror o pagine pubbliche.

const STOP = new Set(["di", "da", "del", "della", "dei", "delle", "con", "per", "il", "la", "lo", "le", "i", "gli", "e", "in", "a", "ad", "un", "una", "al"]);
const piano = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’`]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
export const parole = (s) => piano(s).split(" ").filter((w) => w && !STOP.has(w));
export function similarita(a, b) {
  const A = new Set(parole(a)), B = new Set(parole(b)); if (!A.size || !B.size) return 0;
  let n = 0; for (const x of A) if (B.has(x)) n++; return n / (A.size + B.size - n);
}

/** punti proposti: valore × (punti per euro) × (1 + maggiorazione%), arrotondati a un gradino (500). Ritorna null se il valore non c'è. */
export function calcolaPunti(valoreEuro, { puntiPerEuro = 1000, maggiorazione = 0, arrotonda = 500 } = {}) {
  const v = typeof valoreEuro === "number" ? valoreEuro : NaN; if (!Number.isFinite(v) || v <= 0) return null;
  const m = Math.max(-100, Number(maggiorazione) || 0), ppe = Number(puntiPerEuro) || 1000, st = Math.max(1, Number(arrotonda) || 500);
  return Math.max(st, Math.round((v * ppe * (1 + m / 100)) / st) * st);
}
/** come cambia il risultato con maggiorazioni diverse (per mostrarlo chiaramente) */
export function scenariMagg(valoreEuro, opz = {}, percentuali = [0, 10, 20]) {
  return percentuali.map((pct) => ({ pct, punti: calcolaPunti(valoreEuro, { ...opz, maggiorazione: pct }) }));
}

// ---- controllo delle bozze del catalogo ----
const FAMIGLIE = [
  { id: "casse", nome: "casse e speaker", re: /\b(cass[ae]|speaker|boombox)\b/ },
  { id: "capelli", nome: "attrezzi per capelli", re: /\b(piastr[ae]|styler|arricciacapelli|spazzola)\b/ },
  { id: "caffe", nome: "macchine del caffè", re: /\bmacchina (del )?caffe\b/ },
  { id: "unghie", nome: "attrezzi per unghie", re: /\bunghie\b/ },
  { id: "camere", nome: "videocamere e action cam", re: /\b(action cam|videocamera)\b/ },
];
function genericoNome(nome) {
  const t = String(nome || "").trim(); if (/\d/.test(t)) return false;
  const rest = t.split(/\s+/).slice(1); if (rest.some((w) => /^[A-ZÀ-Ý]/.test(w) && !STOP.has(w.toLowerCase()))) return false; // una parola maiuscola dopo la prima = marca o modello
  return parole(t).length <= 3;
}
/** @param {{id:string,nome:string,categoria?:string,foto?:boolean,punti?:number}[]} lista */
export function analizzaBozze(lista) {
  const problemi = [], gruppi = [], riepilogo = { senzaFoto: 0, nomiGenerici: 0, senzaPunti: 0, senzaCategoria: 0, doppioni: 0, famiglie: 0 };
  for (const p of lista) {
    const add = (tipo, testo) => problemi.push({ id: p.id, nome: p.nome, tipo, testo });
    if (!p.foto) { riepilogo.senzaFoto++; add("senza_foto", "Manca la foto: serve una foto vera del prodotto."); }
    if (genericoNome(p.nome)) { riepilogo.nomiGenerici++; add("nome_generico", "Nome troppo generico: senza marca o modello non si può cercare il prezzo giusto."); }
    if (!p.punti) { riepilogo.senzaPunti++; add("senza_punti", "Mancano i punti."); }
    if (!String(p.categoria || "").trim()) { riepilogo.senzaCategoria++; add("senza_categoria", "Manca la categoria."); }
  }
  for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) { const s = similarita(lista[i].nome, lista[j].nome); if (s >= 0.6) { riepilogo.doppioni++; gruppi.push({ tipo: "doppione", ids: [lista[i].id, lista[j].id], nomi: [lista[i].nome, lista[j].nome], testo: "Nomi quasi uguali: potrebbe essere lo stesso premio." }); } }
  for (const f of FAMIGLIE) { const m = lista.filter((p) => f.re.test(piano(p.nome))); if (m.length >= 2) { riepilogo.famiglie++; gruppi.push({ tipo: "famiglia", famiglia: f.id, ids: m.map((x) => x.id), nomi: m.map((x) => x.nome), testo: `${m.length} premi di tipo “${f.nome}”: controlla che siano davvero diversi tra loro e che servano tutti.` }); } }
  return { totale: lista.length, problemi, gruppi, riepilogo };
}

// ---- proposte ----
const slug = (s) => piano(s).replace(/ /g, "-").slice(0, 60);
const https = (u) => typeof u === "string" && /^https:\/\/[^\s]+$/.test(u) && u.length <= 600;
const txt = (v, max) => String(v ?? "").trim().slice(0, max);
export const STATI = ["bozza", "approvata", "scartata"];
/** pulisce e controlla una proposta che arriva da fuori (file della ricerca, modifica a mano). Da fuori si entra SEMPRE come bozza. */
export function validaProposta(raw, { daUtente = false } = {}) {
  const r = raw || {}, nome = txt(r.nome, 120); if (!nome) throw new Error("Manca il nome del prodotto.");
  let valore = null;
  if (r.valoreEuro !== null && r.valoreEuro !== undefined && r.valoreEuro !== "") { valore = typeof r.valoreEuro === "number" ? r.valoreEuro : Number(String(r.valoreEuro).replace(",", ".")); if (!Number.isFinite(valore) || valore <= 0 || valore > 100000) throw new Error(`${nome}: il valore non è valido.`); valore = Math.round(valore * 100) / 100; }
  let punti = null; if (r.punti !== null && r.punti !== undefined && r.punti !== "") { punti = Number(r.punti); if (!Number.isInteger(punti) || punti <= 0) throw new Error(`${nome}: i punti devono essere un numero intero maggiore di zero.`); }
  if (/€|\beuro\b|\beur\b/i.test(r.descrizione || "") || /€|\beuro\b/i.test(nome)) throw new Error(`${nome}: nel nome e nella descrizione non vanno scritti prezzi (li vedrebbero i clienti).`);
  const fp = r.fontePrezzo || null; if (fp && !https(fp.url)) throw new Error(`${nome}: l'indirizzo della fonte del prezzo non è valido (deve iniziare con https://).`);
  const im = r.immagine || {}; if (im.url && !https(im.url)) throw new Error(`${nome}: l'indirizzo dell'immagine non è valido (https://).`);
  if (r.foto && !daUtente && !(https(im.url) && txt(im.fonte, 400))) throw new Error(`${nome}: una foto deve avere la fonte (indirizzo https e descrizione): niente foto senza provenienza.`);
  if (r.foto && (!/^data:image\/(jpeg|png|webp);base64,/.test(r.foto) || r.foto.length > 400000)) throw new Error(`${nome}: la foto non è valida o è troppo grande.`);
  let intervallo = null; if (Array.isArray(r.intervallo) && r.intervallo.length === 2 && r.intervallo.every((x) => Number.isFinite(Number(x)) && Number(x) > 0)) intervallo = [Number(r.intervallo[0]), Number(r.intervallo[1])];
  return {
    id: slug(r.id || nome) || "p" + Math.random().toString(36).slice(2, 8), nome, marca: txt(r.marca, 60), modello: txt(r.modello, 80), categoria: txt(r.categoria, 60), descrizione: txt(r.descrizione, 500),
    valoreEuro: valore, intervallo, punti, fontePrezzo: fp ? { url: fp.url, nome: txt(fp.nome, 80), data: txt(fp.data, 10) } : null,
    immagine: { stato: r.foto ? (im.stato === "tua" ? "tua" : "inserita") : im.stato === "da-verificare" ? "da-verificare" : "mancante", url: im.url || "", fonte: txt(im.fonte, 400) }, foto: r.foto || null,
    gruppoMagg: slug(r.gruppoMagg || ""), fiducia: ["alta", "media", "bassa"].includes(r.fiducia) ? r.fiducia : "media",
    avvisi: (Array.isArray(r.avvisi) ? r.avvisi : []).map((a) => txt(a, 240)).filter(Boolean).slice(0, 10), nota: txt(r.nota, 400), daCercare: !!r.daCercare, stato: "bozza",
  };
}
export function proposteDaRicerca(json) {
  const out = { proposte: [], errori: [], data: json?.data || "" };
  (Array.isArray(json?.proposte) ? json.proposte : []).forEach((x, i) => { try { out.proposte.push(validaProposta(x)); } catch (e) { out.errori.push({ indice: i + 1, nome: x?.nome || "", msg: e.message }); } });
  return out;
}
export const normalizzaNome = (s) => piano(s);
