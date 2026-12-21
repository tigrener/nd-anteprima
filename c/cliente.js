// Pagina del cliente. Solo lettura dei propri dati: i punti si modificano SOLO dall'iPad della giostra.
import CONFIG from "./config.js";
import qrcode from "../src/vendor/qrcode.mjs";
import { couponUrl } from "../src/link.js";
const CFG = window.__ND_CFG || CONFIG; // window.__ND_CFG: solo per le prove automatiche
const FS = () => `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(CFG.projectId)}/databases/(default)/documents`;
const KEY = () => encodeURIComponent(CFG.apiKey);
const LS = localStorage, app = document.getElementById("app");

// ---------- utilità ----------
const h = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v); } for (const x of kids.flat()) e.append(x instanceof Node ? x : document.createTextNode(String(x))); return e; };
const show = (...nodes) => { app.replaceChildren(...nodes); window.scrollTo(0, 0); };
const fmt = (n) => String(Math.trunc(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const ora = (ts) => new Date(ts).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" });
const json = (s) => { try { return JSON.parse(s); } catch { return null; } };
const norm = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export async function voucherKey(codice) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(norm(codice))); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join(""); }
class Errore extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const MSG = { rete: "Non c'è connessione a Internet. Riprova tra poco.", quota: "Il servizio è momentaneamente non disponibile. Riprova più tardi.", permesso: "Non hai il permesso di vedere questa pagina. Prova a entrare di nuovo.", altro: "Qualcosa non ha funzionato. Riprova tra poco." };
const msg = (e) => MSG[e?.code] || MSG.altro;

// ---------- valori Firestore ----------
const enc = (v) => typeof v === "string" ? { stringValue: v } : typeof v === "boolean" ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) } : { nullValue: null };
const dec = (v) => { if (!v) return null; if ("stringValue" in v) return v.stringValue; if ("integerValue" in v) return Number(v.integerValue); if ("booleanValue" in v) return v.booleanValue; if ("arrayValue" in v) return (v.arrayValue.values || []).map(dec); if ("mapValue" in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])); return null; };
const docOut = (d) => Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, dec(x)]));
async function call(url, init = {}) {
  let r; const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 15000);
  try { r = await fetch(url, { ...init, signal: ac.signal }); } catch { throw new Errore("rete"); } finally { clearTimeout(t); }
  if (r.ok) return r;
  if (r.status === 429) throw new Errore("quota");
  if (r.status === 401 || r.status === 403) throw new Errore("permesso");
  throw new Errore(r.status === 404 ? "nontrovato" : r.status === 409 ? "esiste" : "altro");
}

// ---------- sessione (solo nel telefono del cliente) ----------
const sess = () => json(LS.getItem("nd_c_sess"));
const setSess = (s) => s ? LS.setItem("nd_c_sess", JSON.stringify(s)) : LS.removeItem("nd_c_sess");
async function token() {
  const s = sess(); if (!s) return null;
  if (Date.now() < s.exp) return s.idToken;
  const r = await call(`https://securetoken.googleapis.com/v1/token?key=${KEY()}`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(s.refreshToken)}` });
  const j = await r.json(); const n = { ...s, idToken: j.id_token, refreshToken: j.refresh_token || s.refreshToken, exp: Date.now() + (Number(j.expires_in || 3600) - 60) * 1000 }; setSess(n); return n.idToken;
}
const headers = async () => ({ Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" });
async function getDoc(path, auth = true) { try { const r = await call(`${FS()}/${path}${auth ? "" : "?key=" + KEY()}`, auth ? { headers: await headers() } : {}); return docOut(await r.json()); } catch (e) { if (e.code === "nontrovato") return null; throw e; } }
async function listDocs(col) { const r = await call(`${FS()}/${col}?pageSize=300`, { headers: await headers() }); const j = await r.json(); return (j.documents || []).map((d) => ({ id: d.name.split("/").pop(), ...docOut(d) })); }
const toFields = (o) => JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)])) });
async function putDoc(path, o) { await call(`${FS()}/${path}`, { method: "PATCH", headers: await headers(), body: toFields(o) }); }
async function createDoc(col, id, o) { await call(`${FS()}/${col}?documentId=${encodeURIComponent(id)}`, { method: "POST", headers: await headers(), body: toFields(o) }); }
async function delDoc(path) { await call(`${FS()}/${path}`, { method: "DELETE", headers: await headers() }); }

// ---------- testi ----------
const STATO = { disponibile: ["Valido", "v"], utilizzato: ["Già utilizzato", "u"], annullato: ["Annullato", "x"], scaduto: ["Scaduto", "x"] };
const DISP = { disponibile: "Disponibile", ultimi: "Ultimi pezzi", esaurito: "Esaurito" };
const tag = (st) => { const [t, c] = STATO[st] || [st, ""]; return h("span", { class: "tag " + c }, t); };
function riparti() { setSess(null); for (const k of ["nd_c_pend", "nd_c_key"]) LS.removeItem(k); location.href = location.pathname + location.hash; }
// errore normale: messaggio. Errore di permesso: spesso l'accesso salvato non vale più (conto cancellato): serve un modo per ripartire
const errBox = (e) => (e?.code === "permesso" ? h("div", {}, h("div", { class: "err", role: "alert" }, msg(e)), h("button", { class: "sec", onclick: riparti }, "Esci e riprova")) : h("div", { class: "err", role: "alert" }, msg(e)));

// ---------- schermate ----------
function nonAttivo() { show(h("div", { class: "card" }, h("h1", {}, "Servizio non ancora attivo"), h("p", {}, "L'area clienti sarà disponibile a breve. Intanto, vieni a trovarci in giostra!"))); }

async function vBuono(code) {
  show(h("p", {}, "Controllo il buono…"));
  let key, b; try { key = await voucherKey(code); b = await getDoc(`buoni/${key}`, false); } catch (e) { return show(errBox(e), h("button", { onclick: () => vBuono(code) }, "Riprova")); }
  const kids = [];
  if (!b) kids.push(h("div", { class: "card" }, h("h1", {}, "Buono non riconosciuto"), h("p", {}, "Controlla di aver inquadrato il QR giusto. Se il problema resta, chiedi aiuto in giostra.")));
  else {
    kids.push(h("div", { class: "card" }, h("h1", {}, "Il tuo buono"), h("div", { class: "punti" }, `${fmt(b.punti)} punti`), h("p", {}, tag(b.stato)),
      b.stato === "disponibile" ? h("p", { class: "mut" }, "Per usarlo, portalo in giostra: i premi si ritirano sempre di persona.") : h("p", { class: "mut" }, "Questo buono non si può più usare.")));
  }
  const s = sess();
  if (b && s) kids.push(h("div", { class: "card" }, h("h2", {}, "Collega questo buono al tuo conto"), h("button", { onclick: () => collega(key) }, "Collega al mio conto")));
  else if (b) kids.push(h("div", { class: "card" }, h("h2", {}, "Diventa nostro cliente"), h("p", {}, "Iscriviti gratis: vedrai punti, buoni e premi sempre sul tuo telefono."), h("button", { onclick: () => vIscrizione(key) }, "Iscriviti")));
  if (!s) kids.push(h("button", { class: "sec", onclick: () => vEntra() }, "Ho già un conto: entra"));
  show(...kids);
}

function vIscrizione(key, nome = "", email = "") {
  const f = h("form", { class: "card", novalidate: "" }, h("h1", {}, "Iscriviti"),
    h("label", { for: "n" }, "Il tuo nome"), h("input", { id: "n", type: "text", autocomplete: "name", value: nome }),
    h("label", { for: "e" }, "La tua email"), h("input", { id: "e", type: "email", autocomplete: "email", inputmode: "email", value: email }),
    h("label", { class: "chk" }, h("input", { id: "c1", type: "checkbox" }), h("span", {}, "Accetto di creare il mio conto e che i miei dati (nome ed email) siano trattati come spiegato nell'", h("a", { href: "privacy.html" }, "informativa"), ". (Obbligatorio)")),
    h("label", { class: "chk" }, h("input", { id: "c2", type: "checkbox" }), h("span", {}, "Voglio ricevere via email offerte e coupon. (Facoltativo: puoi dire no e usare lo stesso il conto)")),
    h("div", { id: "m" }), h("button", { type: "submit" }, "Invia il link di conferma"));
  f.addEventListener("submit", async (ev) => {
    ev.preventDefault(); const m = f.querySelector("#m"), n = f.querySelector("#n").value.trim(), e = f.querySelector("#e").value.trim();
    const bad = (t) => { m.replaceChildren(h("div", { class: "err", role: "alert" }, t)); };
    if (!n) return bad("Scrivi il tuo nome."); if (!/^\S+@\S+\.\S+$/.test(e)) return bad("Controlla l'email: sembra incompleta.");
    if (!f.querySelector("#c1").checked) return bad("Per creare il conto serve la spunta obbligatoria.");
    const pend = { nome: n, email: e, consensoOfferte: f.querySelector("#c2").checked, key };
    try { await inviaLink(e, key); LS.setItem("nd_c_pend", JSON.stringify(pend)); LS.setItem("nd_c_email", e); show(h("div", { class: "card" }, h("h1", {}, "Controlla la tua email"), h("p", {}, `Ti abbiamo scritto a ${e}. Apri il messaggio e tocca il link: tornerai qui con il conto pronto.`), h("p", { class: "mut" }, "Non lo vedi? Guarda anche in Spam o Posta indesiderata."))); }
    catch (er) { m.replaceChildren(errBox(er)); }
  });
  show(f);
}
function vEntra() {
  const f = h("form", { class: "card", novalidate: "" }, h("h1", {}, "Entra nel tuo conto"), h("p", { class: "mut" }, "Niente password: ti mandiamo un link via email."),
    h("label", { for: "e" }, "La tua email"), h("input", { id: "e", type: "email", autocomplete: "email", inputmode: "email", value: LS.getItem("nd_c_email") || "" }), h("div", { id: "m" }), h("button", { type: "submit" }, "Invia il link"));
  f.addEventListener("submit", async (ev) => { ev.preventDefault(); const e = f.querySelector("#e").value.trim(), m = f.querySelector("#m");
    if (!/^\S+@\S+\.\S+$/.test(e)) return m.replaceChildren(h("div", { class: "err", role: "alert" }, "Controlla l'email: sembra incompleta."));
    try { await inviaLink(e, ""); LS.setItem("nd_c_email", e); show(h("div", { class: "card" }, h("h1", {}, "Controlla la tua email"), h("p", {}, "Apri il messaggio e tocca il link per entrare."))); } catch (er) { m.replaceChildren(errBox(er)); } });
  show(f);
}
async function inviaLink(email, key) {
  const url = location.origin + location.pathname + (key ? `?b=${key}` : "");
  await call(`https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${KEY()}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestType: "EMAIL_SIGNIN", email, continueUrl: url, canHandleCodeInApp: true }) });
}

async function rientro(oob, key) {
  const email = LS.getItem("nd_c_email");
  if (!email) { // link aperto su un telefono diverso: chiedo di riscrivere l'email
    const f = h("form", { class: "card", novalidate: "" }, h("h1", {}, "Conferma la tua email"), h("p", {}, "Per sicurezza, riscrivi l'email con cui ti sei iscritto."), h("label", { for: "e" }, "La tua email"), h("input", { id: "e", type: "email", inputmode: "email" }), h("div", { id: "m" }), h("button", { type: "submit" }, "Conferma"));
    f.addEventListener("submit", (ev) => { ev.preventDefault(); const e = f.querySelector("#e").value.trim(); if (!/^\S+@\S+\.\S+$/.test(e)) return f.querySelector("#m").replaceChildren(h("div", { class: "err", role: "alert" }, "Controlla l'email.")); LS.setItem("nd_c_email", e); rientro(oob, key); });
    return show(f);
  }
  show(h("p", {}, "Ti sto facendo entrare…"));
  try {
    const r = await call(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithEmailLink?key=${KEY()}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, oobCode: oob }) });
    const j = await r.json(); setSess({ uid: j.localId, email: j.email || email, idToken: j.idToken, refreshToken: j.refreshToken, exp: Date.now() + (Number(j.expiresIn || 3600) - 60) * 1000 });
  } catch (e) { LS.removeItem("nd_c_email"); return show(errBox(e), h("p", {}, "Il link potrebbe essere scaduto o già usato. Chiedine uno nuovo."), h("button", { onclick: () => vEntra() }, "Nuovo link")); }
  history.replaceState(null, "", location.pathname); // tolgo il codice dall'indirizzo
  const pend = json(LS.getItem("nd_c_pend")); const s = sess();
  try {
    const prof = await getDoc(`profili/${s.uid}`);
    if (!prof) {
      if (!pend) return vIscrizione(key || "", "", email);
      await putDoc(`profili/${s.uid}`, { nome: pend.nome, email: pend.email, consensoConto: true, consensoOfferte: pend.consensoOfferte, ts: Date.now() });
    }
    const k = pend?.key || key; if (k) await collega(k, pend || prof, true);
    LS.removeItem("nd_c_pend"); vConto();
  } catch (e) { show(errBox(e), h("button", { onclick: () => location.reload() }, "Riprova")); }
}
async function collega(key, dati, silenzioso) {
  LS.setItem("nd_c_key", key); // ricordo quale buono ho chiesto di collegare (per mostrare un eventuale rifiuto)
  const s = sess(); const prof = dati || (await getDoc(`profili/${s.uid}`));
  try { await createDoc("richieste", key, { uid: s.uid, nome: prof?.nome || "", email: prof?.email || s.email, consensoOfferte: !!prof?.consensoOfferte, ts: Date.now() }); }
  catch (e) { if (e.code !== "esiste") { if (silenzioso) throw e; return show(errBox(e)); } }
  if (!silenzioso) vConto();
}

async function vConto() {
  const s = sess(); if (!s) return vEntra();
  show(h("p", {}, "Carico il tuo conto…"));
  let m, cat, rif, prof;
  try { [m, cat, prof] = await Promise.all([getDoc(`membri/${s.uid}`), listDocs("catalogo"), getDoc(`profili/${s.uid}`)]); } catch (e) { return show(errBox(e), h("button", { onclick: () => vConto() }, "Riprova")); }
  const k = [];
  if (!m) {
    const ultimo = LS.getItem("nd_c_key"); if (ultimo) try { rif = await getDoc(`rifiutate/${ultimo}`); } catch { /* non importante */ }
    k.push(rif ? h("div", { class: "err", role: "alert" }, /già collegato/.test(rif.motivo || "") ? "Questo buono è già collegato a un altro conto. Chiedi aiuto in giostra." : "Non siamo riusciti a collegare questo buono al tuo conto. Chiedi aiuto in giostra.")
      : h("div", { class: "card" }, h("h1", {}, "Quasi fatto!"), h("p", {}, "Il tuo conto è creato. I punti compariranno qui appena il gestore della giostra li aggiorna (di solito entro pochi minuti, se ha Internet)."), h("button", { onclick: () => vConto() }, "Aggiorna")));
  } else {
    k.push(h("div", { class: "card" }, h("p", { class: "mut" }, `Ciao ${m.nome}`), h("div", { class: "punti" }, `${fmt(m.punti)} punti`), h("p", { class: "mut" }, `Ultimo aggiornamento dei punti: ${ora(m.aggiornato)}`)));
    k.push(h("div", { class: "card" }, h("h2", {}, "I tuoi buoni"), ...(m.buoni?.length ? m.buoni.map((b) => h("div", { class: "riga" }, h("span", {}, `${fmt(b.punti)} punti · ${ora(b.emesso)}`), tag(b.stato))) : [h("p", { class: "mut" }, "Non hai ancora buoni.")])));
  }
  if (m && prof) k.push(await cardOfferte(s.uid, prof));
  const prem = cat.sort((a, b) => a.punti - b.punti || a.nome.localeCompare(b.nome));
  k.push(h("div", { class: "card" }, h("h2", {}, "Catalogo premi"), ...(prem.length ? prem.map((p) => h("div", { class: "riga" }, h("span", {}, p.nome, h("br"), h("span", { class: "mut" }, `${fmt(p.punti)} punti`)), h("span", { class: "tag " + (p.disp === "esaurito" ? "x" : p.disp === "ultimi" ? "u" : "v") }, DISP[p.disp] || ""))) : [h("p", { class: "mut" }, "Il catalogo arriverà presto.")]), h("p", { class: "mut" }, "I premi si ritirano di persona in giostra.")));
  k.push(h("button", { class: "sec", onclick: () => { setSess(null); LS.removeItem("nd_c_pend"); vEntra(); } }, "Esci"));
  k.push(h("button", { class: "bad", onclick: () => cancella() }, "Cancella il mio conto"));
  show(...k);
}
// ---------- coupon (solo per chi ha dato il consenso alle offerte) ----------
function qrCoupon(id, uid) {
  const q = qrcode(0, "M"); q.addData(couponUrl(id, uid, new URL("../", location.href).href)); q.make();
  const d = h("div", { class: "qrc", role: "img", "aria-label": "QR del coupon da mostrare in giostra" }); d.innerHTML = q.createSvgTag(4, 4); return d; // SVG generato qui, senza testi dell'utente
}
async function setOfferte(prof, on) {
  const s = sess();
  try { await putDoc(`profili/${s.uid}`, { nome: prof.nome, email: prof.email, consensoConto: true, consensoOfferte: on, ts: Date.now() }); vConto(); }
  catch (e) { show(errBox(e), h("button", { onclick: () => vConto() }, "Indietro")); }
}
async function cardOfferte(uid, prof) {
  if (!prof.consensoOfferte) return h("div", { class: "card" }, h("h2", {}, "Offerte non attive"), h("p", { class: "mut" }, "Se vuoi ricevere coupon e offerte, attivale quando vuoi. Puoi cambiare idea in ogni momento."), h("button", { onclick: () => setOfferte(prof, true) }, "Attiva le offerte"));
  let lista;
  try {
    const ora0 = Date.now(), tutti = (await listDocs("coupon")).filter((c) => c.attivo && (!c.da || ora0 >= c.da) && (!c.a || ora0 <= c.a));
    lista = await Promise.all(tutti.map(async (c) => ({ ...c, usato: !!(await getDoc(`usi/${c.id}_${uid}`)) })));
  } catch (e) { return h("div", { class: "card" }, h("h2", {}, "I tuoi coupon"), h("p", { class: "mut" }, msg(e))); }
  const righe = lista.length ? lista.map((c) => h("div", { class: "riga", style: "display:block" },
    h("div", { class: "riga", style: "border:0;padding:0" }, h("b", {}, c.titolo), c.usato ? h("span", { class: "tag u" }, "Già usato") : h("span", { class: "tag v" }, "Valido")),
    h("p", {}, c.testo), h("p", { class: "mut" }, c.a ? `Valido fino al ${new Date(c.a).toLocaleDateString("it-IT")}` : ""),
    c.usato ? "" : h("div", {}, qrCoupon(c.id, uid), h("p", { class: "mut" }, "Mostra questo QR in giostra: il coupon si usa una sola volta.")))) : [h("p", { class: "mut" }, "Al momento non ci sono coupon attivi. Torna a trovarci!")];
  return h("div", { class: "card" }, h("h2", {}, "I tuoi coupon"), ...righe, h("button", { class: "sec", onclick: () => setOfferte(prof, false) }, "Non voglio più ricevere offerte"));
}
/** toglie dall'elenco di accesso di Firebase l'utente stesso (con la sua email): senza questo l'email resterebbe là anche dopo "Cancella il mio conto" */
async function eliminaAccesso() { await call(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${KEY()}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: await token() }) }); }
function cancella() {
  show(h("div", { class: "card" }, h("h1", {}, "Cancellare il conto?"), h("p", {}, "Cancelliamo il tuo nome, la tua email e i tuoi consensi. Il tuo storico nella giostra resta senza i tuoi dati personali."),
    h("button", { class: "bad", onclick: async () => { const s = sess(); try { await createDoc("cancellazioni", s.uid, { uid: s.uid, ts: Date.now() }); await delDoc(`profili/${s.uid}`); } catch (e) { if (e.code !== "esiste") return show(errBox(e), h("button", { onclick: () => vConto() }, "Indietro")); }
      try { await eliminaAccesso(); } catch { /* i dati sono già cancellati: l'accesso resta da togliere a mano dalla console (vedi docs/PRIVACY-PER-CONSULENTE.md) */ } setSess(null); LS.removeItem("nd_c_pend"); LS.removeItem("nd_c_email"); show(h("div", { class: "ok" }, "Fatto: abbiamo preso in carico la cancellazione del tuo conto.")); } }, "Sì, cancella"),
    h("button", { class: "sec", onclick: () => vConto() }, "No, torna indietro")));
}

// ---------- avvio ----------
(async function avvia() {
  if (!CFG.projectId || CFG.projectId === "DA-COMPILARE") return nonAttivo();
  const q = new URLSearchParams(location.search), hash = new URLSearchParams(location.hash.slice(1));
  if (q.get("oobCode")) return rientro(q.get("oobCode"), q.get("b") || "");
  if (hash.get("b")) return vBuono(decodeURIComponent(hash.get("b")));
  return sess() ? vConto() : vEntra();
})();
