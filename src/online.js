// "Clienti online": impostazioni del servizio gratuito + sincronizzazione automatica. Nulla qui può fermare il lavoro dell'iPad.
// Le credenziali restano SOLO su questo dispositivo (localStorage), mai nei dati del gestionale: quindi mai in backup, export o Drive.
import { CloudClient } from "./cloud.js";
import { SyncEngine } from "./sync.js";
import PUBBLICO from "./pubblico.js";

const KEYS = ["projectId", "apiKey", "email", "password"];
export class Online {
  constructor(g, { storage = localStorage, makeCloud = (c) => new CloudClient(c), intervalMs = 120000, debounceMs = 15000 } = {}) {
    Object.assign(this, { g, storage, makeCloud, intervalMs, debounceMs }); this.engine = null; this.timer = null; this.deb = null; this.onUpdate = null;
  }
  get cfg() { return Object.fromEntries(KEYS.map((k) => [k, this.storage.getItem("nd_fid_" + k) || PUBBLICO[k] || ""])); } // projectId e apiKey sono già precompilati (pubblici)
  get configured() { return KEYS.every((k) => this.cfg[k]); }
  setCfg(c) { for (const k of KEYS) this.storage.setItem("nd_fid_" + k, String(c[k] ?? "").trim()); this.engine = null; }
  clearCfg() { for (const k of KEYS) this.storage.removeItem("nd_fid_" + k); this.engine = null; }
  get status() { return this.engine?.status || { ultimoOk: this.storage.getItem("nd_fid_ultimo") ? Number(this.storage.getItem("nd_fid_ultimo")) : null, errore: null, inCorso: false, richiesteNuove: 0 }; }
  /** prova il collegamento: ritorna null se va bene, altrimenti un messaggio semplice */
  async test() {
    try { await this.makeCloud(this.cfg).signIn(); return null; }
    catch (e) { return e.code === "rete" || e.code === "timeout" ? "Non riesco a collegarmi a Internet adesso." : e.code === "permesso" ? "Non riesco a collegarmi: controlla email e password dell'operatore." : "Non riesco a collegarmi: controlla i dati."; }
  }
  async sync(forza = false) {
    if (!this.configured) return this.status;
    this.engine ||= new SyncEngine({ g: this.g, cloud: this.makeCloud(this.cfg) }); if (forza) this.engine.forza();
    const st = await this.engine.run(); if (st.ultimoOk) this.storage.setItem("nd_fid_ultimo", String(st.ultimoOk));
    try { this.onUpdate?.(); } catch { /* la schermata non deve mai bloccare la sync */ }
    return st;
  }
  start(onUpdate) {
    this.onUpdate = onUpdate; clearInterval(this.timer);
    const giro = () => { if (this.configured && navigator.onLine !== false) this.sync().catch(() => {}); };
    this.timer = setInterval(giro, this.intervalMs); window.addEventListener("online", giro); setTimeout(giro, 3000);
  }
  /** dopo una modifica: sincronizza con una piccola pausa (non a ogni tocco) */
  touch() { if (!this.configured) return; clearTimeout(this.deb); this.deb = setTimeout(() => { this.sync().catch(() => {}); }, this.debounceMs); }
  /** frase per la schermata (mai errori rossi se non è configurato) */
  line() {
    if (!this.configured) return "Non collegato: il gestionale funziona lo stesso.";
    const s = this.status; const hh = (ts) => new Date(ts).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" });
    if (s.errore?.code === "quota") return `Limite gratuito raggiunto: i clienti vedono dati non aggiornati${s.ultimoOk ? " (ultimo aggiornamento " + hh(s.ultimoOk) + ")" : ""}. Il gestionale funziona normalmente.`;
    if (s.errore) return `Non riesco ad aggiornare i clienti adesso${s.ultimoOk ? " (ultimo aggiornamento " + hh(s.ultimoOk) + ")" : ""}. Il gestionale funziona normalmente.`;
    return s.ultimoOk ? `Aggiornato alle ${hh(s.ultimoOk)}` : "Collegato: ancora nessun aggiornamento inviato.";
  }
  /** avviso piccolo in home: solo se collegato e fermo da più di un giorno */
  note() { return this.configured && this.status.ultimoOk && Date.now() - this.status.ultimoOk > 86400000 ? "I clienti vedono dati vecchi di più di un giorno (serve Internet in giostra)." : ""; }
}
