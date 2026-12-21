// Gestione dei coupon (computer o iPad). Si entra con email e password dell'operatore; i dati restano solo in questa pagina (memoria).
import CONFIG from "./config.js";
import { CloudClient } from "../src/cloud.js";
const CFG = window.__ND_CFG || CONFIG; // window.__ND_CFG: solo per le prove automatiche
const app = document.getElementById("app");
const h = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v); } for (const x of kids.flat()) e.append(x instanceof Node ? x : document.createTextNode(String(x))); return e; };
const show = (...n) => { app.replaceChildren(...n); };
const dataIt = (ts) => (ts ? new Date(ts).toLocaleDateString("it-IT") : "—");
const isoGiorno = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const MSG = { rete: "Non c'è Internet adesso. Riprova.", timeout: "Il servizio non risponde. Riprova.", quota: "Limite gratuito raggiunto per oggi. Riprova domani.", permesso: "Email o password non corrette.", altro: "Qualcosa non ha funzionato. Riprova." };
const VIETATO = /€|\beuro\b|\bprezz/i; // mai prezzi o euro nei coupon (i clienti non li vedono mai)
let cloud = null;

function entra() {
  const f = h("form", { class: "card", novalidate: "" }, h("h1", {}, "Gestione coupon"), h("p", { class: "mut" }, "Entra con email e password dell'operatore (le stesse dell'iPad)."),
    h("label", { for: "e" }, "Email"), h("input", { id: "e", type: "email", autocomplete: "username", autocapitalize: "off" }),
    h("label", { for: "p" }, "Password"), h("input", { id: "p", type: "password", autocomplete: "current-password" }), h("div", { id: "m" }), h("button", { type: "submit" }, "Entra"));
  f.addEventListener("submit", async (ev) => {
    ev.preventDefault(); const m = f.querySelector("#m"); m.replaceChildren();
    cloud = new CloudClient({ projectId: CFG.projectId, apiKey: CFG.apiKey, email: f.querySelector("#e").value.trim(), password: f.querySelector("#p").value });
    try { await cloud.signIn(); lista(); } catch (e) { cloud = null; m.replaceChildren(h("div", { class: "err", role: "alert" }, MSG[e.code] || MSG.altro)); }
  });
  show(f);
}
async function lista(nota) {
  show(h("p", {}, "Carico i coupon…"));
  let coupon, usi; try { [coupon, usi] = await Promise.all([cloud.list("coupon"), cloud.list("usi")]); } catch (e) { return show(h("div", { class: "err", role: "alert" }, MSG[e.code] || MSG.altro), h("button", { onclick: () => lista() }, "Riprova")); }
  const nUsi = (id) => usi.filter((u) => u.couponId === id).length, ora = Date.now();
  coupon.sort((a, b) => (b.da || 0) - (a.da || 0));
  const stato = (c) => (!c.attivo ? ["Disattivato", "x"] : c.da && ora < c.da ? ["Non ancora valido", "u"] : c.a && ora > c.a ? ["Scaduto", "x"] : ["Attivo", "v"]);
  show(...(nota ? [h("div", { class: "ok", role: "status" }, nota)] : []),
    h("button", { onclick: () => modulo() }, "➕ Nuovo coupon"),
    h("div", { class: "card", style: "margin-top:14px" }, h("h2", {}, `Coupon (${coupon.length})`), ...(coupon.length ? coupon.map((c) => { const [t, cl] = stato(c); return h("div", { class: "riga", style: "display:block" },
      h("div", { class: "riga", style: "border:0;padding:0" }, h("b", {}, c.titolo), h("span", { class: "tag " + cl }, t)), h("p", {}, c.testo), h("p", { class: "mut" }, `Dal ${dataIt(c.da)} al ${dataIt(c.a)} · usato da ${nUsi(c.id)} clienti`),
      h("button", { class: "sec", onclick: () => modulo(c) }, "Modifica"),
      h("button", { class: "sec", onclick: async () => { try { await cloud.set(`coupon/${c.id}`, { ...campi(c), attivo: !c.attivo }); lista(c.attivo ? "Coupon disattivato." : "Coupon attivato."); } catch (e) { lista(MSG[e.code] || MSG.altro); } } }, c.attivo ? "Disattiva" : "Attiva"),
      h("button", { class: "bad", onclick: () => elimina(c) }, "Elimina")); }) : [h("p", { class: "mut" }, "Ancora nessun coupon.")])),
    h("p", { class: "mut" }, "I coupon arrivano all'iPad da soli (basta Internet). Ogni cliente può usarne uno una sola volta."));
}
const campi = (c) => ({ titolo: c.titolo, testo: c.testo, da: c.da, a: c.a, attivo: !!c.attivo });
function modulo(c) {
  const f = h("form", { class: "card", novalidate: "" }, h("h1", {}, c ? "Modifica coupon" : "Nuovo coupon"),
    h("label", { for: "t" }, "Titolo (es. Giro alla ruota gratis)"), h("input", { id: "t", type: "text", maxlength: "60", value: c?.titolo || "" }),
    h("label", { for: "x" }, "Cosa riceve il cliente"), h("input", { id: "x", type: "text", maxlength: "140", value: c?.testo || "" }),
    h("label", { for: "da" }, "Valido dal"), h("input", { id: "da", type: "date", value: c ? isoGiorno(c.da) : isoGiorno(Date.now()) }),
    h("label", { for: "a" }, "Valido fino al (compreso)"), h("input", { id: "a", type: "date", value: c ? isoGiorno(c.a) : "" }),
    h("p", { class: "mut" }, "Non scrivere prezzi o euro: i clienti non li vedono mai."), h("div", { id: "m" }),
    h("button", { type: "submit" }, "Salva"), h("button", { type: "button", class: "sec", onclick: () => lista() }, "Annulla"));
  f.addEventListener("submit", async (ev) => {
    ev.preventDefault(); const m = f.querySelector("#m"), v = (id) => f.querySelector("#" + id).value.trim(), bad = (t) => m.replaceChildren(h("div", { class: "err", role: "alert" }, t));
    if (!v("t")) return bad("Scrivi il titolo."); if (!v("x")) return bad("Scrivi cosa riceve il cliente.");
    if (VIETATO.test(v("t") + " " + v("x"))) return bad("Niente prezzi o euro nei coupon: riscrivi il testo.");
    if (!v("da") || !v("a")) return bad("Scegli le date."); const da = new Date(v("da") + "T00:00:00").getTime(), a = new Date(v("a") + "T23:59:59.999").getTime();
    if (a < da) return bad("La data finale è prima di quella iniziale.");
    const id = c?.id || "c" + [...crypto.getRandomValues(new Uint8Array(8))].map((b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
    try { await cloud.set(`coupon/${id}`, { titolo: v("t"), testo: v("x"), da, a, attivo: c ? !!c.attivo : true }); lista("Coupon salvato. All'iPad arriva da solo."); } catch (e) { bad(MSG[e.code] || MSG.altro); }
  });
  show(f);
}
function elimina(c) {
  show(h("div", { class: "card" }, h("h1", {}, "Eliminare il coupon?"), h("p", {}, `«${c.titolo}» sparirà dai conti dei clienti. Chi lo ha già usato resta registrato.`),
    h("button", { class: "bad", onclick: async () => { try { await cloud.delete(`coupon/${c.id}`); lista("Coupon eliminato."); } catch (e) { lista(MSG[e.code] || MSG.altro); } } }, "Sì, elimina"), h("button", { class: "sec", onclick: () => lista() }, "No, torna indietro")));
}
if (!CFG.projectId || CFG.projectId === "DA-COMPILARE") show(h("div", { class: "card" }, h("h1", {}, "Servizio non ancora attivo")));
else entra();
