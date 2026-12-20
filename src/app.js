import { Gestionale, AppError } from "./core.js";
import { IdbDb } from "./db.js";
import qrcode from "./vendor/qrcode.mjs";
import { inLettere } from "./lettere.js";

const g = new Gestionale(new IdbDb());
const $app = document.getElementById("app");
const S = { view: "home", p: {}, pin: "", loginUser: null, err: "", q: "" };
window.__g = g; // per i test automatici

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => String(Math.trunc(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, "."); // 3.000 sempre, anche sotto 10.000
const dt = (ts) => new Date(ts).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" });
const qrSvg = (text) => { const q = qrcode(0, "M"); q.addData(text); q.make(); const n = q.getModuleCount(); let d = "";
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 3},${r + 3}h1v1h-1z`;
  return `<svg class="qr" viewBox="0 0 ${n + 6} ${n + 6}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`; };
const go = (view, p = {}) => { stopScan(); S.view = view; S.p = p; S.err = ""; render(); window.scrollTo(0, 0); };
function toast(msg, bad) { const t = document.getElementById("toast"); t.textContent = msg; t.className = "show" + (bad ? " bad" : ""); clearTimeout(toast.t); toast.t = setTimeout(() => (t.className = ""), 2600); }
async function run(fn) { try { const r = await fn(); return r; } catch (e) { if (e instanceof AppError) toast(e.message, true); else { console.error(e); toast("Errore: " + e.message, true); } return undefined; } }

/** finestra con campi; ritorna i valori oppure null se annullata */
function ask(title, fields, ok = "Conferma", note = "") {
  return new Promise((res) => {
    const m = document.createElement("div"); m.className = "modal";
    m.innerHTML = `<div><h2>${esc(title)}</h2>${note ? `<p class="mut">${esc(note)}</p>` : ""}${fields.map((f) => `<label>${esc(f.label)}</label>${f.type === "select"
      ? `<select name="${f.name}">${f.options.map((o) => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join("")}</select>`
      : `<input name="${f.name}" type="${f.type || "text"}" ${f.mode ? `inputmode="${f.mode}"` : ""} value="${esc(f.value ?? "")}" autocomplete="off">`}`).join("")}
      <div class="row" style="margin-top:18px"><button class="btn ghost" data-x="0">Annulla</button><span class="sp"></span><button class="btn pri" data-x="1">${esc(ok)}</button></div></div>`;
    document.body.appendChild(m);
    m.querySelector("input,select")?.focus();
    m.onclick = (e) => {
      const x = e.target.dataset?.x; if (x === undefined && e.target !== m) return;
      const out = x === "1" ? Object.fromEntries([...m.querySelectorAll("input,select")].map((i) => [i.name, i.value])) : null;
      m.remove(); res(out);
    };
  });
}
const confirmBox = async (t, note, ok = "Sì, conferma") => !!(await ask(t, [], ok, note));

// ---------- schermate ----------
const top = (title, back = "home") => `<div class="top">${back ? `<button class="btn sm ghost" data-go="${back}">‹ Indietro</button>` : ""}<div class="t">${esc(title)}</div><span class="who">${esc(g.user?.nome || "")}</span>${g.user ? `<button class="btn sm ghost" data-act="logout">Esci</button>` : ""}</div>`;
const err = () => (S.err ? `<div class="err">${esc(S.err)}</div>` : "");

function vSetup() {
  return `<h1>Benvenuto 👋</h1><div class="card"><p>Prima volta: crea l'<b>amministratore</b> (tu). Poi potrai aggiungere gli altri con il loro PIN.</p>
  <form data-form="setup"><label>Il tuo nome</label><input name="nome" value="Riki" autocomplete="off"><label>Scegli un PIN (4-8 numeri)</label><input name="pin" type="password" inputmode="numeric" autocomplete="off"><label>Ripeti il PIN</label><input name="pin2" type="password" inputmode="numeric" autocomplete="off">
  ${err()}<p><button class="btn pri" style="width:100%">Crea e inizia</button></p></form></div>`;
}
function vLogin() {
  const users = g.data.users.filter((u) => u.attivo);
  if (!S.loginUser) return `<h1>${esc(g.settings.nomeAttivita)}</h1><p class="mut">Chi sei?</p><div class="users">${users.map((u) => `<button class="big" data-act="pickuser" data-id="${u.id}"><b>${esc(u.nome)}</b><span>${u.ruolo === "admin" ? "Amministratore" : "Operatore"}</span></button>`).join("")}</div>`;
  const u = users.find((x) => x.id === S.loginUser);
  return `<div class="top"><button class="btn sm ghost" data-act="pickuser" data-id="">‹ Cambia</button><div class="t">${esc(u?.nome)}</div></div><p class="dots">${"●".repeat(S.pin.length) || "&nbsp;"}</p>${err()}
  <div class="pin">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="btn" data-act="digit" data-d="${n}">${n}</button>`).join("")}<button class="btn" data-act="digit" data-d="C">C</button><button class="btn" data-act="digit" data-d="0">0</button><button class="btn pri" data-act="digit" data-d="OK">OK</button></div>`;
}
function vHome() {
  const isA = g.user.ruolo === "admin";
  const aperti = g.data.riquadri.filter((r) => r.stato === "aperto").length;
  const disp = g.data.vouchers.filter((v) => v.kind === "premio" && g.voucherStatus(v) === "disponibile").length;
  const B = (v, t, s, cls = "", dis = false) => `<button class="big ${cls}" ${dis ? "disabled" : `data-go="${v}"`}><b>${t}</b><span>${s}</span></button>`;
  return `${top(g.settings.nomeAttivita, "")}<div class="grid">
  ${B("nuovo", "➕ Nuovo accumulo", "Aggiungi punti a un cliente")}
  ${B("scan", "📷 Scansiona QR", "Vedi punti e omaggi del cliente", "gold")}
  ${B("convalida", "⌨️ Scrivi il codice", "Se il QR non si legge")}
  ${B("clienti", "👥 Punti e buoni", `${aperti} riquadri aperti · ${disp} buoni disponibili`)}
  ${B("storico", "🕘 Storico operazioni", "Tutto quello che è stato fatto")}
  ${B("x", "🎁 Catalogo premi", "Arriva nella Fase 4", "", true)}
  ${B("x", "📦 Inventario", "Arriva nella Fase 4", "", true)}
  ${isA ? B("impostazioni", "⚙️ Impostazioni", "Utenti, conversione, backup") : ""}</div>`;
}
function riqCard(r, canAdmin) {
  const v = r.voucherId ? g.data.vouchers.find((x) => x.id === r.voucherId) : null;
  const tag = { aperto: `<span class="tag ok">Aperto</span>`, convertito: `<span class="tag y">In buono</span>`, esaurito: `<span class="tag">Esaurito</span>` }[r.stato];
  return `<div class="card sub"><div class="row"><div><div class="pts">${fmt(r.residuo)} <small class="eur">su ${fmt(r.iniziale)}</small></div><div class="mut">${dt(r.creato)}${r.nota ? " · " + esc(r.nota) : ""}${r.fish ? ` · <span class="tag y">🎁 ${r.fish} buoni omaggio</span>` : ""}</div></div><span class="sp"></span>${tag}</div>
  ${v ? `<p>Buono <b>${esc(v.codice)}</b> — ${statusTag(v)}</p>` : ""}
  <div class="row">${r.stato === "aperto" ? `<button class="btn ok" data-act="emetti" data-id="${r.id}">🎟️ Emetti buono</button><button class="btn" data-act="sottrai" data-id="${r.id}">➖ Sottrai punti</button>${canAdmin ? `<button class="btn ghost" data-act="correggi" data-id="${r.id}">✏️ Correggi</button>` : ""}` : ""}${canAdmin ? `<button class="btn ghost" data-act="setfish" data-id="${r.id}">🎁 Correggi omaggi</button>` : ""}
  ${v ? `<button class="btn" data-go="buono" data-id="${v.id}">Apri buono</button>` : ""}<button class="btn ghost" data-go="storico" data-rid="${r.id}">Storico</button></div></div>`;
}
const statusTag = (v) => { const s = g.voucherStatus(v); return `<span class="tag ${s === "disponibile" ? "ok" : s === "utilizzato" ? "" : "bad"}">${s[0].toUpperCase() + s.slice(1)}</span>`; };

function vClienti() {
  const list = g.searchCustomers(S.q);
  const occ = g.data.riquadri.filter((r) => !r.customerId && r.stato === "aperto");
  return `${top("Punti e buoni")}<div class="row"><input id="q" placeholder="🔍 Cerca cliente…" value="${esc(S.q)}" style="flex:1"><button class="btn pri" data-act="newcust">➕ Nuovo cliente</button></div>
  <div class="card"><div class="row"><div><h3>Clienti occasionali (senza nome)</h3><span class="mut">${occ.length} riquadri aperti</span></div><span class="sp"></span><div class="pts">${fmt(g.balance(null))}</div><button class="btn" data-go="cliente" data-id="">Apri</button></div></div>
  ${list.map((c) => `<div class="card"><div class="row"><div><h3>${esc(c.nome)}</h3><span class="mut">${esc(c.telefono)}</span></div><span class="sp"></span><div class="pts">${fmt(g.balance(c.id))}</div><button class="btn" data-go="cliente" data-id="${c.id}">Apri</button></div></div>`).join("") || `<p class="mut">Nessun cliente trovato.</p>`}`;
}
function vCliente() {
  const id = S.p.id || null, c = id ? g.data.customers.find((x) => x.id === id) : null;
  const rs = g.data.riquadri.filter((r) => (r.customerId ?? null) === id).sort((a, b) => b.creato - a.creato);
  return `${top(c ? c.nome : "Clienti occasionali", "clienti")}<div class="card"><div class="row"><div><div class="pts">${fmt(g.balance(id))} punti</div><div class="eur">somma dei riquadri aperti</div>${g.fishTotal(id) ? `<div class="eur">🎁 ${g.fishTotal(id)} buoni omaggio in totale${g.user.ruolo === "admin" && id ? ` · spesa stimata ${g.spesaCliente(id).toLocaleString("it-IT")} €` : ""}</div>` : ""}</div><span class="sp"></span><button class="btn pri" data-act="addriq" data-id="${id || ""}">➕ Nuovo accumulo</button></div></div>
  <h2>Riquadri (ogni accumulo è separato)</h2>${rs.map((r) => riqCard(r, g.user.ruolo === "admin")).join("") || `<p class="mut">Ancora nessun accumulo.</p>`}`;
}
function vNuovo() {
  const list = g.searchCustomers(S.q);
  return `${top("Nuovo accumulo")}<p class="mut">Per chi sono i punti?</p><button class="big gold" style="width:100%;min-height:90px" data-act="addriq" data-id=""><b>Cliente occasionale</b><span>Senza nome, nessuna registrazione</span></button>
  <h2>Oppure un cliente registrato</h2><div class="row"><input id="q" placeholder="🔍 Cerca…" value="${esc(S.q)}" style="flex:1"><button class="btn" data-act="newcust">➕ Nuovo</button></div>
  ${list.map((c) => `<div class="card"><div class="row"><b>${esc(c.nome)}</b><span class="sp"></span><span class="pts" style="font-size:24px">${fmt(g.balance(c.id))}</span><button class="btn pri" data-act="addriq" data-id="${c.id}">Aggiungi punti</button></div></div>`).join("")}`;
}
function vBuono() {
  const v = g.data.vouchers.find((x) => x.id === S.p.id); if (!v) return top("Buono") + "<p>Buono non trovato.</p>";
  const canCancel = g.user.ruolo === "admin" && v.stato === "disponibile";
  return `${top("Buono premio", "clienti")}<div class="card" style="text-align:center"><div class="eur">${esc(g.settings.nomeAttivita)}</div><div class="pts" style="font-size:56px">${fmt(v.punti)} punti</div>
  <div class="qrbox">${qrSvg(v.codice)}</div><p class="code">${esc(v.codice)}</p><p>${statusTag(v)}</p><p class="mut">Emesso: ${dt(v.emesso)}${v.scade ? " · Scade: " + dt(v.scade) : ""}${v.usato ? `<br>Utilizzato: ${dt(v.usato)} (${esc(v.usatoDa)})` : ""}${v.motivo ? `<br>${esc(v.motivo)}` : ""}</p>
  <div class="row" style="justify-content:center"><button class="btn pri" data-act="print">🖨️ Stampa / PDF</button>${v.stato === "disponibile" ? `<button class="btn ok" data-act="redeem" data-code="${esc(v.codice)}">✅ Convalida ora</button>` : ""}${canCancel ? `<button class="btn bad" data-act="cancelv" data-id="${v.id}">Annulla buono</button>` : ""}</div>
  <p class="mut" style="font-size:14px">Stampa termica diretta: la sceglieremo insieme alla stampante. Intanto si può stampare con la stampa normale o salvare in PDF.</p></div>
  <div class="tk"><div class="ticket"><div class="tf">
   <div class="tl"><img src="assets/logo-termica.png" alt=""></div>
   <div class="tm"><div class="tn">NIGHT AND DAY</div><div class="ts">di Berto e Riki Claudi</div>${g.settings.emailBuono ? `<div class="te">${esc(g.settings.emailBuono)}</div>` : ""}
    <div class="tbox"><span class="tv">${fmt(v.punti)}</span><span class="tpl">PUNTI</span></div><div class="tbox tw">${esc(inLettere(v.punti))}</div></div>
   <div class="tr">${qrSvg(v.codice)}<div class="c">${esc(v.codice)}</div></div></div>
   <div class="tx">${esc(g.settings.testoBuono || "")}${v.scade ? " · Scade " + dt(v.scade) : ""}</div></div></div></div>`;
}
function vConvalida() {
  return `${top("Convalida buono")}<div class="card"><label>Codice del buono (es. ND-ABCD-EFGH)</label><input id="code" autocapitalize="characters" autocomplete="off" placeholder="ND-····-····" style="font-size:26px;text-transform:uppercase">
  <p><button class="btn ok" style="width:100%" data-act="redeem" data-code="#">Controlla e convalida</button></p>${S.p.res ? `<div class="${S.p.res.ok ? "card sub" : "err"}">${S.p.res.html}</div>` : ""}</div>`;
}
const TIPI = { accumulo: "Accumulo", sottrazione: "Sottrazione", correzione: "Correzione", buono_emesso: "Buono emesso", buono_utilizzato: "Buono utilizzato", buono_annullato: "Buono annullato", giallo_emesso: "Giallo emesso", cliente_creato: "Nuovo cliente", utente_creato: "Nuovo utente", utente_attivato: "Utente attivato", utente_disattivato: "Utente disattivato", pin_cambiato: "PIN cambiato", impostazioni: "Impostazioni", fish_corrette: "Buoni omaggio corretti" };
function vStorico() {
  const es = g.history({ riquadroId: S.p.rid, limit: 300 });
  return `${top(S.p.rid ? "Storico del riquadro" : "Storico operazioni", S.p.rid ? "clienti" : "home")}<div class="card"><table><tr><th>Quando</th><th>Cosa</th><th>Punti</th><th>Chi</th><th>Dettagli</th></tr>${es.map((e) => `<tr><td>${dt(e.ts)}</td><td>${esc(TIPI[e.type] || e.type)}</td><td>${e.delta ? (e.delta > 0 ? "+" : "") + fmt(e.delta) : ""}</td><td>${esc(e.userName)}</td><td>${esc(e.note || "")}</td></tr>`).join("") || `<tr><td colspan=5 class="mut">Ancora niente.</td></tr>`}</table></div>`;
}
function vImpostazioni() {
  const s = g.settings;
  return `${top("Impostazioni")}<div class="card"><h2>Attività e punti</h2><form data-form="settings"><label>Nome attività</label><input name="nomeAttivita" value="${esc(s.nomeAttivita)}"><label>Quanti punti per 1 euro (uso interno: non viene mai mostrato)</label><input name="puntiPerEuro" type="number" inputmode="numeric" value="${s.puntiPerEuro}"><label>I buoni scadono dopo… giorni (0 = mai)</label><input name="scadenzaGiorni" type="number" inputmode="numeric" value="${s.scadenzaGiorni}"><label>Email sul buono stampato</label><input name="emailBuono" value="${esc(s.emailBuono ?? "")}"><label>Scritta in fondo al buono stampato</label><input name="testoBuono" value="${esc(s.testoBuono ?? "")}"><label>Euro spesi per 1 buono omaggio (uso interno)</label><input name="euroPerFish" type="number" inputmode="numeric" value="${s.euroPerFish ?? 5}"><p><button class="btn pri">Salva</button></p></form></div>
  <div class="card"><div class="row"><h2 style="margin:0">Utenti</h2><span class="sp"></span><button class="btn pri sm" data-act="newuser">➕ Aggiungi</button></div><table>${g.data.users.map((u) => `<tr><td><b>${esc(u.nome)}</b> <span class="mut">${u.ruolo === "admin" ? "amministratore" : "operatore"}${u.attivo ? "" : " · disattivato"}</span></td><td style="text-align:right"><button class="btn sm ghost" data-act="pinuser" data-id="${u.id}">Cambia PIN</button> <button class="btn sm ghost" data-act="toggleuser" data-id="${u.id}">${u.attivo ? "Disattiva" : "Riattiva"}</button></td></tr>`).join("")}</table></div>
  <div class="card"><h2>Backup</h2><p class="mut">Salva una copia di tutti i dati. Fallo ogni sera: se l'iPad si rompe, i dati stanno nel file. ${lastBackupText()}</p><div class="row"><button class="btn pri" data-act="backup">💾 Salva backup adesso</button><button class="btn" data-act="restore">♻️ Ripristina da file</button></div><input type="file" id="rf" accept=".json" hidden></div>`;
}
const lastBackupText = () => { const t = localStorage.getItem("nd_last_backup"); return t ? `Ultimo backup: ${dt(Number(t))}.` : "<b>Non hai ancora fatto nessun backup.</b>"; };

function vScan() {
  const r = S.p.res;
  if (!r) return `${top("Scansiona il QR")}<div class="card"><div class="camwrap"><video id="cam" playsinline muted></video><div class="frame"></div></div><p id="camMsg" class="mut" style="text-align:center">Inquadra il QR Code del buono del cliente…</p><p style="text-align:center"><button class="btn" data-go="convalida">⌨️ Scrivo il codice a mano</button></p></div>`;
  if (r.kind === "done") return `${top("Scansiona il QR")}<div class="card sub" style="text-align:center"><div class="pts">✅ CONVALIDATO</div><p>${r.html}</p><button class="btn pri" data-go="scan">📷 Scansiona il prossimo</button></div>`;
  if (r.kind === "unknown") return `${top("Scansiona il QR")}<div class="err" style="text-align:center;font-size:22px">❌ Buono non riconosciuto<br><small>Potrebbe essere falso. Codice letto: ${esc(r.code)}</small></div><p style="text-align:center"><button class="btn pri" data-go="scan">📷 Riprova</button></p>`;
  if (r.kind === "error") return `${top("Scansiona il QR")}<div class="err" style="text-align:center;font-size:22px">❌ ${esc(r.msg)}</div><p style="text-align:center"><button class="btn pri" data-go="scan">📷 Scansiona di nuovo</button></p>`;
  const x = r.look, ok = x.stato === "disponibile";
  return `${top("Cliente")}<div class="card" style="text-align:center"><div class="eur">${esc(x.cliente || "Cliente occasionale")}${x.nota ? " · " + esc(x.nota) : ""}</div>
   <div class="pts" style="font-size:64px">${fmt(x.punti)} punti</div><div class="pts" style="font-size:40px;color:#fff">🎁 ${fmt(x.omaggio)} buoni omaggio</div>
   <p><span class="tag ${ok ? "ok" : "bad"}" style="font-size:20px">${x.stato === "disponibile" ? "Buono valido" : x.stato === "utilizzato" ? "GIÀ UTILIZZATO " + dt(x.voucher.usato) : x.stato.toUpperCase()}</span></p><p class="mut">${esc(x.voucher.codice)}</p>
   <div class="row" style="justify-content:center">${ok ? `<button class="btn ok" style="min-height:64px;font-size:22px" data-act="redeem" data-code="${esc(x.voucher.codice)}" data-from="scan">✅ Convalida buono</button>` : ""}<button class="btn" data-go="scan">📷 Scansiona un altro</button></div></div>`;
}
let scanStream = null, scanRaf = 0;
function stopScan() { clearTimeout(scanRaf); scanStream?.getTracks().forEach((t) => t.stop()); scanStream = null; }
async function startScan() {
  const video = document.getElementById("cam"), msg = document.getElementById("camMsg"); if (!video) return;
  try { scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }); }
  catch (e) { msg.innerHTML = "📵 Non riesco ad aprire la fotocamera. Controlla il permesso (Impostazioni iPad → Safari → Fotocamera) oppure scrivi il codice a mano."; return; }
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
function onScan(code) {
  let res; try { const look = g.lookupVoucher(code); res = look ? { kind: "info", look } : { kind: "unknown", code }; } catch (e) { res = { kind: "error", msg: e.message }; }
  navigator.vibrate?.(60);
  go("scan", { res });
}
const VIEWS = { home: vHome, nuovo: vNuovo, clienti: vClienti, cliente: vCliente, buono: vBuono, convalida: vConvalida, scan: vScan, storico: vStorico, impostazioni: vImpostazioni };
function render() {
  let html;
  if (g.needsSetup) html = vSetup();
  else if (!g.user) html = vLogin();
  else {
    let v = S.view;
    if (v === "impostazioni" && g.user.ruolo !== "admin") v = "home";
    html = (VIEWS[v] || vHome)();
  }
  $app.innerHTML = html;
  if (!g.needsSetup && g.user && S.view === "scan" && !S.p.res) setTimeout(startScan, 0);
  const q = document.getElementById("q");
  if (q) q.oninput = () => { S.q = q.value; const pos = q.selectionStart; render(); const n = document.getElementById("q"); n.focus(); n.setSelectionRange(pos, pos); };
}

// ---------- azioni ----------
async function download(name, text) {
  const blob = new Blob([text], { type: "application/json" }); const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const ACT = {
  logout: () => { g.logout(); S.pin = ""; S.loginUser = null; go("home"); },
  pickuser: (d) => { S.loginUser = d.id || null; S.pin = ""; S.err = ""; render(); },
  digit: async (d) => {
    const k = d.d; if (k === "C") S.pin = ""; else if (k !== "OK") S.pin += k;
    if (k === "OK" || S.pin.length >= 8) {
      const r = await run(() => g.login(S.loginUser, S.pin)); S.pin = "";
      if (r) { S.loginUser = null; S.err = ""; go("home"); return; } S.err = "PIN non corretto o accesso bloccato per qualche secondo.";
    }
    render();
  },
  newcust: async () => { const v = await ask("Nuovo cliente", [{ name: "nome", label: "Nome" }, { name: "telefono", label: "Telefono (facoltativo)", type: "tel" }]); if (!v) return; const id = await run(() => g.addCustomer(v)); if (id) { toast("Cliente creato"); go("cliente", { id }); } },
  addriq: async (d) => { const v = await ask("Nuovo accumulo", [{ name: "punti", label: "Punti totalizzati", type: "number", mode: "numeric" }, { name: "fish", label: "Buoni omaggio (gialli) usati in questa giocata — interno", type: "number", mode: "numeric", value: "0" }, { name: "nota", label: "Nota (facoltativa: es. sabato sera)" }], "Aggiungi"); if (!v) return; const r = await run(() => g.addRiquadro({ customerId: d.id || null, punti: v.punti, fish: v.fish, nota: v.nota })); if (r) { toast("Accumulo registrato ✔"); go("cliente", { id: d.id || null }); } },
  sottrai: async (d) => { const v = await ask("Sottrai punti", [{ name: "punti", label: "Quanti punti togliere", type: "number", mode: "numeric" }, { name: "motivo", label: "Motivo (es. peluche)" }], "Sottrai"); if (!v) return; if (await run(() => g.adjustRiquadro(d.id, -Math.abs(Number(v.punti)), v.motivo)) !== undefined) { toast("Punti sottratti"); render(); } },
  correggi: async (d) => { const v = await ask("Correzione manuale", [{ name: "punti", label: "Punti da aggiungere (+) o togliere (−)", type: "number" }, { name: "motivo", label: "Motivo obbligatorio" }], "Correggi"); if (!v) return; if (await run(() => g.adjustRiquadro(d.id, Number(v.punti), v.motivo, "correzione")) !== undefined) { toast("Correzione registrata"); render(); } },
  setfish: async (d) => { const v = await ask("Correggi buoni omaggio", [{ name: "fish", label: "Numero giusto di buoni omaggio", type: "number", mode: "numeric" }, { name: "motivo", label: "Motivo obbligatorio" }], "Correggi"); if (!v) return; if ((await run(() => g.setFish(d.id, v.fish, v.motivo))) !== undefined) { toast("Buoni omaggio corretti"); render(); } },
  emetti: async (d) => { const r = g.data.riquadri.find((x) => x.id === d.id); if (!(await confirmBox("Emettere il buono?", `Il buono avrà tutti i ${fmt(r.residuo)} punti di questo riquadro.`, "Emetti buono"))) return; const id = await run(() => g.issueVoucher(d.id)); if (id) { toast("Buono emesso 🎟️"); go("buono", { id }); } },
  print: () => window.print(),
  cancelv: async (d) => { const v = await ask("Annulla buono", [{ name: "motivo", label: "Motivo obbligatorio" }], "Annulla buono", "I punti tornano nel riquadro."); if (!v) return; if ((await run(() => g.cancelVoucher(d.id, v.motivo))) !== undefined) { toast("Buono annullato"); render(); } },
  redeem: async (d) => {
    const code = d.code === "#" ? document.getElementById("code").value : d.code; if (!code.trim()) return toast("Scrivi il codice", true);
    const v0 = g.findVoucher(code);
    if (v0 && !(await confirmBox("Convalidare questo buono?", `${v0.codice} — ${fmt(v0.punti)} punti. Dopo la conferma non si potrà più usare.`, "Sì, convalida"))) return;
    try { const v = await g.redeemVoucher(code); toast("Buono convalidato ✔"); go(d.from === "scan" ? "scan" : "convalida", { res: { kind: d.from === "scan" ? "done" : "x", ok: true, html: `<b>✅ CONVALIDATO</b><br>${esc(v.codice)} · ${fmt(v.punti)} punti` } }); }
    catch (e) { if (!(e instanceof AppError)) throw e; go(d.from === "scan" ? "scan" : "convalida", { res: { kind: "error", msg: e.message, ok: false, html: `❌ ${esc(e.message)}` } }); }
  },
  newuser: async () => { const v = await ask("Nuovo utente", [{ name: "nome", label: "Nome" }, { name: "pin", label: "PIN (4-8 numeri)", type: "password", mode: "numeric" }, { name: "ruolo", label: "Ruolo", type: "select", options: [["operatore", "Operatore"], ["admin", "Amministratore"]] }], "Crea"); if (!v) return; if (await run(() => g.addUser(v)) ) { toast("Utente creato"); render(); } },
  pinuser: async (d) => { const v = await ask("Nuovo PIN", [{ name: "pin", label: "PIN (4-8 numeri)", type: "password", mode: "numeric" }]); if (!v) return; await run(() => g.changePin(d.id, v.pin)).then((r) => r === undefined && toast("PIN cambiato")); },
  toggleuser: async (d) => { const u = g.data.users.find((x) => x.id === d.id); await run(() => g.setUserActive(d.id, !u.attivo)); render(); },
  backup: async () => { const json = await run(() => g.exportBackup()); if (!json) return; await download(`backup-nd-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.json`, json); localStorage.setItem("nd_last_backup", String(Date.now())); toast("Backup salvato 💾"); render(); },
  restore: () => document.getElementById("rf").click(),
};
document.addEventListener("click", (e) => {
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
  const sic = await run(() => g.importBackup(txt));
  if (sic) { await download("copia-sicurezza-prima-del-ripristino.json", sic); toast("Backup ripristinato. Rientra con il PIN."); S.loginUser = null; go("home"); }
});
document.addEventListener("submit", async (e) => {
  e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f));
  if (f.dataset.form === "setup") {
    const showErr = (m) => { let e = f.querySelector(".err"); if (!e) { e = document.createElement("div"); e.className = "err"; f.querySelector("p").before(e); } e.textContent = m; }; // senza svuotare i campi
    if (d.pin !== d.pin2) return showErr("I due PIN non sono uguali.");
    try { await g.createFirstAdmin(d.nome, d.pin); await g.login(g.data.users[0].id, d.pin); go("home"); } catch (x) { showErr(x.message); }
  } else if (f.dataset.form === "settings") { if ((await run(() => g.saveSettings(d))) === undefined) toast("Impostazioni salvate"); render(); }
});

// ---------- avvio ----------
(async () => {
  await g.init();
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  render();
})();
