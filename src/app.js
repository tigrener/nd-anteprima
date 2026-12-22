import { calcolaPunti, scenariMagg, analizzaBozze, proposteDaRicerca, similarita } from "./assistente.js";
import { ANTEPRIMA, NS } from "./ambiente.js";
import { Gestionale, AppError, BANDS, parsePrizeLines } from "./core.js";
import { IdbDb } from "./db.js";
import { AutoBackup, IdbSnapStore } from "./backup.js";
import qrcode from "./vendor/qrcode.mjs";
import { voucherUrl as vUrl, parseVoucherCode, parseCoupon } from "./link.js";
import { inLettere } from "./lettere.js";
import { Online } from "./online.js";
import { ic } from "./icone.js";

const g = new Gestionale(new IdbDb(NS + "nd-gestionale"));
const ov = (k, d) => Number(localStorage.getItem(k) || d); // (nd_*_ms: solo per i test automatici)
const ab = new AutoBackup(g, { storage: localStorage, snaps: new IdbSnapStore(NS + "nd-gestionale-copie"), debounceMs: ov("nd_debounce_ms", 20000), minSnap: ov("nd_minsnap_ms", 600000), minCloud: ov("nd_mincloud_ms", 120000) });
// più finestre sullo stesso iPad (Safari + icona Home): avviso reciproco quando una cambia i dati
const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(NS + "nd-gestionale") : null;
g.onChange = () => { online.touch(); ab.markChange(); bc?.postMessage("cambiato"); }; // ogni modifica → backup automatico dopo una pausa + avviso alle altre finestre
if (bc) bc.onmessage = () => g.refresh().then(() => { if (!S.recovery && !(S.view === "scan" && !S.p.res)) render(); }).catch(() => {});
const $app = document.getElementById("app");
const S = { view: "home", p: {}, pin: "", loginUser: null, recovery: null, err: "", q: "", cat: { q: "", band: "tutti", stato: "tutti", archived: false }, sheet: null, deliver: null, dlist: [], inv: { f: "tutti", tipo: "" }, ass: { tab: "bozze", cat: "tutti", stato: "bozza", lista: null }, snaps: [], persisted: null };
const online = new Online(g); window.__online = online;
window.__g = g; // per i test automatici

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => String(Math.trunc(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, "."); // 3.000 sempre, anche sotto 10.000
const dt = (ts) => new Date(ts).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" });
const qrSvg = (text) => { const q = qrcode(0, "M"); q.addData(text); q.make(); const n = q.getModuleCount(); let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 3},${r + 3}h1v1h-1z`;
  return `<svg class="qr" viewBox="0 0 ${n + 6} ${n + 6}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`; };
const erroriRecenti = () => { try { return JSON.parse(localStorage.getItem("nd_errori") || "[]"); } catch { return []; } };
const voucherUrl = (c) => vUrl(c, location.href);
const ago = (ts) => { if (!ts) return "mai"; const m = Math.round((Date.now() - ts) / 60000); return m < 2 ? "adesso" : m < 60 ? `${m} minuti fa` : m < 1440 ? `${Math.round(m / 60)} ore fa` : `${Math.round(m / 1440)} giorni fa`; };
function bkBanner() {
  const st = ab.status(), age = ab.safeAge();
  const where = st.cloud ? "su Drive" : "in un file";
  if (age > 86400000 && g.data.ledger.length > 0) return `<div class="err" style="margin:0 0 14px"><div class="row"><div>${ic("alert")} <b>Nessun backup al sicuro${age === Infinity ? "" : " da " + ago(Date.now() - age).replace(" fa", "")}.</b> Se l'iPad si rompe, perdi tutto.${st.cloudError ? `<br><small>Drive: ${esc(st.cloudError)}</small>` : ""}</div><span class="sp"></span>${g.user.ruolo === "admin" ? `<button class="btn" data-act="${st.cloud ? "cloudnow" : "backup"}" style="background:#fff;color:#300">${st.cloud ? "Salva ora" : "Salva ora"}</button>` : `<span>Avvisa l'amministratore</span>`}</div></div>`;
  return `<div class="card sub" style="margin:0 0 14px;padding:10px 14px"><span class="mut">${ic("check")} Ultimo backup al sicuro ${where}: ${ago(Math.max(st.lastFile, st.lastCloud))}${st.pendingCloud && st.cloud ? " · modifiche in attesa di internet" : ""}</span></div>`;
}
let idCampo = 0;
/** collega ogni etichetta al suo campo (serve ai lettori vocali come VoiceOver) */
function collegaEtichette(root) { root.querySelectorAll("label").forEach((l) => { const el = l.nextElementSibling; if (el && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !l.htmlFor) { if (!el.id) el.id = "campo" + ++idCampo; l.htmlFor = el.id; } }); }
const go = (view, p = {}) => { if (view === "impostazioni") { ab.listSnaps().then((l) => { S.snaps = l; if (S.view === "impostazioni") render(); }).catch(() => {}); navigator.storage?.persisted?.().then((v) => { S.persisted = v; if (S.view === "impostazioni") render(); }); } stopScan(); S.sheet = null; if (view !== "catalogo") { S.deliver = null; S.dlist = []; } S.view = view; S.p = p; S.err = ""; render(); window.scrollTo(0, 0); };
function toast(msg, bad) { const t = document.getElementById("toast"); t.textContent = msg; t.className = "show" + (bad ? " bad" : ""); clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = ""), 2600); }
/** esegue un'azione: ritorna il risultato, oppure `true` se è riuscita senza risultato, oppure `undefined` se c'è stato un errore (già mostrato) */
async function run(fn) { try { const r = await fn(); return r === undefined ? true : r; } catch (e) { if (e instanceof AppError) toast(e.message, true); else { console.error(e); toast("Errore: " + e.message, true); } return undefined; } }

/** finestra con campi; ritorna i valori oppure null se annullata */
async function readPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("Non riesco a leggere questa foto")); i.src = url; });
    const sc = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight)); const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * sc); c.height = Math.round(img.naturalHeight * sc);
    const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.8);
  } finally { URL.revokeObjectURL(url); }
}
/** finestra con campi (testo, numero, menu, testo lungo, foto); ritorna i valori oppure null se annullata */
/** Assegnazione punti: totale grande, pulsanti rapidi che SI SOMMANO al totale, tastierino per scrivere a mano, correzione e azzeramento. Stessi dati di prima: punti, buoni omaggio, nota. */
function askPunti(titolo, chi) {
  return new Promise((res) => {
    const m = document.createElement("div"); m.className = "modal"; const RAPIDI = [100, 200, 500, 1000, 5000, 10000];
    m.innerHTML = `<div><h2>${esc(titolo)}</h2>${chi ? `<p class="mut">${esc(chi)}</p>` : ""}<div class="kpwrap">
      <div class="total"><small>Totale punti</small><input name="punti" inputmode="none" autocomplete="off" aria-label="Totale punti" placeholder="0"></div>
      <div class="quick">${RAPIDI.map((n) => `<button class="btn" data-q="${n}">+ ${fmt(n)}</button>`).join("")}</div>
      <div class="kpbox"><div class="seg" role="group" aria-label="Dove scrive il tastierino"><button class="on" data-t="punti" aria-pressed="true">Punti</button><button data-t="fish" aria-pressed="false">Buoni gialli</button></div><div class="kp">${[7, 8, 9, 4, 5, 6, 1, 2, 3].map((n) => `<button class="btn" data-k="${n}">${n}</button>`).join("")}<button class="btn" data-k="C" aria-label="Azzera il campo scelto">C</button><button class="btn" data-k="0">0</button><button class="btn" data-k="B" aria-label="Cancella l'ultima cifra">${ic("backspace")}</button></div></div>
      <div class="kpextra"><label>Buoni omaggio (gialli) in questa giocata — interno</label><div class="stepper"><button class="btn" data-st="-1" aria-label="Un buono omaggio in meno">${ic("minus")}</button><input name="fish" inputmode="none" autocomplete="off" value="0" aria-label="Buoni omaggio"><button class="btn" data-st="1" aria-label="Un buono omaggio in più">${ic("plus")}</button></div>
      <label>Nota (facoltativa: es. sabato sera)</label><input name="nota" autocomplete="off"></div></div>
      <div class="row kpazioni"><button class="btn ghost" data-x="0">Annulla</button><button class="btn" data-k="C">Azzera totale</button><span class="sp"></span><button class="btn pri" data-x="1" style="min-width:200px;min-height:60px;font-size:20px" disabled>${ic("check")} Conferma</button></div></div>`;
    document.body.appendChild(m); collegaEtichette(m);
    const tot = m.querySelector("[name=punti]"), fish = m.querySelector("[name=fish]"), ok = m.querySelector('[data-x="1"]'); let dove = "punti";
    const cifre = () => tot.value.replace(/\D/g, ""), mostra = (n) => { const v = String(n).replace(/\D/g, "").replace(/^0+/, "").slice(0, 9); tot.value = v ? fmt(v) : ""; ok.disabled = !v; };
    const nFish = () => String(fish.value).replace(/\D/g, "").replace(/^0+/, ""), mostraFish = (n) => { fish.value = String(n).replace(/\D/g, "").replace(/^0+/, "").slice(0, 3) || "0"; };
    const scegli = (d) => { dove = d; m.querySelectorAll("[data-t]").forEach((b) => { const on = b.dataset.t === d; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }); tot.classList.toggle("attivo", d === "punti"); fish.classList.toggle("attivo", d === "fish"); };
    tot.addEventListener("input", () => mostra(tot.value)); fish.addEventListener("input", () => mostraFish(fish.value));
    tot.addEventListener("focus", () => scegli("punti")); fish.addEventListener("focus", () => scegli("fish")); scegli("punti");
    m.onclick = (e) => {
      const b = e.target.closest("button"), x = b?.dataset.x;
      if (b?.dataset.t) return scegli(b.dataset.t);
      if (b?.dataset.q) { scegli("punti"); return mostra((Number(cifre()) || 0) + Number(b.dataset.q)); }
      if (b?.dataset.k) { const k = b.dataset.k; if (dove === "fish") return mostraFish(k === "C" ? "" : k === "B" ? nFish().slice(0, -1) : nFish() + k); return mostra(k === "C" ? "" : k === "B" ? cifre().slice(0, -1) : cifre() + k); }
      if (b?.dataset.st) { mostraFish((Number(nFish()) || 0) + Number(b.dataset.st) < 0 ? 0 : (Number(nFish()) || 0) + Number(b.dataset.st)); return; }
      if (x === undefined && e.target !== m) return;
      const out = x === "1" ? { punti: cifre(), fish: nFish() || "0", nota: m.querySelector("[name=nota]").value } : null;
      if (x === "1" && !cifre()) return; m.remove(); res(out);
    };
  });
}
function ask(title, fields, ok = "Conferma", note = "") {
  return new Promise((res) => {
    let foto = "";
    const m = document.createElement("div"); m.className = "modal";
    const fld = (f) => f.type === "select" ? `<select name="${f.name}">${f.options.map((o) => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join("")}</select>`
      : f.type === "textarea" ? `<textarea name="${f.name}" rows="${f.rows || 3}">${esc(f.value ?? "")}</textarea>`
      : f.type === "photo" ? `<input type="file" accept="image/*" data-photo>${f.value ? `<img class="ph" src="${f.value}" alt="">` : `<img class="ph" hidden alt="">`}`
      : `<input name="${f.name}" type="${f.type || "text"}" ${f.mode ? `inputmode="${f.mode}"` : ""} value="${esc(f.value ?? "")}" autocomplete="off">`;
    m.innerHTML = `<div><h2>${esc(title)}</h2>${note ? `<p class="mut">${esc(note)}</p>` : ""}${fields.map((f) => `<label>${esc(f.label)}</label>${fld(f)}`).join("")}
      <div class="row" style="margin-top:18px"><button class="btn ghost" data-x="0">Annulla</button><span class="sp"></span><button class="btn pri" data-x="1">${esc(ok)}</button></div></div>`;
    document.body.appendChild(m); collegaEtichette(m);
    m.querySelector("input:not([type=file]),select,textarea")?.focus();
    const pf = m.querySelector("[data-photo]");
    if (pf) pf.onchange = async () => { try { foto = await readPhoto(pf.files[0]); const im = m.querySelector(".ph"); im.src = foto; im.hidden = false; } catch (e) { toast(e.message, true); } };
    m.onclick = (e) => {
      const x = e.target.dataset?.x; if (x === undefined && e.target !== m) return;
      const out = x === "1" ? { ...Object.fromEntries([...m.querySelectorAll("input:not([type=file]),select,textarea")].map((i) => [i.name, i.value])), foto } : null;
      m.remove(); res(out);
    };
  });
}
const confirmBox = async (t, note, ok = "Sì, conferma") => !!(await ask(t, [], ok, note));

// ---------- schermate ----------
const top = (title, back = "home") => `${ANTEPRIMA ? `<div class="anteprima-nota">ANTEPRIMA: prova della nuova grafica, dati separati da quelli veri</div>` : ""}<div class="top">${back ? `<button class="btn sm ghost" data-go="${back}">‹ Indietro</button>` : ""}<div class="t">${esc(title)}</div><span class="who">${esc(g.user?.nome || "")}</span>${g.user ? `<button class="btn sm ghost" data-act="logout">Esci</button>` : ""}</div>`;
const err = () => (S.err ? `<div class="err">${esc(S.err)}</div>` : "");

function vRecovery() {
  return `<h1>${ic("key")} Codice di recupero</h1><div class="card"><p><b>Scrivilo su un foglio</b> e tienilo al sicuro (non solo nel telefono). Serve se dimentichi il PIN dell'amministratore.</p>
  <p class="code gold" style="text-align:center;font-size:30px;letter-spacing:2px;margin:18px 0">${esc(S.recovery.code)}</p>
  <p class="mut">${ic("alert")} <b>Non si può rivedere.</b> Se lo perdi e dimentichi il PIN, dovrai ripartire da un backup.</p>
  <p><button class="btn pri" style="width:100%;min-height:64px;font-size:20px" data-act="ackrec">${ic("check")} Ho scritto il codice</button></p></div>`;
}
function vSetup() {
  return `<h1>Benvenuto </h1><div class="card"><p>Prima volta: crea l'<b>amministratore</b> (tu). Poi potrai aggiungere gli altri: ognuno sceglierà il suo PIN.</p>
  <form data-form="setup"><label>Il tuo nome</label><input name="nome" value="Riki" autocomplete="off"><label>Scegli un PIN (4-8 numeri)</label><input name="pin" type="password" inputmode="numeric" autocomplete="off"><label>Ripeti il PIN</label><input name="pin2" type="password" inputmode="numeric" autocomplete="off">
  ${err()}<p><button class="btn pri" style="width:100%">Crea e inizia</button></p></form></div>
  <p style="text-align:center"><button class="btn ghost" data-act="restore">${ic("refresh")} Ho già un backup: ripristina</button></p>`;
}
function vLogin() {
  const users = g.data.users.filter((u) => u.attivo);
  if (!S.loginUser) return `<h1>${esc(g.settings.nomeAttivita)}</h1><p class="mut">Chi sei?</p><div class="users">${users.map((u) => `<button class="big" data-act="pickuser" data-id="${u.id}"><span class="ico">${ic("user")}</span><span class="bt"><b>${esc(u.nome)}</b><small>${!u.pinHash ? "Primo accesso: scegli il PIN" : u.ruolo === "admin" ? "Amministratore" : "Operatore"}</small></span></button>`).join("")}</div><p style="text-align:center;margin-top:26px"><button class="btn ghost" data-act="forgot">${ic("key")} Ho dimenticato il PIN</button></p>`;
  const u = users.find((x) => x.id === S.loginUser);
  return `<div class="top"><button class="btn sm ghost" data-act="pickuser" data-id="">‹ Cambia</button><div class="t">${esc(u?.nome)}</div></div><p class="dots">${"●".repeat(S.pin.length) || "&nbsp;"}</p>${err()}
  <div class="pin">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="btn" data-act="digit" data-d="${n}">${n}</button>`).join("")}<button class="btn" data-act="digit" data-d="C">C</button><button class="btn" data-act="digit" data-d="0">0</button><button class="btn pri" data-act="digit" data-d="OK">OK</button></div>`;
}
const notaOnline = () => { const n = online.note(); return n ? `<p class="mut" style="text-align:center">${esc(n)}</p>` : ""; };
function vHome() {
  const isA = g.user.ruolo === "admin";
  const aperti = g.data.riquadri.filter((r) => r.stato === "aperto").length;
  const disp = g.data.vouchers.filter((v) => v.kind === "premio" && g.voucherStatus(v) === "disponibile").length;
  const B = (v, icona, t, sub, cls = "", dis = false) => `<button class="big ${cls}" ${dis ? "disabled" : `data-go="${v}"`}><span class="ico">${ic(icona)}</span><span class="bt"><b>${t}</b><small>${sub}</small></span></button>`;
  return `${top(g.settings.nomeAttivita, "")}${bkBanner()}<div class="grid">
  ${B("nuovo", "plus", "Nuovo accumulo", "Aggiungi punti a un cliente", "pri")}
  ${B("scan", "camera", "Scansiona QR", "Buoni e coupon dei clienti", "pri")}
  ${B("convalida", "keyboard", "Scrivi il codice", "Se il QR non si legge")}
  ${B("clienti", "users", "Punti e buoni", `${aperti} riquadri aperti · ${disp} buoni disponibili`)}
  ${B("catalogo", "gift", "Catalogo premi", `${g.listPrizes().length} premi`)}
  ${B("inventario", "box", "Inventario", g.lowStock().length ? `${g.lowStock().length} da riordinare` : "Pezzi e movimenti")}
  ${B("storico", "clock", "Storico operazioni", "Tutto quello che è stato fatto")}
  ${B("guida", "help", "Guida", "Come si usa, passo passo")}
  ${isA ? B("assistente", "gift", "Assistente premi", `${g.assistente.proposte.filter((x) => x.stato === "bozza").length} bozze da controllare`) : ""}
  ${isA ? B("online", "globe", "Clienti online", online.configured ? online.line() : "Conto sul telefono dei clienti") : ""}
  ${isA ? B("impostazioni", "gear", "Impostazioni", "Utenti, backup, diagnostica") : ""}</div>${notaOnline()}`;
}
function vOnline() {
  const c = online.cfg, iscritti = g.data.customers.filter((x) => x.uid);
  const rich = online.status.richiesteNuove ? `<div class="card sub">⏳ ${online.status.richiesteNuove} nuova/e iscrizione/i in attesa: entra con il tuo PIN e tocca <b>Sincronizza ora</b>.</div>` : "";
  return `${top("Clienti online")}<div class="card"><h2>Stato</h2><p>${esc(online.line())}</p><p class="mut" style="font-size:14px">Il gestionale funziona sempre anche senza Internet: questo serve solo ai clienti per vedere punti e premi sul telefono.</p>
   ${online.configured ? `<button class="btn pri" data-act="onsync">${ic("refresh")} Sincronizza ora</button> <a class="btn ok" href="c/admin.html" target="_blank" rel="noopener">${ic("ticket")} Gestisci coupon</a>` : ""}</div>${rich}
  <div class="card"><h2>Clienti iscritti (${iscritti.length})</h2>${iscritti.length ? `<table>${iscritti.map((x) => `<tr><td><b>${esc(x.nome)}</b><br><span class="mut">${x.consensoOfferte ? "accetta le offerte" : "senza offerte"} · ${fmt(g.balance(x.id))} punti</span></td><td style="text-align:right"><button class="btn sm ghost" data-act="onforget" data-id="${x.id}">Rimuovi</button></td></tr>`).join("")}</table>` : `<p class="mut">Ancora nessun iscritto.</p>`}</div>
  <div class="card"><h2>Collegamento al servizio gratuito</h2><p class="mut">Come ottenere questi dati: <b>docs/FIDELIZZAZIONE.md</b>. Restano solo su questo iPad.</p>
   <form data-form="online"><label>Nome del progetto</label><input name="projectId" value="${esc(c.projectId)}" autocomplete="off" autocapitalize="off"><label>Chiave pubblica (apiKey)</label><input name="apiKey" value="${esc(c.apiKey)}" autocomplete="off" autocapitalize="off"><label>Email dell'operatore</label><input name="email" type="email" value="${esc(c.email)}" autocomplete="off" autocapitalize="off"><label>Password dell'operatore</label><input name="password" type="password" value="${esc(c.password)}" autocomplete="off">
   <div class="row" style="margin-top:12px"><button class="btn pri">Salva e prova il collegamento</button>${online.configured ? `<button type="button" class="btn ghost" data-act="onclear">Scollega</button>` : ""}</div></form></div>`;
}
function riqCard(r, canAdmin) {
  const v = r.voucherId ? g.data.vouchers.find((x) => x.id === r.voucherId) : null;
  const tag = { aperto: `<span class="tag ok">Aperto</span>`, convertito: `<span class="tag y">In buono</span>`, esaurito: `<span class="tag">Esaurito</span>` }[r.stato];
  return `<div class="card sub"><div class="row"><div><div class="pts">${fmt(r.residuo)} <small class="eur">su ${fmt(r.iniziale)}</small></div><div class="mut">${dt(r.creato)}${r.nota ? " · " + esc(r.nota) : ""}</div></div><span class="sp"></span>${r.fish ? `<span class="tag y gr">${ic("gift")} ${r.fish} buoni omaggio</span>` : ""}${tag}</div>
  ${v ? `<p>Buono <b>${esc(v.codice)}</b> — ${statusTag(v)}</p>` : ""}
  <div class="row">${r.stato === "aperto" ? `<button class="btn ok" data-act="emetti" data-id="${r.id}">${ic("ticket")} Emetti buono</button><button class="btn" data-act="sottrai" data-id="${r.id}">${ic("minus")} Sottrai punti</button>${canAdmin ? `<button class="btn ghost" data-act="correggi" data-id="${r.id}">${ic("edit")} Correggi</button>` : ""}` : ""}${canAdmin ? `<button class="btn ghost" data-act="setfish" data-id="${r.id}">${ic("gift")} Correggi omaggi</button>` : ""}
  ${v ? `<button class="btn" data-go="buono" data-id="${v.id}">Apri buono</button>` : ""}<button class="btn ghost" data-go="storico" data-rid="${r.id}">Storico</button></div></div>`;
}
const statusTag = (v) => { const s = g.voucherStatus(v); return `<span class="tag ${s === "disponibile" ? "ok" : s === "utilizzato" ? "" : "bad"}">${s[0].toUpperCase() + s.slice(1)}</span>`; };

function vClienti() {
  const list = g.searchCustomers(S.q);
  const occ = g.data.riquadri.filter((r) => !r.customerId && r.stato === "aperto");
  return `${top("Punti e buoni")}<div class="row"><input id="q" placeholder="Cerca cliente…" value="${esc(S.q)}" style="flex:1"><button class="btn pri" data-act="newcust">${ic("plus")} Nuovo cliente</button></div>
  <div class="card"><div class="row"><div><h3>Clienti occasionali (senza nome)</h3><span class="mut">${occ.length} riquadri aperti</span></div><span class="sp"></span><div class="pts">${fmt(g.balance(null))}</div><button class="btn" data-go="cliente" data-id="">Apri</button></div></div>
  ${list.map((c) => `<div class="card"><div class="row"><div><h3>${esc(c.nome)}</h3><span class="mut">${esc(c.telefono)}</span></div><span class="sp"></span><div class="pts">${fmt(g.balance(c.id))}</div><button class="btn" data-go="cliente" data-id="${c.id}">Apri</button></div></div>`).join("") || `<p class="mut">Nessun cliente trovato.</p>`}`;
}
function vCliente() {
  const id = S.p.id || null, c = id ? g.data.customers.find((x) => x.id === id) : null;
  const rs = g.data.riquadri.filter((r) => (r.customerId ?? null) === id).sort((a, b) => b.creato - a.creato);
  return `${top(c ? c.nome : "Clienti occasionali", "clienti")}<div class="card"><div class="row"><div><div class="pts">${fmt(g.balance(id))} punti</div><div class="eur">somma dei riquadri aperti</div>${g.fishTotal(id) ? `<div style="margin-top:8px"><span class="tag y gr">${ic("gift")} ${g.fishTotal(id)} buoni omaggio in totale</span></div>${g.user.ruolo === "admin" && id ? `<div class="eur">spesa stimata ${g.spesaCliente(id).toLocaleString("it-IT")} €</div>` : ""}` : ""}</div><span class="sp"></span><button class="btn pri" data-act="addriq" data-id="${id || ""}">${ic("plus")} Nuovo accumulo</button></div>${c ? `<div class="row" style="margin-top:10px"><button class="btn sm ghost" data-act="editcust" data-id="${c.id}">${ic("edit")} Modifica cliente</button>${g.user.ruolo === "admin" ? `<button class="btn sm ghost" data-act="archivecust" data-id="${c.id}">${ic("folder")} Archivia</button>` : ""}</div>` : ""}</div>
  <h2>Riquadri (ogni accumulo è separato)</h2>${rs.map((r) => riqCard(r, g.user.ruolo === "admin")).join("") || `<p class="mut">Ancora nessun accumulo.</p>`}`;
}
function vNuovo() {
  const list = g.searchCustomers(S.q);
  return `${top("Nuovo accumulo")}<p class="mut">Per chi sono i punti?</p><button class="big pri" style="width:100%;min-height:90px;grid-column:auto" data-act="addriq" data-id=""><span class="bt"><b>Cliente occasionale</b><small>Senza nome, nessuna registrazione</small></span></button>
  <h2>Oppure un cliente registrato</h2><div class="row"><input id="q" placeholder="Cerca…" value="${esc(S.q)}" style="flex:1"><button class="btn" data-act="newcust">${ic("plus")} Nuovo</button></div>
  ${list.map((c) => `<div class="card"><div class="row"><b>${esc(c.nome)}</b><span class="sp"></span><span class="pts" style="font-size:24px">${fmt(g.balance(c.id))}</span><button class="btn pri" data-act="addriq" data-id="${c.id}">Aggiungi punti</button></div></div>`).join("")}`;
}
function vBuono() {
  const v = g.data.vouchers.find((x) => x.id === S.p.id); if (!v) return top("Buono") + "<p>Buono non trovato.</p>";
  const canCancel = g.user.ruolo === "admin" && v.stato === "disponibile";
  return `${top("Buono premio", "clienti")}<div class="card" style="text-align:center"><div class="eur">${esc(g.settings.nomeAttivita)}</div><div class="pts" style="font-size:56px">${fmt(v.punti)} punti</div>
  <div class="qrbox">${qrSvg(voucherUrl(v.codice))}</div><p class="code">${esc(v.codice)}</p><p>${statusTag(v)}</p><p class="mut">Emesso: ${dt(v.emesso)}${v.scade ? " · Scade: " + dt(v.scade) : ""}${v.usato ? `<br>Utilizzato: ${dt(v.usato)} (${esc(v.usatoDa)})` : ""}${v.motivo ? `<br>${esc(v.motivo)}` : ""}</p>
  <div class="row" style="justify-content:center"><button class="btn pri" data-act="print">${ic("print")} Stampa / PDF</button>${v.stato === "disponibile" ? `<button class="btn ok" data-act="redeem" data-code="${esc(v.codice)}">${ic("check")} Convalida ora</button>` : ""}${canCancel ? `<button class="btn bad" data-act="cancelv" data-id="${v.id}">Annulla buono</button>` : ""}</div>
  <p class="mut" style="font-size:14px">Con la stampante Brother (nastro da 62 mm) scegli “Brother QL” in Impostazioni → Stampante del buono. Nella finestra di stampa dell’iPad scegli la stampante e la misura 62 mm.</p></div>
  <div class="tk" data-stampa="${esc(g.settings.stampante || "normale")}"><div class="ticket"><div class="tf">
   <div class="tl"><img src="assets/logo-termica.png" alt=""></div>
   <div class="tm"><div class="tn">NIGHT AND DAY</div><div class="ts">di Berto e Riki Claudi</div>${g.settings.emailBuono ? `<div class="te">${esc(g.settings.emailBuono)}</div>` : ""}
    <div class="tbox"><span class="tv">${fmt(v.punti)}</span><span class="tpl">PUNTI</span></div><div class="tbox tw">${esc(inLettere(v.punti))}</div></div>
   <div class="tr">${qrSvg(voucherUrl(v.codice))}<div class="c">${esc(v.codice)}</div></div></div>
   <div class="tx"><div>${esc(g.settings.testoBuono || "")}${v.scade ? " · Scade " + dt(v.scade) : ""}</div><div class="ti">${esc(g.settings.testoInvito)}</div></div></div></div></div>`;
}

// ---------- ASSISTENTE PREMI (solo amministratore): proposte in BOZZA, nulla va nel catalogo senza la tua approvazione ----------
const EURO = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const GRUPPI = { "iphone-ricondizionato": "iPhone ricondizionati", "premio-speciale": "Premi speciali di maggior valore" };
const IDEE = ["Peluche gigante", "Cuffie bluetooth", "Smartwatch economico", "Proiettore portatile mini", "Frullatore portatile", "Mini frigo da scrivania", "Lampada LED da comodino", "Cassa bluetooth da doccia", "Gioco da tavolo", "Kit trucchi"];
const linkCerca = (id) => { const q = g.assistente.proposte.find((x) => x.id === id)?.nome || ""; return `<a class="btn sm ghost" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?q=${encodeURIComponent(q + " prezzo")}">Google</a><a class="btn sm ghost" target="_blank" rel="noopener noreferrer" href="https://www.amazon.it/s?k=${encodeURIComponent(q)}">Amazon.it</a><a class="btn sm ghost" target="_blank" rel="noopener noreferrer" href="https://www.backmarket.it/it-it/search?q=${encodeURIComponent(q)}">Back Market</a>`; };
const bozzeCatalogo = () => g.data.prizes.filter((p) => !p.archiviato && p.bozza).map((p) => ({ id: p.id, nome: p.nome, categoria: p.categoria, foto: !!p.foto, punti: p.punti || 0 }));
function vAssistente() {
  const a = g.assistente, A = S.ass, nBozza = a.proposte.filter((p) => p.stato === "bozza").length;
  const tab = (id, t) => CHIP(A.tab === id, "asstab", `data-v="${id}"`, t);
  const body = A.tab === "cerca" ? assCerca(a) : A.tab === "controllo" ? assControllo() : A.tab === "punti" ? assPunti(a) : assBozze(a);
  return `${top("Assistente intelligente premi", "home")}
  <div class="card sub"><b>Ogni proposta è solo una BOZZA.</b> Non entra nel catalogo e non cambia i pezzi in magazzino finché non premi “Approva”. I prezzi in euro sono solo per te: i clienti vedono nome, foto, descrizione e punti.</div>
  <div class="chips">${tab("bozze", `Bozze (${nBozza})`)}${tab("cerca", "Cerca nuovi premi")}${tab("controllo", "Controllo catalogo")}${tab("punti", "Calcolo punti")}</div>${body}`;
}
function assBozze(a) {
  const A = S.ass, cats = ["tutti", ...new Set(a.proposte.map((p) => p.categoria).filter(Boolean))];
  const lista = a.proposte.filter((p) => (A.stato === "tutti" || p.stato === A.stato) && (A.cat === "tutti" || p.categoria === A.cat));
  const noti = g.data.prizes.filter((p) => !p.archiviato);
  const card = (p) => {
    const pt = p.punti ?? calcolaPunti(p.valoreEuro, { puntiPerEuro: g.settings.puntiPerEuro, maggiorazione: a.params.magg[p.gruppoMagg] || 0, arrotonda: a.params.arrotonda });
    const simili = noti.map((x) => ({ x, s: similarita(p.nome, x.nome) })).filter((y) => y.s >= 0.5).slice(0, 2);
    const img = p.foto ? `<img src="${p.foto}" alt="">` : `<div class="noimg">${ic("camera")}</div>`;
    return `<div class="card ap ${p.stato}"><div class="row" style="align-items:flex-start;flex-wrap:nowrap"><div class="thumb ap-img">${img}</div><div style="flex:1;min-width:0">
      <b>${esc(p.nome)}</b>${p.marca || p.modello ? `<div class="mut">${esc([p.marca, p.modello].filter(Boolean).join(" · "))}</div>` : ""}
      <div class="mut">${esc(p.categoria || "senza categoria")} · ${p.stato === "approvata" ? '<span class="tag ok">approvata</span>' : p.stato === "scartata" ? '<span class="tag bad">scartata</span>' : '<span class="tag">bozza</span>'} <span class="tag ${p.fiducia === "alta" ? "ok" : p.fiducia === "bassa" ? "y" : ""}">fiducia ${esc(p.fiducia)}</span></div></div>
      <div style="text-align:right"><div class="pts" style="font-size:26px">${pt ? fmt(pt) + " punti" : "punti da inserire"}</div>${p.punti ? '<div class="mut">scelti da te</div>' : pt ? '<div class="mut">calcolati</div>' : ""}</div></div>
    ${p.descrizione ? `<p>${esc(p.descrizione)}</p>` : ""}
    <p class="mut" style="font-size:14px">${p.valoreEuro != null ? `Valore interno: <b>${EURO.format(p.valoreEuro)}</b>${p.intervallo ? ` (visto tra ${EURO.format(p.intervallo[0])} e ${EURO.format(p.intervallo[1])})` : ""} — non lo vedono i clienti` : "Valore non trovato"}${p.fontePrezzo ? ` · Fonte: <a href="${esc(p.fontePrezzo.url)}" target="_blank" rel="noopener noreferrer">${esc(p.fontePrezzo.nome || "apri")}</a>, ${esc(p.fontePrezzo.data)}` : ""}</p>
    ${p.immagine?.url ? `<p class="mut" style="font-size:14px">Foto: ${p.foto ? `${p.immagine.stato !== "tua" ? `trovata da Claude. Fonte: <a href="${esc(p.immagine.url)}" target="_blank" rel="noopener noreferrer">apri la pagina</a>. I diritti sono di chi l'ha pubblicata: valuta se usarla o cambiarla` : "aggiunta da te"}` : `manca. Pagina dove cercarla: <a href="${esc(p.immagine.url)}" target="_blank" rel="noopener noreferrer">apri</a>`}</p>` : p.foto ? "" : `<p class="mut" style="font-size:14px">Foto: <b>manca</b> (nessuna foto sicura trovata: scegline una tu, del prodotto esatto).</p>`}
    ${(p.avvisi || []).map((x) => `<div class="mut" style="font-size:14px">${ic("alert")} ${esc(x)}</div>`).join("")}
    ${simili.map((y) => `<div class="mut" style="font-size:14px">${ic("alert")} Simile a un premio già presente: <b>${esc(y.x.nome)}</b></div>`).join("")}
    ${p.stato === "bozza" ? `<div class="row" style="margin-top:10px"><button class="btn sm pri" data-act="assapprove" data-id="${esc(p.id)}">${ic("check")} Approva</button><button class="btn sm" data-act="assedit" data-id="${esc(p.id)}">Modifica / foto</button><button class="btn sm ghost" data-act="assdiscard" data-id="${esc(p.id)}">Scarta</button>${p.daCercare ? linkCerca(p.id) : ""}</div>`
      : p.stato === "scartata" ? `<div class="row" style="margin-top:10px"><button class="btn sm" data-act="assrestore" data-id="${esc(p.id)}">Rimetti in bozza</button></div>` : `<p class="mut" style="font-size:14px">Già nel catalogo.</p>`}</div>`;
  };
  return `<div class="row"><button class="btn pri" data-act="assimport">${ic("download")} Carica le proposte della ricerca</button><span class="mut">${a.proposte.length ? "I nomi già presenti non vengono toccati." : "Parti da qui: carica le proposte preparate da Claude Code."}</span></div>
  <div class="chips">${CHIP(A.stato === "bozza", "assfilter", 'data-k="stato" data-v="bozza"', "Da controllare")}${CHIP(A.stato === "approvata", "assfilter", 'data-k="stato" data-v="approvata"', "Approvate")}${CHIP(A.stato === "scartata", "assfilter", 'data-k="stato" data-v="scartata"', "Scartate")}${CHIP(A.stato === "tutti", "assfilter", 'data-k="stato" data-v="tutti"', "Tutte")}</div>
  <div class="chips">${cats.map((c) => CHIP(A.cat === c, "assfilter", `data-k="cat" data-v="${esc(c)}"`, c === "tutti" ? "Tutte le categorie" : esc(c))).join("")}</div>
  ${lista.length ? lista.map(card).join("") : `<p class="mut" style="text-align:center;margin-top:30px">${a.proposte.length ? "Nessuna proposta con questi filtri." : "Non ci sono ancora proposte."}</p>`}`;
}
function assCerca(a) {
  const dc = a.proposte.filter((p) => p.daCercare && p.stato === "bozza");
  return `<div class="card"><h2>Cerca nuovi premi</h2><p class="mut">Scrivi i prodotti che vuoi cercare, <b>uno per riga</b> (meglio con marca e modello). Diventano bozze “da cercare”. L'app funziona anche senza internet e da sola non naviga sul web: per riempirle con modelli, prezzi, fonti e controlli chiedi a Claude Code di usare la skill <b>assistente-premi</b> (legge questa lista e carica i risultati). Intanto, per ogni riga trovi i link per cercare tu.</p>
  <textarea id="assrichieste" rows="6" placeholder="Esempio:&#10;Friggitrice ad aria Ninja AF100&#10;Lucchetto Abus Bordo 6000"></textarea><p><button class="btn pri" data-act="assadd">${ic("plus")} Aggiungi alla lista</button> ${dc.length ? `<button class="btn" data-act="assexport">${ic("save")} Scarica l'elenco da cercare (${dc.length})</button>` : ""}</p></div>
  <div class="card sub"><b>Idee tipiche da sala giochi</b> <span class="mut">(tocca per aggiungere alla lista)</span><div class="chips" style="flex-wrap:wrap">${IDEE.map((x) => CHIP(false, "assidea", `data-v="${esc(x)}"`, esc(x))).join("")}</div></div>
  ${dc.length ? `<div class="card"><b>Da cercare (${dc.length})</b>${dc.map((p) => `<div class="row" style="margin-top:8px"><span style="flex:1">${esc(p.nome)}</span>${linkCerca(p.id)}</div>`).join("")}</div>` : ""}`;
}
function assControllo() {
  const bz = bozzeCatalogo(), src = bz.length ? bz : S.ass.lista;
  if (!src) return `<div class="card"><h2>Controllo delle bozze del catalogo</h2><p class="mut">Controllo foto mancanti, nomi troppo generici, premi troppo simili e punti mancanti. Nel catalogo non ci sono bozze da completare: puoi controllare la lista preparata dai video della giostra (37 premi), senza caricarla nel catalogo.</p><p><button class="btn pri" data-act="assanalizza">Controlla la lista dei video</button></p></div>`;
  const r = analizzaBozze(src), q = r.riepilogo;
  const per = (t) => r.problemi.filter((x) => x.tipo === t);
  const blocco = (t, titolo) => per(t).length ? `<div class="card"><b>${titolo} (${per(t).length})</b><div class="mut" style="margin-top:6px">${per(t).map((x) => esc(x.nome)).join(" · ")}</div></div>` : "";
  return `<div class="card"><h2>Controllo di ${r.totale} bozze ${bz.length ? "del catalogo" : "(lista dai video)"}</h2><div class="row"><span class="tag bad">${q.senzaFoto} senza foto</span><span class="tag y">${q.nomiGenerici} nomi generici</span><span class="tag y">${q.senzaPunti} senza punti</span><span class="tag">${q.famiglie} gruppi di premi simili</span><span class="tag">${q.doppioni} doppioni da controllare</span></div><p class="mut">Questo controllo non cambia niente: ti dice solo dove guardare.</p></div>
  ${r.gruppi.map((x) => `<div class="card"><b>${x.tipo === "doppione" ? "Possibile doppione" : "Premi simili"}</b><p class="mut" style="margin:6px 0">${esc(x.testo)}</p><div>${x.nomi.map((n) => `<div>• ${esc(n)}</div>`).join("")}</div></div>`).join("")}
  ${blocco("senza_foto", "Senza foto")}${blocco("nome_generico", "Nome troppo generico (aggiungi marca e modello)")}${blocco("senza_categoria", "Senza categoria")}`;
}
function assPunti(a) {
  const gruppi = [...new Set(a.proposte.map((p) => p.gruppoMagg).filter(Boolean))];
  const es = (gr) => { const p = a.proposte.find((x) => x.gruppoMagg === gr && x.valoreEuro); if (!p) return ""; return `<div class="mut" style="font-size:14px">Esempio: ${esc(p.nome)} (${EURO.format(p.valoreEuro)}) → ${scenariMagg(p.valoreEuro, { puntiPerEuro: g.settings.puntiPerEuro, arrotonda: a.params.arrotonda }, [0, 10, 20]).map((x) => `${x.pct > 0 ? "+" : ""}${x.pct}%: <b>${fmt(x.punti)}</b>`).join(" · ")} punti</div>`; };
  return `<div class="card"><h2>Come si calcolano i punti</h2><p>Regola del gestionale: <b>1 € di valore = ${fmt(g.settings.puntiPerEuro)} punti</b> (si cambia in Impostazioni). Esempi: 5 € = ${fmt(5 * g.settings.puntiPerEuro)} · 10 € = ${fmt(10 * g.settings.puntiPerEuro)} · 100 € = ${fmt(100 * g.settings.puntiPerEuro)} punti.</p>
  <p class="mut">Poi si può aggiungere una <b>maggiorazione</b> (in %) per gruppo di premi e si arrotonda al gradino che scegli. Le percentuali partono da 0: le decidi tu.</p>
  <label>Arrotonda i punti a multipli di</label><input id="assarr" type="number" inputmode="numeric" value="${a.params.arrotonda}">
  ${gruppi.map((gr) => `<label>Maggiorazione: ${esc(GRUPPI[gr] || gr)} (%)</label><input data-magg="${esc(gr)}" type="number" inputmode="decimal" value="${a.params.magg[gr] ?? 0}">${es(gr)}`).join("")}
  <p><button class="btn pri" data-act="asssaveparams">Salva e ricalcola</button></p></div>`;
}
function vConvalida() {
  return `${top("Convalida buono")}<div class="card"><label>Codice del buono (es. ND-ABCD-EFGH)</label><input id="code" autocapitalize="characters" autocomplete="off" placeholder="ND-····-····" style="font-size:26px;text-transform:uppercase">
  <p><button class="btn ok" style="width:100%" data-act="redeem" data-code="#">Controlla e convalida</button></p>${S.p.res ? `<div class="${S.p.res.ok ? "card sub" : "err"}">${S.p.res.html}</div>` : ""}</div>`;
}
const TIPI = { proposte_importate: "Proposte premi importate", proposta_modificata: "Proposta premio modificata", proposta_scartata: "Proposta premio scartata", proposta_ripristinata: "Proposta premio ripristinata", parametri_punti_assistente: "Calcolo punti modificato", accumulo: "Accumulo", sottrazione: "Sottrazione", correzione: "Correzione", buono_emesso: "Buono emesso", buono_utilizzato: "Buono utilizzato", buono_annullato: "Buono annullato", giallo_emesso: "Giallo emesso", cliente_creato: "Nuovo cliente", utente_creato: "Nuovo utente", utente_attivato: "Utente attivato", utente_disattivato: "Utente disattivato", pin_cambiato: "PIN cambiato", impostazioni: "Impostazioni", premi_importati: "Premi importati", pin_recuperato: "PIN recuperato", pin_scelto: "PIN scelto", cliente_modificato: "Cliente modificato", cliente_archiviato: "Cliente archiviato", fish_corrette: "Buoni omaggio corretti" };
function vStorico() {
  const es = g.history({ riquadroId: S.p.rid, limit: 300 });
  return `${top(S.p.rid ? "Storico del riquadro" : "Storico operazioni", S.p.rid ? "clienti" : "home")}<div class="card"><table><tr><th>Quando</th><th>Cosa</th><th>Punti</th><th>Chi</th><th>Dettagli</th></tr>${es.map((e) => `<tr><td>${dt(e.ts)}</td><td>${esc(TIPI[e.type] || e.type)}</td><td>${e.delta ? (e.delta > 0 ? "+" : "") + fmt(e.delta) : ""}</td><td>${esc(e.userName)}</td><td>${esc(e.note || "")}</td></tr>`).join("") || `<tr><td colspan=5 class="mut">Ancora niente.</td></tr>`}</table></div>`;
}
function vImpostazioni() {
  const s = g.settings;
  return `${top("Impostazioni")}<div class="card"><h2>Attività e punti</h2><form data-form="settings"><label>Nome attività</label><input name="nomeAttivita" value="${esc(s.nomeAttivita)}"><label>Quanti punti per 1 euro (uso interno: non viene mai mostrato)</label><input name="puntiPerEuro" type="number" inputmode="numeric" value="${s.puntiPerEuro}"><label>I buoni scadono dopo… giorni (0 = mai)</label><input name="scadenzaGiorni" type="number" inputmode="numeric" value="${s.scadenzaGiorni}"><label>Email sul buono stampato (facoltativa)</label><input name="emailBuono" type="email" value="${esc(s.emailBuono ?? "")}" placeholder="nome@esempio.it" autocomplete="off"><label>Stampante del buono</label><select name="stampante"><option value="normale"${(s.stampante ?? "normale") === "normale" ? " selected" : ""}>Stampa normale / PDF (foglio 150×55 mm)</option><option value="e62"${s.stampante === "e62" ? " selected" : ""}>Brother QL con nastro da 62 mm</option></select><label>Scritta in fondo al buono stampato</label><input name="testoBuono" value="${esc(s.testoBuono ?? "")}"><label>Invito per i clienti sul buono stampato</label><input name="testoInvito" value="${esc(s.testoInvito ?? "")}"><label>Euro spesi per 1 buono omaggio (uso interno)</label><input name="euroPerFish" type="number" inputmode="numeric" value="${s.euroPerFish ?? 5}"><p><button class="btn pri">Salva</button></p></form></div>
  <div class="card"><div class="row"><h2 style="margin:0">Utenti</h2><span class="sp"></span><button class="btn pri sm" data-act="newuser">${ic("plus")} Aggiungi</button></div><table>${g.data.users.map((u) => `<tr><td><b>${esc(u.nome)}</b> <span class="mut">${u.ruolo === "admin" ? "amministratore" : "operatore"}${!u.pinHash ? " · deve scegliere il PIN" : ""}${u.attivo ? "" : " · disattivato"}</span></td><td style="text-align:right"><button class="btn sm ghost" data-act="pinuser" data-id="${u.id}">Cambia PIN</button> <button class="btn sm ghost" data-act="toggleuser" data-id="${u.id}">${u.attivo ? "Disattiva" : "Riattiva"}</button></td></tr>`).join("")}</table></div>
  <div class="card"><h2>Backup</h2>
   <p class="mut">Ultimo backup al sicuro: <b>${ago(Math.max(ab.status().lastFile, ab.status().lastCloud))}</b>${ab.status().cloud ? " (Drive automatico attivo)" : ""}</p>
   <div class="row"><button class="btn pri" data-act="backup">${ic("save")} Salva file (condividi / File)</button>${ab.cloudConfigured ? `<button class="btn ok" data-act="cloudnow">${ic("cloud")} Salva su Drive adesso</button>` : ""}<button class="btn" data-act="restore">${ic("refresh")} Ripristina da file</button></div>
   <p class="mut" style="font-size:14px">Spazio sull'iPad protetto dalla cancellazione automatica: <b>${S.persisted === null ? "controllo…" : S.persisted ? "sì " : "non garantito (installa l'app dalla schermata Home)"}</b></p></div>
  <div class="card"><h2>${ic("cloud")} Backup automatico su Google Drive</h2><p class="mut">Gratis. Ogni volta che c'è internet, i dati vengono copiati in una cartella del tuo Drive. Istruzioni: <b>docs/BACKUP.md</b>.</p>
   ${ab.status().cloudError ? `<div class="err">Ultimo errore: ${esc(ab.status().cloudError)}</div>` : ""}
   <form data-form="cloud"><label>Indirizzo del servizio (finisce con /exec)</label><input name="url" value="${esc(localStorage.getItem("nd_cloud_url") || "")}" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"><label>Codice segreto (lo stesso messo nello script)</label><input name="token" type="password" value="${esc(localStorage.getItem("nd_cloud_token") || "")}" autocomplete="off">
   <div class="row" style="margin-top:12px"><button class="btn pri">Salva e prova il collegamento</button><button type="button" class="btn ghost" data-act="gentoken">${ic("refresh")} Genera un codice</button></div></form></div>
  <div class="card" style="border:2px solid var(--bad)"><h2 style="color:var(--bad)">${ic("trash")} Azzera i dati di prova</h2><p class="mut">Cancella <b>tutto</b> (clienti, punti, premi, utenti) e riparte da zero. Prima ti scarica una copia di sicurezza. Usalo <b>solo</b> dopo le prove, prima di iniziare per davvero.</p><button class="btn bad" data-act="resetall">Azzera tutto…</button></div>
  <div class="card"><h2>${ic("pulse")} Diagnostica</h2><p class="mut">Serve se qualcosa non va: fai uno screenshot di questa scheda e mandalo. I dati restano solo su questo dispositivo.</p>
   <table><tr><td>App</td><td>${esc(S.versione || "…")}</td></tr><tr><td>Internet</td><td>${navigator.onLine ? "collegato" : "assente"}</td></tr><tr><td>Clienti online</td><td>${esc(online.line())}</td></tr><tr><td>Ultimo backup</td><td>${esc(ago(Math.max(ab.status().lastFile, ab.status().lastCloud)))}</td></tr>
   <tr><td>Errori recenti</td><td>${erroriRecenti().length ? erroriRecenti().slice(-5).map((x) => esc(dt(x.ts) + " · " + x.msg)).join("<br>") : "nessuno "}</td></tr></table>
   ${erroriRecenti().length ? `<button class="btn ghost sm" data-act="svuotaerrori">Svuota l'elenco degli errori</button>` : ""}</div>
  <div class="card"><h2>${ic("folder")} Copie automatiche sull'iPad</h2><p class="mut">Una ogni 10 minuti circa quando cambia qualcosa (ultime 30). Servono per tornare indietro dopo un errore, ma <b>non</b> proteggono se l'iPad si rompe.</p>
   <table>${S.snaps.slice(0, 6).map((x) => `<tr><td>${dt(x.ts)}</td><td>${x.kb} KB</td><td style="text-align:right"><button class="btn sm ghost" data-act="restoresnap" data-id="${x.id}">Ripristina</button></td></tr>`).join("") || `<tr><td class="mut">Ancora nessuna copia.</td></tr>`}</table></div>`;
}


function vScan() {
  const r = S.p.res;
  if (!r) return `${top("Scansiona il QR")}<div class="card"><div class="camwrap"><video id="cam" playsinline muted></video><div class="frame"></div></div><p id="camMsg" class="mut" style="text-align:center">Inquadra il QR Code del buono del cliente…</p><p style="text-align:center"><button class="btn" data-go="convalida">⌨ Scrivo il codice a mano</button></p></div>`;
  if (r.kind === "done") return `${top("Scansiona il QR")}<div class="card sub" style="text-align:center"><div class="pts">${ic("check")} CONVALIDATO</div><p>${r.html}</p><div class="row" style="justify-content:center">${r.vid ? `<button class="btn ok" style="min-height:60px;font-size:20px" data-act="startdeliver" data-vid="${r.vid}">${ic("gift")} Consegna premi</button>` : ""}<button class="btn pri" data-go="scan">${ic("camera")} Scansiona il prossimo</button></div></div>`;
  if (r.kind === "coupon") {
    const c = r.chk, cli = c.cliente ? `<div class="eur" style="font-size:26px">${ic("user")} ${esc(c.cliente)}</div><p class="mut">Controlla che la persona sia questa.</p>` : "";
    if (!c.ok) return `${top("Coupon")}<div class="err" style="text-align:center;font-size:22px">${ic("x")} Coupon NON valido<br><small>${esc(c.motivo)}</small></div>${c.coupon ? `<p class="mut" style="text-align:center">${esc(c.coupon.titolo)}</p>` : ""}${cli}<p style="text-align:center"><button class="btn pri" data-go="scan">${ic("camera")} Scansiona di nuovo</button></p>`;
    return `${top("Coupon")}<div class="card sub" style="text-align:center"><div class="pts">${ic("ticket")} COUPON VALIDO</div><h2>${esc(c.coupon.titolo)}</h2><p style="font-size:20px">${esc(c.coupon.testo)}</p>${cli}
     <div class="row" style="justify-content:center"><button class="btn ok" style="min-height:64px;font-size:22px" data-act="usecoupon" data-cid="${esc(r.cp.couponId)}" data-uid="${esc(r.cp.uid)}">${ic("check")} Dato: segna come usato</button><button class="btn" data-go="scan">${ic("camera")} Annulla</button></div><p class="mut" style="font-size:14px">Dai tu il vantaggio al cliente, poi tocca il pulsante: il coupon non si potrà più usare.</p></div>`;
  }
  if (r.kind === "couponDone") return `${top("Coupon")}<div class="card sub" style="text-align:center"><div class="pts">${ic("check")} COUPON USATO</div><p>${esc(r.titolo)} · ${esc(r.cliente)}</p><p class="row" style="justify-content:center"><button class="btn pri" data-go="scan">${ic("camera")} Scansiona il prossimo</button></p></div>`;
  if (r.kind === "unknown") return `${top("Scansiona il QR")}<div class="err" style="text-align:center;font-size:22px">${ic("x")} Buono non riconosciuto<br><small>Potrebbe essere falso. Codice letto: ${esc(r.code)}</small></div><p style="text-align:center"><button class="btn pri" data-go="scan">${ic("camera")} Riprova</button></p>`;
  if (r.kind === "error") return `${top("Scansiona il QR")}<div class="err" style="text-align:center;font-size:22px">${ic("x")} ${esc(r.msg)}</div><p style="text-align:center"><button class="btn pri" data-go="scan">${ic("camera")} Scansiona di nuovo</button></p>`;
  const x = r.look, ok = x.stato === "disponibile";
  return `${top("Cliente")}<div class="card" style="text-align:center"><div class="eur">${esc(x.cliente || "Cliente occasionale")}${x.nota ? " · " + esc(x.nota) : ""}</div>
   <div class="pts" style="font-size:64px">${fmt(x.punti)} punti</div><div class="pts" style="font-size:40px;color:#fff">${ic("gift")} ${fmt(x.omaggio)} buoni omaggio</div>
   <p><span class="tag ${ok ? "ok" : "bad"}" style="font-size:20px">${x.stato === "disponibile" ? "Buono valido" : x.stato === "utilizzato" ? "GIÀ UTILIZZATO " + dt(x.voucher.usato) : x.stato.toUpperCase()}</span></p><p class="mut">${esc(x.voucher.codice)}</p>
   <div class="row" style="justify-content:center">${ok ? `<button class="btn ok" style="min-height:64px;font-size:22px" data-act="redeem" data-code="${esc(x.voucher.codice)}" data-from="scan">${ic("check")} Convalida buono</button>` : ""}<button class="btn" data-go="scan">${ic("camera")} Scansiona un altro</button></div></div>`;
}
let scanStream = null, scanRaf = 0;
function stopScan() { clearTimeout(scanRaf); scanStream?.getTracks().forEach((t) => t.stop()); scanStream = null; }
async function startScan() {
  const video = document.getElementById("cam"), msg = document.getElementById("camMsg"); if (!video) return;
  try { scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }); }
  catch (e) { msg.innerHTML = "Non riesco ad aprire la fotocamera. Controlla il permesso (Impostazioni iPad → Safari → Fotocamera) oppure scrivi il codice a mano."; return; }
  video.srcObject = scanStream; await video.play().catch(() => {});
  const cv = document.createElement("canvas"), ctx = cv.getContext("2d", { willReadFrequently: true });
  const tick = () => {
    if (!scanStream) return;
    if (video.readyState >= 2 && video.videoWidth) {
      const sc = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight)); cv.width = Math.round(video.videoWidth * sc); cv.height = Math.round(video.videoHeight * sc);
      ctx.drawImage(video, 0, 0, cv.width, cv.height); const im = ctx.getImageData(0, 0, cv.width, cv.height);
      const r = window.jsQR(im.data, im.width, im.height, { inversionAttempts: "dontInvert" });
      if (r && r.data) { onScan(r.data.trim()); return; }
    }
    scanRaf = setTimeout(tick, 90);
  };
  tick();
}
async function onScan(code) {
  let res; try { await g.refresh(); const cp = parseCoupon(code); if (cp) { navigator.vibrate?.(60); return go("scan", { res: { kind: "coupon", cp, chk: g.checkCoupon(cp.couponId, cp.uid) } }); } code = parseVoucherCode(code); const look = g.lookupVoucher(code); res = look ? { kind: "info", look } : { kind: "unknown", code }; } catch (e) { res = { kind: "error", msg: e.message }; }
  navigator.vibrate?.(60);
  go("scan", { res });
}

const CHIP = (on, act, attrs, label) => `<button class="chip ${on ? "on" : ""}" data-act="${act}" ${attrs}>${label}</button>`;
const stockTxt = (p) => (g.stockState(p) === "bozza" ? "Punti da inserire" : g.stockState(p) === "esaurito" ? "Esaurito" : g.stockState(p) === "bassa" ? `Ultimi ${p.qta}` : `${p.qta} disponibili`);
function vCatalogo() {
  const c = S.cat, isA = g.user.ruolo === "admin", list = g.listPrizes(c), dv = S.deliver ? g.data.vouchers.find((v) => v.id === S.deliver) : null;
  const tot = S.dlist.reduce((n, x) => n + x.punti, 0);
  return `${top(dv ? "Scegli i premi" : "Catalogo premi", dv ? "scan" : "home")}
  ${dv ? `<div class="card sub"><div class="row"><div>Buono <b>${esc(dv.codice)}</b> · <b class="gold">${fmt(dv.punti)} punti</b></div><span class="sp"></span><div class="${tot > dv.punti ? "bad" : ""}">Consegnati: <b>${fmt(tot)}</b> punti${tot > dv.punti ? " oltre il valore del buono" : ""}</div></div>${S.dlist.length ? `<div class="mut">${S.dlist.map((x) => esc(x.nome)).join(" · ")}</div>` : ""}</div>` : ""}
  <div class="row"><input id="cq" placeholder="Cerca un premio…" value="${esc(c.q)}" style="flex:1" autocomplete="off">${isA ? `<button class="btn" data-act="importtext">${ic("download")} Importa</button><button class="btn pri" data-act="newprize">${ic("plus")} Nuovo premio</button>` : ""}</div>
  ${isA && !localStorage.getItem("nd_bozza_ok") ? `<div class="card sub" style="margin:10px 0"><div class="row"><div>${ic("camera")} Ho preparato una <b>bozza del catalogo dai video della giostra</b>: circa 37 premi con foto provvisorie, <b>senza punti né pezzi</b> (li metti tu).</div><span class="sp"></span><button class="btn ok" data-act="importdraft">Carica la bozza</button></div></div>` : ""}
  <div class="chips">${BANDS.map((b) => CHIP(c.band === b[0], "catfilter", `data-k="band" data-v="${b[0]}"`, b[1])).join("")}</div>
  <div class="chips">${CHIP(c.stato === "tutti", "catfilter", 'data-k="stato" data-v="tutti"', "Tutti")}${CHIP(c.stato === "disponibili", "catfilter", 'data-k="stato" data-v="disponibili"', "Disponibili")}${CHIP(c.stato === "bassa", "catfilter", 'data-k="stato" data-v="bassa"', "Ultimi pezzi")}${CHIP(c.stato === "esauriti", "catfilter", 'data-k="stato" data-v="esauriti"', "Esauriti")}${g.data.prizes.some((p) => p.bozza && !p.archiviato) ? CHIP(c.stato === "completare", "catfilter", 'data-k="stato" data-v="completare"', `${ic("edit")} Da completare (${g.data.prizes.filter((p) => p.bozza && !p.archiviato).length})`) : ""}${isA ? CHIP(c.archived, "catarch", "", "Archiviati") : ""}</div>
  <div class="pgrid">${list.map((p) => `<button class="pz ${g.stockState(p)}" data-act="openprize" data-id="${p.id}"><div class="pimg">${p.foto ? `<img src="${p.foto}" alt="" loading="lazy">` : `<div class="noimg">${ic("gift")}</div>`}${g.stockState(p) === "esaurito" ? `<div class="sold">ESAURITO</div>` : ""}</div><div class="pn">${esc(p.nome)}</div><div class="pp">${p.bozza ? "—" : fmt(p.punti)} <small>punti</small></div><div class="ps">${stockTxt(p)}</div></button>`).join("")}</div>
  ${list.length ? "" : `<p class="mut" style="text-align:center;margin-top:30px">${g.data.prizes.length ? "Nessun premio con questi filtri." : "Il catalogo è vuoto." + (isA ? " Premi “Nuovo premio” per aggiungere il primo." : "")}</p>`}`;
}
function sheetHtml() {
  const p = g.data.prizes.find((x) => x.id === S.sheet); if (!p) return "";
  const isA = g.user.ruolo === "admin", st = g.stockState(p), mv = g.movementsHistory({ prizeId: p.id, limit: 8 });
  return `<div class="modal sheetbg"><div class="sheet"><button class="btn sm ghost xbtn" data-act="closesheet" aria-label="Chiudi">${ic("x")}</button>
   <div class="shimg">${p.foto ? `<img src="${p.foto}" alt="">` : `<div class="noimg">${ic("gift")}</div>`}</div>
   <h2 style="margin:8px 0 0">${esc(p.nome)}</h2><div class="pts">${p.bozza ? "punti da inserire" : fmt(p.punti) + " punti"}</div>
   <p><span class="tag ${st === "esaurito" ? "bad" : st === "bassa" || st === "bozza" ? "y" : "ok"}" style="font-size:18px">${st === "bozza" ? "Da completare" : st === "esaurito" ? "ESAURITO" : p.qta + (p.qta === 1 ? " pezzo" : " pezzi") + (st === "bassa" ? " · scorta bassa" : "")}</span>${p.archiviato ? ' <span class="tag">Archiviato</span>' : ""}${p.categoria ? ` <span class="tag">${esc(p.categoria)}</span>` : ""}</p>
   ${p.descrizione ? `<p>${esc(p.descrizione)}</p>` : ""}
   <div class="row">${!p.archiviato && !p.bozza && p.qta > 0 ? `<button class="btn ok" style="min-height:60px;font-size:20px" data-act="deliver" data-id="${p.id}">${ic("gift")} Consegna 1</button>` : ""}</div>
   ${isA ? `<div class="row" style="margin-top:10px"><button class="btn ${p.bozza ? "pri" : ""}" data-act="editprize" data-id="${p.id}">${p.bozza ? "Completa la scheda" : "Modifica"}</button><button class="btn" data-act="stockin" data-id="${p.id}">${ic("plus")} Carico</button><button class="btn" data-act="stockout" data-id="${p.id}">${ic("minus")} Scarico</button><button class="btn" data-act="stockret" data-id="${p.id}">↩ Reso</button><button class="btn" data-act="stockfix" data-id="${p.id}">${ic("gear")} Correggi quantità</button><button class="btn ghost" data-act="archprize" data-id="${p.id}">${p.archiviato ? "Ripristina" : "Archivia"}</button></div>` : ""}
   <h3 style="margin-top:16px">Ultimi movimenti</h3><table>${mv.map((m) => `<tr><td>${dt(m.ts)}</td><td>${esc(MOV[m.tipo] || m.tipo)}</td><td>${m.delta > 0 ? "+" : ""}${m.delta}</td><td>→ ${m.saldo}</td><td>${esc(m.userName)}</td></tr>`).join("") || `<tr><td class="mut">Nessun movimento</td></tr>`}</table></div></div>`;
}
const MOV = { carico: "Carico", scarico: "Scarico", reso: "Reso", correzione: "Correzione", consegna: "Consegna" };
function vInventario() {
  const all = g.data.prizes.filter((p) => !p.archiviato).sort((a, b) => a.nome.localeCompare(b.nome)), low = g.lowStock();
  const list = S.inv.f === "bassa" ? low : all, mv = g.movementsHistory({ tipo: S.inv.tipo || undefined, limit: 150 });
  return `${top("Inventario")}<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))"><div class="card"><div class="pts">${fmt(all.reduce((n, p) => n + p.qta, 0))}</div><div class="mut">pezzi in magazzino</div></div>
   <div class="card"><div class="pts" style="color:${low.length ? "#ffb347" : "var(--ok)"}">${low.length}</div><div class="mut">da riordinare (scarsi o esauriti)</div></div><div class="card"><div class="pts">${all.length}</div><div class="mut">premi in catalogo</div></div></div>
   <div class="chips">${CHIP(S.inv.f === "tutti", "invfilter", 'data-k="f" data-v="tutti"', "Tutti")}${CHIP(S.inv.f === "bassa", "invfilter", 'data-k="f" data-v="bassa"', "Da riordinare")}</div>
   ${list.map((p) => `<div class="card"><div class="row"><div class="thumb">${p.foto ? `<img src="${p.foto}" alt="">` : ""}</div><div><b>${esc(p.nome)}</b><div class="mut">${p.bozza ? "punti da inserire" : fmt(p.punti) + " punti"} · scorta minima ${p.minimo}</div></div><span class="sp"></span><span class="tag ${g.stockState(p) === "esaurito" ? "bad" : g.stockState(p) === "bassa" ? "y" : "ok"}" style="font-size:20px">${p.qta}</span><button class="btn sm" data-act="openprize" data-id="${p.id}">Apri</button></div></div>`).join("") || `<p class="mut">Nessun premio.</p>`}
   <h2>Storico movimenti</h2><div class="chips">${CHIP(!S.inv.tipo, "invfilter", 'data-k="tipo" data-v=""', "Tutti")}${Object.entries(MOV).map(([k, v]) => CHIP(S.inv.tipo === k, "invfilter", `data-k="tipo" data-v="${k}"`, v)).join("")}</div>
   <div class="card"><table><tr><th>Quando</th><th>Premio</th><th>Tipo</th><th>Pezzi</th><th>Resta</th><th>Chi</th><th>Motivo</th></tr>${mv.map((m) => `<tr><td>${dt(m.ts)}</td><td>${esc(m.nome)}</td><td>${esc(MOV[m.tipo] || m.tipo)}</td><td>${m.delta > 0 ? "+" : ""}${m.delta}</td><td>${m.saldo}</td><td>${esc(m.userName)}</td><td>${esc(m.motivo)}</td></tr>`).join("") || `<tr><td colspan=7 class="mut">Ancora nessun movimento.</td></tr>`}</table></div>`;
}
function vGuida() {
  const G = (t, steps, extra = "") => `<div class="card"><h2 style="margin-top:0">${t}</h2><ol class="guida">${steps.map((x) => `<li>${x}</li>`).join("")}</ol>${extra}</div>`;
  return `${top("Guida")}<p class="mut">Tocca “Indietro” per tornare. Se ti blocchi, chiedi a Riccardo.</p>
  ${G("1. Il cliente ha fatto dei punti", ["Dalla home tocca <b>Nuovo accumulo</b>.", "Scegli <b>Cliente occasionale</b> (senza nome) oppure cerca il cliente.", "Scrivi i <b>punti</b> totalizzati e i <b>buoni omaggio</b> usati in quella giocata.", "Tocca <b>Aggiungi</b>. Ogni giocata resta separata dalle altre."])}
  ${G("2. Dare il buono al cliente", ["Vai in <b>Punti e buoni</b> e apri il cliente.", "Sul riquadro della giocata tocca <b>Emetti buono</b> e conferma.", "Si apre il buono con il <b>QR</b>. Tocca <b>Stampa</b>.", "Consegna il tagliandino al cliente. <b>Un buono vale una sola volta.</b>"])}
  ${G("3. Il cliente porta il buono", ["Dalla home tocca <b>Scansiona QR</b> e inquadra il QR del tagliandino.", "Sullo schermo vedi i <b>punti</b> e i buoni omaggio. Controlla che sia scritto <b>Buono valido</b>.", "Tocca <b>Convalida buono</b>: da ora non si può più riusare.", "Tocca <b>Consegna premi</b> e scegli il premio: i pezzi si scalano da soli."], `<p class="mut">Se il QR non si legge: <b>⌨ Scrivi il codice</b> e scrivi il codice sotto il QR.</p>`)}
  ${G("4. Consegnare un premio (senza buono)", ["Apri <b>Catalogo premi</b> e tocca il premio.", "Tocca <b>Consegna 1</b> e conferma."])}
  ${G("5. A fine serata", ["Controlla in home la scritta <b>“Ultimo backup al sicuro”</b>: deve essere verde.", "Se è <b>rossa</b>, Riccardo tocca <b>Salva ora</b>."])}
  <div class="card"><h2 style="margin-top:0">Se qualcosa non va</h2><table>
   <tr><td><b>“GIÀ UTILIZZATO”</b></td><td>Il buono è già stato incassato. Non consegnare niente e chiama Riccardo.</td></tr>
   <tr><td><b>“Buono non riconosciuto”</b></td><td>Potrebbe essere falso. Non consegnare niente.</td></tr>
   <tr><td><b>Premio ESAURITO</b></td><td>Non ci sono più pezzi: proponi un altro premio.</td></tr>
   <tr><td><b>Ho sbagliato i punti</b></td><td>Solo Riccardo può correggere (Punti e buoni → Correggi). Resta scritto nello storico.</td></tr>
   <tr><td><b>PIN dimenticato</b></td><td>Chiedi a Riccardo di cambiarlo. Se è lui a dimenticarlo: “Ho dimenticato il PIN” e il codice del foglio.</td></tr></table></div>
  <div class="card"><h2 style="margin-top:0">${ic("alert")} Cose da NON fare</h2><ul class="guida">
   <li>Non cancellare i “dati dei siti web” di Safari e non eliminare l'icona dell'app: <b>si perdono i dati</b>.</li>
   <li>Non usare l'app su un altro iPad o telefono per i dati veri: ognuno ha i suoi.</li>
   <li>Non dire a nessuno il tuo PIN.</li></ul></div>`;
}
const VIEWS = { home: vHome, nuovo: vNuovo, clienti: vClienti, cliente: vCliente, buono: vBuono, convalida: vConvalida, scan: vScan, guida: vGuida, catalogo: vCatalogo, inventario: vInventario, storico: vStorico, impostazioni: vImpostazioni, online: vOnline, assistente: vAssistente };
function render() {
  let html;
  if (S.recovery) html = vRecovery();
  else if (g.needsSetup) html = vSetup();
  else if (!g.user) html = vLogin();
  else {
    let v = S.view;
    if ((v === "impostazioni" || v === "assistente") && g.user.ruolo !== "admin") v = "home";
    html = (VIEWS[v] || vHome)();
  }
  $app.innerHTML = html; collegaEtichette($app);
  if (!S.recovery && !g.needsSetup && g.user && S.view === "scan" && !S.p.res) setTimeout(startScan, 0);
  if (!S.recovery && S.sheet && g.user && !g.needsSetup) $app.insertAdjacentHTML("beforeend", sheetHtml());
  const cq = document.getElementById("cq");
  if (cq) cq.oninput = () => { S.cat.q = cq.value; const pos = cq.selectionStart; render(); const n = document.getElementById("cq"); n.focus(); n.setSelectionRange(pos, pos); };
  const q = document.getElementById("q");
  if (q) q.oninput = () => { S.q = q.value; const pos = q.selectionStart; render(); const n = document.getElementById("q"); n.focus(); n.setSelectionRange(pos, pos); };
}

// ---------- azioni ----------
async function download(name, text) {
  const blob = new Blob([text], { type: "application/json" }); const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const PRIZE_FIELDS = (p) => [{ name: "nome", label: "Nome del premio", value: p?.nome }, { name: "punti", label: "Punti necessari", type: "number", mode: "numeric", value: p?.punti || "" }, ...(p && !(p.bozza && p.qta === 0) ? [] : [{ name: "qta", label: "Quanti pezzi hai adesso", type: "number", mode: "numeric", value: "0" }]), { name: "minimo", label: "Avvisami quando ne restano (o meno)", type: "number", mode: "numeric", value: p?.minimo ?? 2 }, { name: "categoria", label: "Categoria (facoltativa)", value: p?.categoria }, { name: "descrizione", label: "Descrizione (facoltativa)", type: "textarea", value: p?.descrizione }, { name: "foto", label: p?.foto ? "Foto (scegline un'altra per cambiarla)" : "Foto (scatta o scegli)", type: "photo", value: p?.foto }];
const ACT = {
  logout: () => { g.logout(); S.pin = ""; S.loginUser = null; go("home"); },
  pickuser: async (d) => {
    const u = g.data.users.find((x) => x.id === d.id);
    if (u && !u.pinHash) { // primo accesso: sceglie lui il suo PIN
      const v = await ask(`Ciao ${u.nome}! Scegli il tuo PIN`, [{ name: "pin", label: "PIN (da 4 a 8 numeri)", type: "password", mode: "numeric" }, { name: "pin2", label: "Scrivilo di nuovo", type: "password", mode: "numeric" }], "Salva il PIN", "Lo userai ogni volta per entrare. Non dirlo a nessuno.");
      if (!v) return; if (v.pin !== v.pin2) return toast("I due PIN non sono uguali", true);
      try { await g.setInitialPin(u.id, v.pin); await g.login(u.id, v.pin); S.loginUser = null; go("home"); } catch (e) { toast(e.message, true); } return;
    }
    S.loginUser = d.id || null; S.pin = ""; S.err = ""; render();
  },
  forgot: async () => {
    const v = await ask("PIN dimenticato", [{ name: "code", label: "Codice di recupero (16 caratteri)" }, { name: "pin", label: "Nuovo PIN (4-8 numeri)", type: "password", mode: "numeric" }, { name: "pin2", label: "Nuovo PIN, di nuovo", type: "password", mode: "numeric" }], "Cambia PIN", "È il codice che hai scritto sul foglio quando hai creato l'amministratore.");
    if (!v) return; if (v.pin !== v.pin2) return toast("I due PIN non sono uguali", true);
    try { const nc = await g.resetAdminPin(v.code, v.pin); await g.login(g.data.settings.find((x) => x.id === "recovery").userId, v.pin); S.recovery = { code: nc }; render(); } catch (e) { toast(e.message, true); }
  },
  ackrec: () => { S.recovery = null; go("home"); },
  editcust: async (d) => { const c = g.data.customers.find((x) => x.id === d.id); const v = await ask("Modifica cliente", [{ name: "nome", label: "Nome", value: c.nome }, { name: "telefono", label: "Telefono", type: "tel", value: c.telefono }], "Salva"); if (v && (await run(() => g.editCustomer(d.id, v))) !== undefined) { toast("Cliente salvato"); render(); } },
  archivecust: async (d) => { const c = g.data.customers.find((x) => x.id === d.id); if (!(await confirmBox("Archiviare il cliente?", `${c.nome} sparisce dalle ricerche, ma lo storico resta.`, "Archivia"))) return; try { await g.archiveCustomer(d.id); toast("Cliente archiviato"); go("clienti"); } catch (e) { toast(e.message, true); } },
  digit: async (d) => {
    const k = d.d; if (k === "C") S.pin = ""; else if (k !== "OK") S.pin += k;
    if (k === "OK" || S.pin.length >= 8) {
      const r = await run(() => g.login(S.loginUser, S.pin)); S.pin = "";
      if (r) { S.loginUser = null; S.err = ""; go("home"); return; } S.err = "PIN non corretto o accesso bloccato per qualche secondo.";
    }
    render();
  },
  newcust: async () => { const v = await ask("Nuovo cliente", [{ name: "nome", label: "Nome" }, { name: "telefono", label: "Telefono (facoltativo)", type: "tel" }]); if (!v) return; const id = await run(() => g.addCustomer(v)); if (id) { toast("Cliente creato"); go("cliente", { id }); } },
  addriq: async (d) => { const cl = d.id ? g.data.customers.find((x) => x.id === d.id) : null; const v = await askPunti("Nuovo accumulo", cl ? cl.nome : "Cliente occasionale (senza nome)"); if (!v) return; const r = await run(() => g.addRiquadro({ customerId: d.id || null, punti: v.punti, fish: v.fish, nota: v.nota })); if (r) { toast("Accumulo registrato"); go("cliente", { id: d.id || null }); } },
  sottrai: async (d) => { const v = await ask("Sottrai punti", [{ name: "punti", label: "Quanti punti togliere", type: "number", mode: "numeric" }, { name: "motivo", label: "Motivo (es. peluche)" }], "Sottrai"); if (!v) return; if (await run(() => g.adjustRiquadro(d.id, -Math.abs(Number(v.punti)), v.motivo)) !== undefined) { toast("Punti sottratti"); render(); } },
  correggi: async (d) => { const v = await ask("Correzione manuale", [{ name: "punti", label: "Punti da aggiungere (+) o togliere (−)", type: "number" }, { name: "motivo", label: "Motivo obbligatorio" }], "Correggi"); if (!v) return; if (await run(() => g.adjustRiquadro(d.id, Number(v.punti), v.motivo, "correzione")) !== undefined) { toast("Correzione registrata"); render(); } },
  setfish: async (d) => { const v = await ask("Correggi buoni omaggio", [{ name: "fish", label: "Numero giusto di buoni omaggio", type: "number", mode: "numeric" }, { name: "motivo", label: "Motivo obbligatorio" }], "Correggi"); if (!v) return; if ((await run(() => g.setFish(d.id, v.fish, v.motivo))) !== undefined) { toast("Buoni omaggio corretti"); render(); } },
  importtext: async () => {
    const v = await ask("Importa un elenco di premi", [{ name: "t", label: "Una riga per premio: nome; punti; pezzi; categoria  (punti e pezzi si possono lasciare vuoti)", type: "textarea", rows: 8, value: "" }], "Importa", "Esempio:  Peluche delfino; 10000; 5; Peluche   oppure solo:  Cuffie wired");
    if (!v) return; const { rows, errors } = parsePrizeLines(v.t);
    if (!rows.length) return toast(errors.length ? `Riga ${errors[0].riga}: ${errors[0].msg}` : "Non ho trovato nessun premio", true);
    const r = await run(() => g.importPrizes(rows)); if (r === undefined) return;
    await confirmBox("Importazione fatta", `${r.creati} premi aggiunti${r.saltati.length ? `, ${r.saltati.length} già presenti (saltati)` : ""}${errors.length ? `. Righe da correggere: ${errors.map((e) => `${e.riga} (${e.msg})`).join(", ")}` : ""}${r.creati && rows.some((x) => !x.punti) ? ". Quelli senza punti sono “da completare”." : "."}`, "OK"); render();
  },
  importdraft: async () => {
    if (!(await confirmBox("Caricare la bozza dai video?", "Aggiunge circa 37 premi riconosciuti nei video, con foto provvisorie (dai fotogrammi). Senza punti né pezzi: li inserisci tu. I premi già presenti non vengono toccati.", "Carica la bozza"))) return;
    toast("Carico la bozza…");
    try {
      const base = new URL("data/bozza/", location.href), j = await (await fetch(new URL("lista.json", base))).json(), rows = [];
      for (const it of j.premi) {
        let foto = null; if (it.foto) { const blob = await (await fetch(new URL(it.foto, base))).blob(); foto = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); }); }
        rows.push({ nome: it.nome, categoria: it.categoria, descrizione: it.descrizione, foto });
      }
      const r = await g.importPrizes(rows); localStorage.setItem("nd_bozza_ok", "1");
      toast(`${r.creati} premi caricati${r.saltati.length ? `, ${r.saltati.length} già presenti` : ""}`); S.cat.stato = "completare"; render();
    } catch (e) { toast(e instanceof AppError ? e.message : "Non riesco a caricare la bozza: serve internet la prima volta.", true); }
  },
  openprize: (d) => { S.sheet = d.id; render(); },
  closesheet: () => { S.sheet = null; render(); },
  asstab: (d) => { S.ass.tab = d.v; render(); },
  assfilter: (d) => { S.ass[d.k] = d.v; render(); },
  assimport: async () => {
    toast("Carico le proposte…");
    try {
      const resp = await fetch(new URL("data/assistente/proposte.json", location.href), { cache: "no-store" });
      if (!resp.ok) throw new Error(`il file delle proposte non risponde (errore ${resp.status})`);
      const j = await resp.json(), r = proposteDaRicerca(j);
      const out = await g.importaProposte(r.proposte); S.ass.tab = "bozze"; S.ass.stato = "bozza"; render();
      await confirmBox("Proposte caricate", `${out.nuove} nuove bozze${out.fotoAggiunte ? `, ${out.fotoAggiunte} foto aggiunte alle bozze` : ""}${out.saltate.length ? `, ${out.saltate.length} già presenti (non toccate)` : ""}${r.errori.length + out.errori.length ? `, ${r.errori.length + out.errori.length} scartate perché non valide` : ""}. Sono solo bozze: controllale e approva quelle che ti piacciono. Ricerca del ${j.data || ""}.`, "Ho capito");
    } catch (e) { await confirmBox("Non sono riuscito a caricare le proposte", e instanceof AppError ? e.message : `Serve internet la prima volta. Dettaglio per Claude: ${e?.message || e}`, "Ho capito"); }
  },
  assadd: async () => { const t = document.getElementById("assrichieste")?.value || ""; const r = await run(() => g.aggiungiRichieste(t)); if (r === undefined) return; toast(`${r.nuove} da cercare${r.saltate.length ? `, ${r.saltate.length} già nella lista` : ""}`); S.ass.tab = "cerca"; render(); },
  assidea: async (d) => { const r = await run(() => g.aggiungiRichieste(d.v)); if (r === undefined) return; toast(r.nuove ? "Aggiunto alla lista da cercare" : "Già nella lista"); render(); },
  assexport: async () => { const dc = g.assistente.proposte.filter((p) => p.daCercare && p.stato === "bozza"); await download("premi-da-cercare.json", JSON.stringify({ data: new Date().toISOString().slice(0, 10), daCercare: dc.map((p) => p.nome) }, null, 1)); },
  assanalizza: async () => { try { S.ass.lista = (await (await fetch(new URL("data/bozza/lista.json", location.href))).json()).premi.map((p) => ({ id: p.id, nome: p.nome, categoria: p.categoria, foto: !!p.foto, punti: 0 })); render(); } catch { toast("Non riesco a leggere la lista: serve internet la prima volta.", true); } },
  assedit: async (d) => {
    const p = g.assistente.proposte.find((x) => x.id === d.id); if (!p) return;
    const v = await ask("Modifica la proposta", [{ name: "nome", label: "Nome (marca e modello)", value: p.nome }, { name: "categoria", label: "Categoria", value: p.categoria }, { name: "descrizione", label: "Descrizione (la vedranno i clienti: niente prezzi)", type: "textarea", rows: 3, value: p.descrizione }, { name: "valoreEuro", label: "Valore del prodotto in euro (solo per te)", mode: "decimal", value: p.valoreEuro ?? "" }, { name: "punti", label: "Punti scelti da te (vuoto = usa il calcolo)", type: "number", mode: "numeric", value: p.punti ?? "" }, { type: "photo", name: "foto", label: p.foto ? "Cambia la foto" : "Foto del prodotto esatto", value: p.foto }], "Salva", "Se scrivi i punti a mano, il calcolo dal valore non viene usato.");
    if (!v) return; const campi = { nome: v.nome, categoria: v.categoria, descrizione: v.descrizione, valoreEuro: v.valoreEuro, punti: v.punti }; if (v.foto) campi.foto = v.foto;
    if (await run(() => g.salvaProposta(d.id, campi))) { toast("Salvato"); render(); }
  },
  assapprove: async (d) => {
    const p = g.assistente.proposte.find((x) => x.id === d.id); if (!p) return; const pt = await g.puntiProposta(d.id).catch(() => null);
    if (!(await confirmBox("Approvare questo premio?", `Crea “${p.nome}” nel catalogo con ${pt ? fmt(pt) + " punti" : "punti da inserire"}, quantità 0: i pezzi li carichi tu dall'Inventario. ${p.foto ? "" : "Attenzione: manca la foto. "}Il prezzo in euro NON viene copiato nel catalogo.`, "Sì, approva"))) return;
    if (await run(() => g.approvaProposta(d.id))) { toast("Premio creato nel catalogo"); render(); }
  },
  assdiscard: async (d) => { if (await run(() => g.scartaProposta(d.id, true))) { toast("Scartata (puoi ripristinarla)"); render(); } },
  assrestore: async (d) => { if (await run(() => g.scartaProposta(d.id, false))) render(); },
  asssaveparams: async () => {
    const magg = {}; document.querySelectorAll("[data-magg]").forEach((i) => { magg[i.dataset.magg] = i.value === "" ? 0 : Number(i.value); });
    if (await run(() => g.salvaParametriAssistente({ arrotonda: document.getElementById("assarr").value, magg }))) { toast("Punti ricalcolati"); render(); }
  },
  catfilter: (d) => { S.cat[d.k] = d.v; render(); },
  catarch: () => { S.cat.archived = !S.cat.archived; render(); },
  invfilter: (d) => { S.inv[d.k] = d.v; render(); },
  newprize: async () => { const v = await ask("Nuovo premio", PRIZE_FIELDS(null), "Aggiungi premio", "Solo punti: il prezzo d'acquisto non va scritto da nessuna parte."); if (!v) return; const id = await run(() => g.addPrize(v)); if (id) { toast("Premio aggiunto "); render(); } },
  editprize: async (d) => { const p = g.data.prizes.find((x) => x.id === d.id); const v = await ask("Modifica premio", PRIZE_FIELDS(p), "Salva"); if (!v) return; const patch = { nome: v.nome, descrizione: v.descrizione, categoria: v.categoria, punti: v.punti, minimo: v.minimo }; if (v.foto) patch.foto = v.foto; if ((await run(() => g.editPrize(d.id, patch))) !== undefined) { if (p.bozza && Number(v.qta) > 0) await run(() => g.stockIn(d.id, v.qta, "Quantità iniziale")); toast("Premio salvato"); render(); } },
  archprize: async (d) => { const p = g.data.prizes.find((x) => x.id === d.id); if (!(await confirmBox(p.archiviato ? "Ripristinare il premio?" : "Archiviare il premio?", p.archiviato ? "Tornerà nel catalogo." : "Sparisce dal catalogo ma storico e pezzi restano salvati.", "Sì"))) return; if ((await run(() => g.setPrizeArchived(d.id, !p.archiviato))) !== undefined) { S.sheet = null; render(); } },
  stockin: async (d) => { const v = await ask("Carico merce", [{ name: "q", label: "Quanti pezzi sono arrivati", type: "number", mode: "numeric" }, { name: "m", label: "Nota (facoltativa)" }], "Carica"); if (v && (await run(() => g.stockIn(d.id, v.q, v.m))) !== undefined) { toast("Carico registrato"); render(); } },
  stockout: async (d) => { const v = await ask("Scarico merce", [{ name: "q", label: "Quanti pezzi togliere", type: "number", mode: "numeric" }, { name: "m", label: "Motivo (es. rotto, regalato)" }], "Scarica"); if (v && (await run(() => g.stockOut(d.id, v.q, v.m))) !== undefined) { toast("Scarico registrato"); render(); } },
  stockret: async (d) => { const v = await ask("Reso", [{ name: "q", label: "Quanti pezzi tornano", type: "number", mode: "numeric" }, { name: "m", label: "Nota (facoltativa)" }], "Registra reso"); if (v && (await run(() => g.stockReturn(d.id, v.q, v.m))) !== undefined) { toast("Reso registrato"); render(); } },
  stockfix: async (d) => { const p = g.data.prizes.find((x) => x.id === d.id); const v = await ask("Correggi quantità", [{ name: "q", label: `Quanti pezzi ci sono davvero? (ora: ${p.qta})`, type: "number", mode: "numeric" }, { name: "m", label: "Motivo obbligatorio" }], "Correggi"); if (v && (await run(() => g.stockCorrect(d.id, v.q, v.m))) !== undefined) { toast("Quantità corretta"); render(); } },
  deliver: async (d) => { const p = g.data.prizes.find((x) => x.id === d.id); if (!(await confirmBox("Consegnare il premio?", `1 × ${p.nome} (${fmt(p.punti)} punti). Il pezzo viene tolto dal magazzino.`, "Sì, consegna"))) return; if ((await run(() => g.deliverPrize(d.id, { voucherId: S.deliver }))) !== undefined) { if (S.deliver) S.dlist.push({ nome: p.nome, punti: p.punti }); toast("Consegnato "); render(); } },
  startdeliver: (d) => { S.deliver = d.vid; S.dlist = []; go("catalogo"); S.deliver = d.vid; render(); },
  emetti: async (d) => { const r = g.data.riquadri.find((x) => x.id === d.id); if (!(await confirmBox("Emettere il buono?", `Il buono avrà tutti i ${fmt(r.residuo)} punti di questo riquadro.`, "Emetti buono"))) return; const id = await run(() => g.issueVoucher(d.id)); if (id) { toast("Buono emesso "); go("buono", { id }); } },
  print: () => window.print(),
  cancelv: async (d) => { const v = await ask("Annulla buono", [{ name: "motivo", label: "Motivo obbligatorio" }], "Annulla buono", "I punti tornano nel riquadro."); if (!v) return; if ((await run(() => g.cancelVoucher(d.id, v.motivo))) !== undefined) { toast("Buono annullato"); render(); } },
  redeem: async (d) => {
    const code = parseVoucherCode(d.code === "#" ? document.getElementById("code").value : d.code); if (!code.trim()) return toast("Scrivi il codice", true);
    await g.refresh(); const v0 = g.findVoucher(code);
    if (v0 && !(await confirmBox("Convalidare questo buono?", `${v0.codice} — ${fmt(v0.punti)} punti. Dopo la conferma non si potrà più usare.`, "Sì, convalida"))) return;
    try { const v = await g.redeemVoucher(code); toast("Buono convalidato "); go("scan", { res: { kind: "done", vid: v.id, ok: true, html: `<b>${ic("check")} CONVALIDATO</b><br>${esc(v.codice)} · ${fmt(v.punti)} punti` } }); }
    catch (e) { if (!(e instanceof AppError)) throw e; go(d.from === "scan" ? "scan" : "convalida", { res: { kind: "error", msg: e.message, ok: false, html: `${ic("x")} ${esc(e.message)}` } }); }
  },
  usecoupon: async (d) => {
    try { const r = await g.redeemCoupon(d.cid, d.uid); toast("Coupon segnato come usato "); go("scan", { res: { kind: "couponDone", titolo: r.coupon.titolo, cliente: r.cliente } }); }
    catch (e) { if (!(e instanceof AppError)) throw e; go("scan", { res: { kind: "error", msg: e.message } }); }
  },
  svuotaerrori: () => { localStorage.removeItem("nd_errori"); render(); },
  onsync: async () => { toast("Sincronizzo…"); const st = await online.sync(true); toast(st.errore ? "Non è andata: " + online.line() : "Fatto ", !!st.errore); render(); },
  onclear: async () => { if (!(await confirmBox("Scollegare?", "I clienti non vedranno più aggiornamenti finché non ricolleghi.", "Sì, scollega"))) return; online.clearCfg(); render(); },
  onforget: async (d) => { const c = g.data.customers.find((x) => x.id === d.id); if (!(await confirmBox("Rimuovere questo iscritto?", `${c?.nome}: cancello nome, email e consensi online. Lo storico dei punti resta, senza dati personali.`, "Sì, rimuovi"))) return; if ((await run(() => g.forgetMember(d.id))) !== undefined) { toast("Rimosso"); online.sync().then(render).catch(() => {}); render(); } },
  newuser: async () => { const v = await ask("Nuovo utente", [{ name: "nome", label: "Nome" }, { name: "pin", label: "PIN — lascia VUOTO: lo sceglie la persona al primo accesso", type: "password", mode: "numeric" }, { name: "ruolo", label: "Ruolo", type: "select", options: [["operatore", "Operatore"], ["admin", "Amministratore"]] }], "Crea"); if (!v) return; if (await run(() => g.addUser(v)) ) { toast("Utente creato"); render(); } },
  pinuser: async (d) => { const v = await ask("Nuovo PIN", [{ name: "pin", label: "PIN (4-8 numeri)", type: "password", mode: "numeric" }]); if (!v) return; await run(() => g.changePin(d.id, v.pin)).then((r) => r !== undefined && toast("PIN cambiato")); },
  toggleuser: async (d) => { const u = g.data.users.find((x) => x.id === d.id); await run(() => g.setUserActive(d.id, !u.attivo)); render(); },
  backup: async () => {
    const json = await run(() => g.exportBackup()); if (!json) return;
    const name = `backup-nd-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.json`, file = new File([json], name, { type: "application/json" });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: "Backup Night and Day" }); ab.noteFileSaved(); toast("Backup salvato "); return render(); } }
    catch (e) { if (e.name === "AbortError") return; } // annullato dall'utente
    await download(name, json); ab.noteFileSaved(); toast("Backup scaricato "); render();
  },
  cloudnow: async () => { toast("Salvo su Drive…"); const ok = await ab.cloudBackup({ force: true }); toast(ok ? "Salvato su Drive " : "Non riuscito: " + (ab.status().cloudError || "controlla internet"), !ok); render(); },
  gentoken: () => { const a = crypto.getRandomValues(new Uint8Array(18)); const t = [...a].map((b) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join(""); const f = document.querySelector("form[data-form=cloud] [name=token]"); f.type = "text"; f.value = t; toast("Codice generato: copialo anche nello script di Google"); },
  resetall: async () => {
    const v = await ask("Azzerare TUTTO?", [{ name: "w", label: "Per confermare scrivi: AZZERA" }, { name: "pin", label: "Il tuo PIN", type: "password", mode: "numeric" }], "Azzera tutto", "Verranno cancellati clienti, punti, buoni, premi e utenti. Ti scarico prima una copia di sicurezza.");
    if (!v) return; if (v.w.trim().toUpperCase() !== "AZZERA") return toast("Non hai scritto AZZERA", true);
    try { const sic = await g.resetEverything(v.pin); await download("copia-sicurezza-prima-dell-azzeramento.json", sic); await ab.forgetAll(); localStorage.removeItem("nd_bozza_ok"); S.loginUser = null; S.recovery = null; S.view = "home"; S.sheet = null; toast("Tutto azzerato. Si riparte da zero."); render(); }
    catch (e) { toast(e.message, true); }
  },
  restoresnap: async (d) => {
    if (!(await confirmBox("Tornare a questa copia?", "I dati attuali verranno sostituiti. Prima ti scarico una copia di sicurezza di quelli di adesso.", "Ripristina"))) return;
    const json = await ab.getSnap(d.id); if (!json) return toast("Copia non trovata", true);
    const sic = await run(() => g.importBackup(json)); if (sic) { await download("copia-sicurezza-prima-del-ripristino.json", sic); toast("Copia ripristinata. Rientra con il PIN."); S.loginUser = null; go("home"); }
  },
  restore: () => document.getElementById("rf").click(),
};
document.addEventListener("click", (e) => {
  if (e.target.classList?.contains("sheetbg")) { S.sheet = null; render(); return; }
  const el = e.target.closest("[data-go],[data-act]"); if (!el) return;
  if (el.dataset.go) return go(el.dataset.go, { id: el.dataset.id || null, rid: el.dataset.rid });
  const f = ACT[el.dataset.act]; if (f) run(() => f(el.dataset));
});
document.addEventListener("change", async (e) => {
  if (e.target.id !== "rf") return;
  const file = e.target.files[0]; if (!file) return;
  e.target.value = "";
  const txt = await file.text();
  if (!(await confirmBox("Ripristinare il backup?", "I dati attuali verranno sostituiti. Prima ti scarico una copia di sicurezza di quelli di adesso.", "Ripristina"))) return;
  const wasEmpty = g.needsSetup; // archivio vuoto: non c'è niente da salvare prima di ripristinare
  const sic = await run(() => (wasEmpty ? g.restoreOnSetup(txt) : g.importBackup(txt)));
  if (sic) { if (!wasEmpty) await download("copia-sicurezza-prima-del-ripristino.json", sic); toast("Backup ripristinato. Rientra con il PIN."); S.loginUser = null; go("home"); }
});
document.addEventListener("submit", async (e) => {
  e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f));
  if (f.dataset.form === "setup") {
    const showErr = (m) => { let e = f.querySelector(".err"); if (!e) { e = document.createElement("div"); e.className = "err"; f.querySelector("p").before(e); } e.textContent = m; }; // senza svuotare i campi
    if (d.pin !== d.pin2) return showErr("I due PIN non sono uguali.");
    try { const code = await g.createFirstAdmin(d.nome, d.pin); await g.login(g.data.users[0].id, d.pin); S.recovery = { code }; render(); } catch (x) { showErr(x.message); }
  } else if (f.dataset.form === "cloud") {
    ab.setCloud(d.url, d.token); if (!ab.cloudConfigured) { toast("Scrivi indirizzo e codice", true); return render(); }
    try { await ab.ping(); toast("Collegamento riuscito "); ab.markChange(); ab.run({ force: true }).then(render); } catch (x) { toast(x.message, true); }
    render();
  } else if (f.dataset.form === "online") {
    online.setCfg(d); if (!online.configured) { toast("Compila tutti i campi", true); return render(); }
    const m = await online.test(); if (m) { toast(m, true); return render(); }
    toast("Collegamento riuscito "); online.sync().then(render).catch(() => {}); render();
  } else if (f.dataset.form === "settings") { if ((await run(() => g.saveSettings(d))) !== undefined) toast("Impostazioni salvate"); render(); }
});

// ---------- avvio ----------
const vAttesa = () => `<h1>Sto aggiornando i dati…</h1><div class="card"><p>Su questo telefono (o iPad) c'è <b>un'altra scheda o finestra</b> con questa app ancora aperta, e blocca l'aggiornamento.</p><p><b>Chiudi le altre schede di Safari</b> con questa app (e l'app sulla schermata Home, se è aperta): questa pagina riparte da sola.</p><p class="mut">I tuoi dati non sono stati toccati.</p></div>`;
const vErroreAvvio = (e) => `<h1>L'app non riesce a partire</h1><div class="card"><p>Chiudi tutte le schede di Safari con questa app e riprova.</p><p class="mut">Dettaglio per Riccardo: ${esc(e?.message || e)}</p><p><a class="btn pri" href="./">Riprova</a></p></div>`;
(async () => {
  g.db.onBlocked = () => { if (!window.__ndAvviata) $app.innerHTML = vAttesa(); };
  try { await g.init(); } catch (e) { console.error(e); $app.innerHTML = vErroreAvvio(e); return; }
  caches?.keys?.().then((k) => { S.versione = (k.find((x) => x.startsWith("nd-gest-")) || "").replace("nd-gest-", "versione "); }).catch(() => {});
  if (navigator.storage?.persist) navigator.storage.persist().then((v) => { S.persisted = v; }).catch(() => {});
  window.addEventListener("online", () => ab.run().then(() => S.view === "home" && g.user && render()).catch(() => {}));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") ab.run().catch(() => {}); });
  online.start(() => { if (S.view === "online" || S.view === "home") render(); });
  ab.run().catch(() => {}); // all'avvio: se c'è qualcosa da salvare, lo salva
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  render(); window.__ndAvviata = true;
})();
