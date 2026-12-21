// Sincronizzazione iPad → servizio online. NON lancia mai errori verso l'app e non blocca nessuna operazione:
// se la rete manca, è lenta o la quota è finita, registra l'errore e riprova al giro successivo.
import { AppError } from "./core.js";
import { buildMirror } from "./mirror.js";
import { CloudError } from "./cloud.js";

const COLLEZIONI = ["buoni", "membri", "catalogo"];

export class SyncEngine {
  constructor({ g, cloud, now = Date.now }) {
    Object.assign(this, { g, cloud, now });
    this.status = { ultimoOk: null, errore: null, inCorso: false, richiesteNuove: 0 };
    this.hash = new Map(); this.reconciled = false; this.running = null; this.ultimiProfili = 0;
  }
  /** la prossima volta rilegge subito anche i profili (pulsante "Sincronizza ora") */
  forza() { this.ultimiProfili = 0; }
  run() {
    this.running ||= this.#run().finally(() => { this.running = null; });
    return this.running;
  }
  async #run() {
    const st = this.status; st.inCorso = true; st.richiesteNuove = 0;
    try {
      await this.#richieste(); await this.#dimenticati(); await this.#coupon(); await this.#profili(); await this.#specchio();
      st.ultimoOk = this.now(); st.errore = null;
    } catch (e) {
      st.errore = e instanceof CloudError ? { code: e.code, msg: e.message } : { code: "altro", msg: String(e?.message || e) };
    } finally { st.inCorso = false; }
    return st;
  }
  async #richieste() {
    const lista = await this.cloud.list("richieste");
    if (!this.g.user) { this.status.richiesteNuove = lista.length; return; } // iPad bloccato: le richieste aspettano
    for (const r of lista) {
      try { await this.g.linkMember({ uid: r.uid, nome: r.nome, email: r.email, consensoOfferte: !!r.consensoOfferte, voucherKey: r.id }); }
      catch (e) {
        if (!(e instanceof AppError)) { this.status.richiesteNuove++; continue; } // errore tecnico: riprovo dopo
        await this.cloud.set(`rifiutate/${r.id}`, { uid: String(r.uid || ""), motivo: e.message, ts: this.now() }); // già collegato / non trovato
      }
      await this.cloud.delete(`richieste/${r.id}`);
    }
  }
  async #dimenticati() {
    if (!this.g.user) return;
    if (this.g.user.ruolo === "admin") { // richieste di cancellazione dei clienti: le esegue solo l'amministratore
      for (const r of await this.cloud.list("cancellazioni")) {
        const c = this.g.data.customers.find((x) => x.uid === r.id);
        if (c) await this.g.forgetMember(c.id); else { await this.cloud.delete(`membri/${r.id}`); await this.cloud.delete(`profili/${r.id}`); } // mai agganciato: tolgo solo ciò che c'è online
        await this.cloud.delete(`cancellazioni/${r.id}`);
      }
    }
    for (const uid of this.g.pendingForget()) {
      await this.cloud.delete(`membri/${uid}`); await this.cloud.delete(`profili/${uid}`);
      this.hash.delete(`membri/${uid}`); await this.g.ackForget(uid);
    }
  }
  /** coupon: scarica le definizioni (copia sull'iPad, valida anche offline) e manda online gli usi fatti */
  async #coupon() {
    const online = (await this.cloud.list("coupon")).map((c) => ({ id: c.id, titolo: String(c.titolo || ""), testo: String(c.testo || ""), da: Number(c.da) || 0, a: Number(c.a) || 0, attivo: !!c.attivo })).sort((x, y) => x.id.localeCompare(y.id));
    if (!this.g.user) return; // iPad bloccato: la copia e gli usi aspettano
    const locali = this.g.coupons.sort((x, y) => x.id.localeCompare(y.id));
    if (JSON.stringify(online) !== JSON.stringify(locali)) await this.g.setCoupons(online);
    for (const u of this.g.pendingCouponUses()) { await this.cloud.set(`usi/${u.couponId}_${u.uid}`, { uid: u.uid, couponId: u.couponId, ts: u.ts }); await this.g.ackCouponUse(u.couponId, u.uid); }
  }
  /** consenso alle offerte cambiato dai clienti: lettura ogni 30 minuti (le letture gratuite sono 50.000 al giorno) */
  async #profili() {
    if (!this.g.user || this.now() - this.ultimiProfili < 30 * 60_000) return;
    for (const p of await this.cloud.list("profili")) {
      const c = this.g.data.customers.find((x) => x.uid === p.id);
      if (c && typeof p.consensoOfferte === "boolean" && p.consensoOfferte !== !!c.consensoOfferte) await this.g.setConsent(p.id, p.consensoOfferte);
    }
    this.ultimiProfili = this.now();
  }
  async #specchio() {
    const m = await buildMirror(this.g.data, this.now());
    if (!this.reconciled) { // al primo giro tolgo dal servizio ciò che sull'iPad non esiste più
      for (const col of COLLEZIONI) for (const d of await this.cloud.list(col)) if (!(d.id in m[col])) await this.cloud.delete(`${col}/${d.id}`);
      this.reconciled = true;
    }
    const attuali = new Set();
    for (const col of COLLEZIONI) {
      for (const [id, doc] of Object.entries(m[col])) {
        const path = `${col}/${id}`; attuali.add(path);
        const { aggiornato, ...resto } = doc; void aggiornato; const h = JSON.stringify(resto);
        if (this.hash.get(path) === h) continue;
        await this.cloud.set(path, doc); this.hash.set(path, h);
      }
    }
    for (const path of [...this.hash.keys()]) if (!attuali.has(path)) { await this.cloud.delete(path); this.hash.delete(path); }
  }
}
