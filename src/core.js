// NIGHT AND DAY CLAUDI — gestionale: logica (punti, riquadri, buoni, utenti, backup)
// Nessuna grafica qui dentro: così si può testare. I dati stanno in un "archivio" (db.js).

import { calcolaPunti, validaProposta, normalizzaNome } from "./assistente.js";

export const STORES = ["users", "customers", "riquadri", "vouchers", "ledger", "settings", "prizes", "movements"];
export const BANDS = [["tutti", "Tutti", 0, Infinity], ["b1", "Fino a 5.000", 0, 5000], ["b2", "5.000 – 10.000", 5001, 10000], ["b3", "10.000 – 25.000", 10001, 25000], ["b4", "25.000 – 50.000", 25001, 50000], ["b5", "Oltre 50.000", 50001, Infinity]];
export const DEFAULT_SETTINGS = {
  id: "main",
  nomeAttivita: "Night and Day Claudi",
  puntiPerEuro: 1000,
  scadenzaGiorni: 0, // 0 = i buoni non scadono
  euroPerFish: 5, // INTERNO: un buono omaggio = 5 euro spesi dal cliente
  stampante: "normale", // "normale" = foglio 150×55 mm / PDF · "e62" = Brother QL con nastro continuo da 62 mm (tagliandino girato di lato)
  emailBuono: "", // si scrive in Impostazioni (non va nel codice pubblico)
  testoBuono: "Richiedi i ticket per partecipare alle nostre lotterie gratuite del venerdì e sabato",
  testoInvito: "Diventa nostro cliente: inquadra il QR e iscriviti, vedrai punti e premi sul telefono.",
};
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // niente 0/O/1/I

export class AppError extends Error {}
/** un'altra finestra ha scritto dopo la mia lettura: bisogna rileggere e ricontrollare */
export class StaleError extends Error {}
/** legge un elenco scritto a mano: una riga per premio → "nome; punti; pezzi; categoria" (separatori ; oppure tab). Punti e pezzi facoltativi. */
export function parsePrizeLines(text) {
  const num = (v) => { const t = String(v ?? "").replace(/[.\s]/g, "").replace(/pz|pezzi|punti/gi, ""); return t === "" ? null : Number(t); };
  const rows = [], errors = [];
  String(text || "").split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || /^\s*(#|\/\/)/.test(line)) return;
    const c = line.split(/;|\t/).map((x) => x.trim()); const nome = c[0];
    const punti = num(c[1]), qta = num(c[2]);
    if (!nome) return errors.push({ riga: i + 1, msg: "manca il nome" });
    if (punti !== null && (!Number.isInteger(punti) || punti < 0)) return errors.push({ riga: i + 1, msg: `punti non validi (“${c[1]}”)` });
    if (qta !== null && (!Number.isInteger(qta) || qta < 0)) return errors.push({ riga: i + 1, msg: `pezzi non validi (“${c[2]}”)` });
    rows.push({ nome, punti: punti || 0, qta: qta || 0, categoria: c[3] || "" });
  });
  return { rows, errors };
}
const fail = (m) => { throw new AppError(m); };

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
function uid(prefix) {
  const a = crypto.getRandomValues(new Uint8Array(8));
  return prefix + "_" + Date.now().toString(36) + hex(a);
}
async function hashPin(pin, saltHex) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const salt = Uint8Array.from(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" }, key, 256));
}
function randomCode(prefix) {
  const a = crypto.getRandomValues(new Uint8Array(8));
  const c = [...a].map((b) => ALPHABET[b % ALPHABET.length]).join("");
  return `${prefix}-${c.slice(0, 4)}-${c.slice(4)}`;
}
export const normCode = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/** chiave pubblica del buono (SHA-256 esadecimale del codice normalizzato): dal valore online non si risale al codice */
export async function voucherKey(codice) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normCode(codice)));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export class Gestionale {
  /** @param db archivio con load(), commit(changes) */
  constructor(db, now = () => Date.now()) {
    this.db = db; this.now = now; this.data = null; this.queue = Promise.resolve(); this.rev = -1;
    this.user = null; this.fails = { n: 0, until: 0 }; this.seq = 0;
  }
  async init() {
    await this.#sync();
    if (!this.data.settings.length) await this.#tx((t) => t.put("settings", { ...DEFAULT_SETTINGS }));
  }
  get settings() { return { ...DEFAULT_SETTINGS, ...(this.data.settings.find((s) => s.id === "main") || {}) }; }
  get needsSetup() { return !this.data.users.length; }

  // ---- più finestre sullo stesso iPad: ogni scrittura controlla che nessun'altra finestra abbia cambiato i dati ----
  /** rilegge dall'archivio se un'altra finestra ha scritto (la "revisione" è cambiata) */
  async #sync() {
    const rev = await this.db.getRev();
    if (this.data && rev === this.rev) return false;
    const data = await this.db.load(); for (const s of STORES) data[s] ||= [];
    this.data = data; this.rev = rev;
    this.seq = Math.max(this.seq, 0, ...data.ledger.map((e) => e.seq || 0), ...data.movements.map((e) => e.seq || 0));
    if (this.user) this.user = data.users.find((x) => x.id === this.user.id && x.attivo) || null; // utente disattivato altrove → fuori
    return true;
  }
  #serial(fn) { const p = this.queue.then(fn, fn); this.queue = p.catch(() => {}); return p; }
  /** da chiamare quando arriva l'avviso "un'altra finestra ha cambiato i dati" (e prima di leggere un buono dalla fotocamera) */
  refresh() { return this.#serial(() => this.#sync()); }

  // ---- transazioni: una alla volta, scritte su disco PRIMA di cambiare la memoria, solo se i dati letti sono ancora quelli giusti ----
  #tx(fn) {
    const run = async () => {
      for (let tentativo = 0; tentativo < 8; tentativo++) {
        await this.#sync(); // dati freschi prima di decidere
        if (this.sessionOpen && !this.user) { this.sessionOpen = false; fail("Sessione non più valida: rientra con il PIN."); }
        const changes = []; const draft = new Map();
        const find = (s, id) => draft.get(s + "|" + id) ?? this.data[s].find((r) => r.id === id);
        const t = {
          get: (s, id) => { const r = find(s, id); return r ? structuredClone(r) : null; },
          all: (s) => this.data[s].map((r) => draft.get(s + "|" + r.id) ?? r),
          put: (s, rec) => { rec = structuredClone(rec); draft.set(s + "|" + rec.id, rec); changes.push({ store: s, rec }); return rec; },
        };
        const out = await fn(t);
        if (!changes.length) return out;
        try { this.rev = await this.db.commit(changes, this.rev); }
        catch (e) { if (e instanceof StaleError) { this.rev = -1; continue; } throw e; } // un'altra finestra ha scritto: rileggo e ricontrollo
        for (const { store, rec } of changes) {
          const i = this.data[store].findIndex((r) => r.id === rec.id);
          if (i >= 0) this.data[store][i] = rec; else this.data[store].push(rec);
        }
        try { this.onChange?.(); } catch { /* il backup automatico non deve mai bloccare un'operazione */ }
        return out;
      }
      fail("Troppe modifiche contemporanee da altre finestre: riprova.");
    };
    return this.#serial(run);
  }
  #need(perm) {
    if (!this.user) fail("Devi prima entrare con il tuo PIN.");
    const u = this.user;
    const ok = u.ruolo === "admin" || perm === "base";
    if (!ok) fail("Non hai il permesso per questa operazione.");
  }
  #log(t, e) {
    const seq = ++this.seq; // progressivo: mantiene l'ordine anche nello stesso millisecondo
    return t.put("ledger", { id: uid("op"), seq, ts: this.now(), userId: this.user?.id ?? null, userName: this.user?.nome ?? "sistema", ...e });
  }

  // ---- utenti e PIN ----
  /** crea l'amministratore e RITORNA il codice di recupero (si vede una volta sola) */
  async createFirstAdmin(nome, pin) {
    if (!this.needsSetup) fail("Esiste già un amministratore.");
    this.#checkPin(pin); let code;
    await this.#tx(async (t) => {
      const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
      const u = t.put("users", { id: uid("u"), nome: String(nome).trim() || "Amministratore", ruolo: "admin", attivo: true, salt, pinHash: await hashPin(pin, salt) });
      code = await this.#newRecovery(t, u.id);
    });
    return code;
  }
  async #newRecovery(t, userId) {
    const raw = randomCode("").replace(/^-/, "") + randomCode("").replace(/^-/, ""); // 16 caratteri
    const code = normCode(raw).slice(0, 16).replace(/(.{4})/g, "$1-").replace(/-$/, "");
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    t.put("settings", { id: "recovery", userId, salt, hash: await hashPin(normCode(code), salt) });
    return code;
  }
  /** PIN dimenticato: con il codice di recupero si sceglie un nuovo PIN e si riceve un NUOVO codice (il vecchio non vale più) */
  async resetAdminPin(codice, newPin) {
    if (this.now() < this.fails.until) fail(`Troppi tentativi. Riprova tra ${Math.ceil((this.fails.until - this.now()) / 1000)} secondi.`);
    this.#checkPin(newPin);
    const rec = this.data.settings.find((x) => x.id === "recovery"); if (!rec) fail("Non c'è nessun codice di recupero salvato.");
    if ((await hashPin(normCode(codice), rec.salt)) !== rec.hash) { if (++this.fails.n >= 5) this.fails = { n: 0, until: this.now() + 30000 }; fail("Codice di recupero non corretto."); }
    this.fails = { n: 0, until: 0 }; let code;
    await this.#tx(async (t) => {
      const u = t.get("users", rec.userId); if (!u) fail("Amministratore non trovato.");
      u.salt = hex(crypto.getRandomValues(new Uint8Array(16))); u.pinHash = await hashPin(newPin, u.salt); u.attivo = true; t.put("users", u);
      code = await this.#newRecovery(t, u.id);
      this.#log(t, { type: "pin_recuperato", note: u.nome });
    });
    return code;
  }
  #checkPin(pin) { if (!/^\d{4,8}$/.test(String(pin))) fail("Il PIN deve avere da 4 a 8 numeri."); }
  async addUser({ nome, pin, ruolo = "operatore" }) {
    this.#need("admin"); if (pin) this.#checkPin(pin); // senza PIN: lo sceglie la persona al primo accesso
    nome = String(nome || "").trim(); if (!nome) fail("Scrivi il nome.");
    return this.#tx(async (t) => {
      const salt = pin ? hex(crypto.getRandomValues(new Uint8Array(16))) : null;
      const u = t.put("users", { id: uid("u"), nome, ruolo, attivo: true, salt, pinHash: pin ? await hashPin(pin, salt) : null });
      this.#log(t, { type: "utente_creato", note: `${nome} (${ruolo})` });
      return u.id;
    });
  }
  async setUserActive(id, attivo) {
    this.#need("admin");
    await this.#tx((t) => {
      const u = t.get("users", id); if (!u) fail("Utente non trovato.");
      if (!attivo && u.ruolo === "admin" && t.all("users").filter((x) => x.ruolo === "admin" && x.attivo && x.id !== id).length === 0) fail("Deve restare almeno un amministratore attivo.");
      u.attivo = attivo; t.put("users", u);
      this.#log(t, { type: attivo ? "utente_attivato" : "utente_disattivato", note: u.nome });
    });
  }
  async changePin(id, newPin) {
    if (!this.user || (this.user.ruolo !== "admin" && this.user.id !== id)) fail("Non hai il permesso.");
    this.#checkPin(newPin);
    await this.#tx(async (t) => {
      const u = t.get("users", id); if (!u) fail("Utente non trovato.");
      u.salt = hex(crypto.getRandomValues(new Uint8Array(16))); u.pinHash = await hashPin(newPin, u.salt); t.put("users", u);
      this.#log(t, { type: "pin_cambiato", note: u.nome });
    });
  }
  /** primo accesso di una persona creata senza PIN: sceglie lui il suo */
  async setInitialPin(userId, pin) {
    this.#checkPin(pin);
    await this.#tx(async (t) => {
      const u = t.get("users", userId); if (!u || !u.attivo) fail("Utente non valido.");
      if (u.pinHash) fail("Il PIN è già stato scelto.");
      u.salt = hex(crypto.getRandomValues(new Uint8Array(16))); u.pinHash = await hashPin(pin, u.salt); t.put("users", u);
      this.#log(t, { type: "pin_scelto", note: u.nome });
    });
  }
  async login(userId, pin) {
    await this.refresh();
    if (this.now() < this.fails.until) fail(`Troppi tentativi. Riprova tra ${Math.ceil((this.fails.until - this.now()) / 1000)} secondi.`);
    const u = this.data.users.find((x) => x.id === userId && x.attivo);
    if (!u) fail("Utente non valido.");
    if (!u.pinHash) fail("Questa persona deve ancora scegliere il suo PIN.");
    if ((await hashPin(String(pin), u.salt)) !== u.pinHash) {
      if (++this.fails.n >= 5) { this.fails = { n: 0, until: this.now() + 30000 }; }
      fail("PIN sbagliato.");
    }
    this.fails = { n: 0, until: 0 }; this.user = u; this.sessionOpen = true; return u;
  }
  logout() { this.user = null; this.sessionOpen = false; }

  // ---- impostazioni ----
  async saveSettings(p) {
    this.#need("admin");
    const pe = Number(p.puntiPerEuro), sc = Number(p.scadenzaGiorni ?? 0), ef = Number(p.euroPerFish ?? 5);
    if (!(ef > 0)) fail("Il valore di una fish gialla deve essere maggiore di zero.");
    if (!(pe > 0)) fail("La conversione punti/euro deve essere maggiore di zero.");
    if (!(sc >= 0)) fail("I giorni di scadenza non sono validi.");
    await this.#tx((t) => {
      const old = t.get("settings", "main") || { ...DEFAULT_SETTINGS };
      const n = { ...old, nomeAttivita: String(p.nomeAttivita || old.nomeAttivita).trim(), puntiPerEuro: pe, scadenzaGiorni: sc, euroPerFish: ef, testoBuono: String(p.testoBuono ?? old.testoBuono ?? "").trim(), emailBuono: String(p.emailBuono ?? old.emailBuono ?? "").trim(), stampante: p.stampante === "e62" ? "e62" : p.stampante === "normale" ? "normale" : (old.stampante ?? "normale"), testoInvito: String(p.testoInvito ?? old.testoInvito ?? "").trim() };
      t.put("settings", n);
      this.#log(t, { type: "impostazioni", note: `punti/euro ${old.puntiPerEuro}→${pe}, scadenza ${old.scadenzaGiorni}→${sc} giorni` });
    });
  }
  euro(punti) { return punti / this.settings.puntiPerEuro; }

  // ---- clienti (facoltativi) ----
  async addCustomer({ nome, telefono = "", note = "" }) {
    this.#need("base"); nome = String(nome || "").trim(); if (!nome) fail("Scrivi il nome del cliente.");
    return this.#tx((t) => {
      const c = t.put("customers", { id: uid("c"), nome, telefono: String(telefono).trim(), note, creato: this.now(), attivo: true });
      this.#log(t, { type: "cliente_creato", customerId: c.id, note: nome });
      return c.id;
    });
  }
  async editCustomer(id, { nome, telefono = "", note = "" }) {
    this.#need("base"); nome = String(nome || "").trim(); if (!nome) fail("Scrivi il nome del cliente.");
    await this.#tx((t) => {
      const c = t.get("customers", id); if (!c) fail("Cliente non trovato.");
      const old = c.nome; Object.assign(c, { nome, telefono: String(telefono).trim(), note }); t.put("customers", c);
      this.#log(t, { type: "cliente_modificato", customerId: id, note: old === nome ? nome : `${old} → ${nome}` });
    });
  }
  /** archivia (non cancella): sparisce dalle ricerche; lo storico resta. Solo se non ha punti aperti. */
  async archiveCustomer(id) {
    this.#need("admin");
    await this.#tx((t) => {
      const c = t.get("customers", id); if (!c) fail("Cliente non trovato.");
      if (t.all("riquadri").some((r) => r.customerId === id && r.stato === "aperto")) fail("Questo cliente ha ancora punti aperti: usali o azzerali prima.");
      c.attivo = false; t.put("customers", c); this.#log(t, { type: "cliente_archiviato", customerId: id, note: c.nome });
    });
  }
  searchCustomers(q) {
    q = String(q || "").toLowerCase().trim();
    return this.data.customers.filter((c) => c.attivo && (!q || (c.nome + " " + c.telefono).toLowerCase().includes(q)))
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }
  /** saldo = somma dei punti ancora disponibili nei riquadri del cliente (null = clienti occasionali) */
  balance(customerId = null) {
    return this.data.riquadri.filter((r) => (r.customerId ?? null) === customerId && r.stato === "aperto").reduce((s, r) => s + r.residuo, 0);
  }

  // ---- fish gialle: INFORMAZIONE INTERNA (mai sul buono del cliente) ----
  fishTotal(customerId = null) { return this.data.riquadri.filter((r) => (r.customerId ?? null) === customerId).reduce((n, r) => n + (r.fish || 0), 0); }
  /** quanto ha speso il cliente: solo amministratore */
  spesaCliente(customerId) { this.#need("admin"); return this.fishTotal(customerId) * this.settings.euroPerFish; }
  async setFish(riquadroId, fish, motivo) {
    this.#need("admin"); fish = Number(fish); motivo = String(motivo || "").trim();
    if (!Number.isInteger(fish) || fish < 0) fail("Le fish gialle devono essere un numero intero."); if (!motivo) fail("Scrivi il motivo.");
    await this.#tx((t) => {
      const r = t.get("riquadri", riquadroId); if (!r) fail("Riquadro non trovato.");
      const old = r.fish || 0; r.fish = fish; t.put("riquadri", r);
      this.#log(t, { type: "fish_corrette", riquadroId, customerId: r.customerId, delta: 0, note: `buoni omaggio ${old}→${fish} · ${motivo}` });
    });
  }

  // ---- riquadri (ogni accumulo resta separato) ----
  async addRiquadro({ customerId = null, punti, fish = 0, nota = "" }) {
    this.#need("base"); punti = Number(punti); fish = Number(fish || 0);
    if (!Number.isInteger(fish) || fish < 0) fail("Le fish gialle devono essere un numero intero (0 se non ce ne sono).");
    if (!Number.isInteger(punti) || punti <= 0) fail("I punti devono essere un numero intero maggiore di zero.");
    return this.#tx((t) => {
      if (customerId && !t.get("customers", customerId)) fail("Cliente non trovato.");
      const r = t.put("riquadri", { id: uid("r"), customerId, iniziale: punti, residuo: punti, fish, stato: "aperto", nota: String(nota), creato: this.now(), voucherId: null });
      this.#log(t, { type: "accumulo", riquadroId: r.id, customerId, delta: punti, saldoRiquadro: punti, note: (nota || "Nuovo accumulo") + (fish ? ` · ${fish} buoni omaggio` : "") });
      return r.id;
    });
  }
  /** sottrazione (operatore, motivo obbligatorio) oppure correzione (solo admin, +/-) */
  async adjustRiquadro(id, delta, motivo, tipo = "sottrazione") {
    delta = Number(delta);
    if (!Number.isInteger(delta) || delta === 0) fail("Scrivi un numero di punti intero e diverso da zero.");
    motivo = String(motivo || "").trim(); if (!motivo) fail("Scrivi il motivo.");
    if (tipo === "correzione") this.#need("admin"); else { this.#need("base"); if (delta > 0) fail("Per aggiungere punti usa un nuovo accumulo o una correzione."); }
    return this.#tx((t) => {
      const r = t.get("riquadri", id); if (!r) fail("Riquadro non trovato.");
      if (r.stato !== "aperto") fail("Questo riquadro è già stato trasformato in buono o chiuso.");
      if (r.residuo + delta < 0) fail("Punti insufficienti nel riquadro.");
      r.residuo += delta; if (r.residuo === 0) r.stato = "esaurito"; t.put("riquadri", r);
      this.#log(t, { type: tipo, riquadroId: id, customerId: r.customerId, delta, saldoRiquadro: r.residuo, note: motivo });
      return r.residuo;
    });
  }

  // ---- buoni ----
  voucherStatus(v) {
    if (v.stato === "disponibile" && v.scade && this.now() > v.scade) return "scaduto";
    return v.stato;
  }
  #newCode(t, prefix) {
    for (let i = 0; i < 20; i++) { const c = randomCode(prefix); if (!t.all("vouchers").some((v) => v.codice === c)) return c; }
    fail("Non riesco a generare un codice unico, riprova.");
  }
  /** buono premio: prende TUTTI i punti rimasti di UN riquadro */
  async issueVoucher(riquadroId) {
    this.#need("base");
    return this.#tx((t) => {
      const r = t.get("riquadri", riquadroId); if (!r) fail("Riquadro non trovato.");
      if (r.stato !== "aperto" || r.residuo <= 0) fail("Da questo riquadro non si può emettere un buono.");
      const s = t.get("settings", "main") || DEFAULT_SETTINGS, ts = this.now();
      const v = t.put("vouchers", {
        id: uid("v"), numero: 1 + Math.max(0, ...t.all("vouchers").map((x) => x.numero || 0)), codice: this.#newCode(t, "ND"), kind: "premio", punti: r.residuo, riquadroId: r.id, customerId: r.customerId,
        stato: "disponibile", emesso: ts, scade: s.scadenzaGiorni > 0 ? ts + s.scadenzaGiorni * 86400000 : null, usato: null, usatoDa: null, motivo: "",
      });
      const punti = r.residuo; r.residuo = 0; r.stato = "convertito"; r.voucherId = v.id; t.put("riquadri", r);
      this.#log(t, { type: "buono_emesso", riquadroId: r.id, customerId: r.customerId, voucherId: v.id, delta: -punti, saldoRiquadro: 0, note: v.codice });
      return v.id;
    });
  }
  findVoucher(codice) {
    const n = normCode(codice); return this.data.vouchers.find((v) => normCode(v.codice) === n) || null;
  }
  /** Scansione del QR: mostra punti e buoni omaggio (INTERNO, solo sull'iPad). Non cambia nulla. */
  lookupVoucher(codice) {
    if (!this.user) fail("Devi prima entrare con il tuo PIN.");
    const v = this.findVoucher(codice); if (!v) return null;
    const r = v.riquadroId ? this.data.riquadri.find((x) => x.id === v.riquadroId) : null;
    const c = v.customerId ? this.data.customers.find((x) => x.id === v.customerId) : null;
    return { voucher: v, stato: this.voucherStatus(v), punti: v.punti, omaggio: r?.fish || 0, cliente: c?.nome || null, nota: r?.nota || "" };
  }
  /** convalida ATOMICA: la lettura e la scrittura avvengono nella stessa transazione, una alla volta */
  async redeemVoucher(codice) {
    this.#need("base");
    return this.#tx((t) => {
      const n = normCode(codice);
      const v = t.all("vouchers").find((x) => normCode(x.codice) === n);
      if (!v) fail("Buono non riconosciuto: potrebbe essere falso.");
      const st = this.voucherStatus(v);
      if (st === "utilizzato") fail(`Buono GIÀ UTILIZZATO il ${new Date(v.usato).toLocaleString("it-IT")}.`);
      if (st === "annullato") fail("Buono ANNULLATO.");
      if (st === "scaduto") fail("Buono SCADUTO.");
      const copy = t.get("vouchers", v.id); copy.stato = "utilizzato"; copy.usato = this.now(); copy.usatoDa = this.user.nome; t.put("vouchers", copy);
      this.#log(t, { type: "buono_utilizzato", voucherId: v.id, customerId: v.customerId, delta: 0, note: `${v.codice} · ${v.punti} punti` });
      return copy;
    });
  }
  async cancelVoucher(id, motivo) {
    this.#need("admin"); motivo = String(motivo || "").trim(); if (!motivo) fail("Scrivi il motivo dell'annullamento.");
    return this.#tx((t) => {
      const v = t.get("vouchers", id); if (!v) fail("Buono non trovato.");
      if (v.stato !== "disponibile") fail("Si può annullare solo un buono ancora disponibile.");
      v.stato = "annullato"; v.motivo = (v.motivo ? v.motivo + " | " : "") + "Annullato: " + motivo; t.put("vouchers", v);
      if (v.riquadroId) { // i punti tornano nel riquadro d'origine
        const r = t.get("riquadri", v.riquadroId);
        if (r) { r.residuo = v.punti; r.stato = "aperto"; r.voucherId = null; t.put("riquadri", r); }
      }
      this.#log(t, { type: "buono_annullato", voucherId: id, riquadroId: v.riquadroId, customerId: v.customerId, delta: v.riquadroId ? v.punti : 0, note: `${v.codice} · ${motivo}` });
    });
  }
  // ---- clienti iscritti online (fidelizzazione): l'iPad resta l'unica autorità sui punti ----
  /** aggancia un iscritto (arrivato dalla pagina cliente) al cliente del buono. Non tocca i punti. */
  async linkMember({ uid, nome, email, consensoOfferte, voucherKey: key }) {
    this.#need("base"); uid = String(uid || ""); if (!uid) fail("Iscritto non valido.");
    const keys = new Map(); for (const v of this.data.vouchers) keys.set(await voucherKey(v.codice), v.id);
    return this.#tx((t) => {
      let vid = null; for (const v of t.all("vouchers")) if (keys.get(key) === v.id) vid = v.id;
      const v = vid && t.get("vouchers", vid); if (!v || !v.customerId) fail("Buono non trovato.");
      const c = t.get("customers", v.customerId); if (!c) fail("Cliente non trovato.");
      if (c.uid && c.uid !== uid) fail("Buono già collegato a un altro conto.");
      if (c.uid === uid) return c.id;
      const altro = t.all("customers").find((x) => x.uid === uid && x.id !== c.id);
      if (altro) fail("Questo conto è già collegato a un altro cliente.");
      Object.assign(c, { uid, email: String(email || "").trim(), consensoOfferte: !!consensoOfferte, iscritto: this.now() }); t.put("customers", c);
      this.#log(t, { type: "iscritto_collegato", customerId: c.id, delta: 0, note: "Cliente iscritto online" });
      return c.id;
    });
  }
  /** il cliente ha cambiato la scelta sulle offerte dal suo conto: aggiorna la scheda (non tocca i punti) */
  async setConsent(uid, on) {
    this.#need("base");
    await this.#tx((t) => {
      const c = t.all("customers").find((x) => x.uid === uid); if (!c || !!c.consensoOfferte === !!on) return;
      c.consensoOfferte = !!on; t.put("customers", c); this.#log(t, { type: "consenso_cambiato", customerId: c.id, delta: 0, note: on ? "Ha accettato le offerte" : "Ha ritirato il consenso alle offerte" });
    });
  }
  /** cancella i dati personali dell'iscritto (richiesta di cancellazione): lo storico dei punti resta, senza email */
  async forgetMember(customerId) {
    this.#need("admin");
    await this.#tx((t) => {
      const c = t.get("customers", customerId); if (!c) fail("Cliente non trovato.");
      if (c.uid) { const f = t.get("settings", "dimenticati") || { id: "dimenticati", uids: [] }; if (!f.uids.includes(c.uid)) f.uids.push(c.uid); t.put("settings", f); }
      for (const k of ["uid", "email", "consensoOfferte", "iscritto"]) delete c[k];
      t.put("customers", c); this.#log(t, { type: "iscritto_rimosso", customerId: c.id, delta: 0, note: "Dati online cancellati" });
    });
  }
  /** iscritti cancellati sull'iPad ma ancora da togliere dal servizio online */
  pendingForget() { return [...(this.data.settings.find((x) => x.id === "dimenticati")?.uids || [])]; }
  async ackForget(uid) {
    this.#need("base");
    await this.#tx((t) => { const f = t.get("settings", "dimenticati"); if (f) { f.uids = f.uids.filter((u) => u !== uid); t.put("settings", f); } });
  }
  // ---- coupon (fase 2): definizioni scaricate dal servizio online, uso registrato qui (anche senza internet) ----
  get coupons() { return [...(this.data.settings.find((x) => x.id === "coupons")?.list || [])]; }
  /** sostituisce la copia locale dei coupon (la scarica la sincronizzazione) */
  async setCoupons(list) {
    this.#need("base");
    const ok = (Array.isArray(list) ? list : []).filter((c) => c && typeof c.id === "string" && c.id && typeof c.titolo === "string")
      .map((c) => ({ id: c.id, titolo: c.titolo, testo: String(c.testo || ""), da: Number(c.da) || 0, a: Number(c.a) || 0, attivo: !!c.attivo }));
    await this.#tx((t) => { t.put("settings", { id: "coupons", list: ok }); });
  }
  #couponVerdict(coupons, usi, customers, couponId, uid) {
    const c = coupons.find((x) => x.id === couponId); const now = this.now();
    if (!c) return { ok: false, motivo: "Coupon non riconosciuto: se è nuovo serve Internet per scaricarlo. Riprova tra poco." };
    const cli = uid ? customers.find((x) => x.uid === uid) : null;
    if (!cli) return { ok: false, motivo: "Cliente non iscritto (o conto cancellato): il coupon non vale.", coupon: c };
    if (!c.attivo) return { ok: false, motivo: "Coupon disattivato.", coupon: c, cliente: cli.nome };
    if (c.da && now < c.da) return { ok: false, motivo: `Il coupon non è ancora valido (parte il ${new Date(c.da).toLocaleDateString("it-IT")}).`, coupon: c, cliente: cli.nome };
    if (c.a && now > c.a) return { ok: false, motivo: "Coupon scaduto.", coupon: c, cliente: cli.nome };
    if (!cli.consensoOfferte) return { ok: false, motivo: "Il cliente non ha accettato le offerte: il coupon non è valido.", coupon: c, cliente: cli.nome };
    const gia = usi.find((u) => u.couponId === couponId && u.uid === uid);
    if (gia) return { ok: false, motivo: `Coupon già usato il ${new Date(gia.ts).toLocaleString("it-IT")}.`, coupon: c, cliente: cli.nome };
    return { ok: true, coupon: c, cliente: cli.nome };
  }
  /** controllo (non cambia nulla): dice se il coupon di questo cliente si può usare adesso */
  checkCoupon(couponId, uid) {
    if (!this.user) fail("Devi prima entrare con il tuo PIN.");
    const usi = this.data.settings.find((x) => x.id === "couponUsati")?.usi || [];
    return this.#couponVerdict(this.coupons, usi, this.data.customers, couponId, uid);
  }
  /** uso ATOMICO: un solo uso per cliente anche con due finestre aperte */
  async redeemCoupon(couponId, uid) {
    this.#need("base");
    return this.#tx((t) => {
      const lista = t.get("settings", "coupons")?.list || [], rec = t.get("settings", "couponUsati") || { id: "couponUsati", usi: [] };
      const r = this.#couponVerdict(lista, rec.usi, t.all("customers"), couponId, uid); if (!r.ok) fail(r.motivo);
      rec.usi = [...rec.usi, { couponId, uid, ts: this.now(), by: this.user.nome, cloud: false }]; t.put("settings", rec);
      this.#log(t, { type: "coupon_usato", delta: 0, note: `${r.coupon.titolo}` });
      return { coupon: r.coupon, cliente: r.cliente };
    });
  }
  /** usi non ancora comunicati al servizio online */
  pendingCouponUses() { return (this.data.settings.find((x) => x.id === "couponUsati")?.usi || []).filter((u) => !u.cloud).map((u) => ({ couponId: u.couponId, uid: u.uid, ts: u.ts, by: u.by })); }
  async ackCouponUse(couponId, uid) {
    this.#need("base");
    await this.#tx((t) => { const rec = t.get("settings", "couponUsati"); if (!rec) return; rec.usi = rec.usi.map((u) => (u.couponId === couponId && u.uid === uid ? { ...u, cloud: true } : u)); t.put("settings", rec); });
  }
  /** elenco buoni visibili all'area clienti (le fish/buoni omaggio non sono mai nei buoni) */
  customerVouchers(customerId) {
    return this.data.vouchers.filter((v) => v.kind === "premio" && v.customerId === customerId);
  }

  // ---- catalogo premi (SOLO punti, nessun prezzo in euro) e inventario ----
  #prizeFields(d, partial = false) {
    const out = {};
    if (!partial || "nome" in d) { out.nome = String(d.nome || "").trim(); if (!out.nome) fail("Scrivi il nome del premio."); }
    if (!partial || "punti" in d) { const n = Number(d.punti); if (!Number.isInteger(n) || n <= 0) fail("I punti del premio devono essere un numero intero maggiore di zero."); out.punti = n; }
    if (!partial || "minimo" in d) { const n = Number(d.minimo ?? 2); if (!Number.isInteger(n) || n < 0) fail("La scorta minima deve essere un numero intero (0 o più)."); out.minimo = n; }
    if ("descrizione" in d) out.descrizione = String(d.descrizione || "").trim();
    if ("categoria" in d) out.categoria = String(d.categoria || "").trim();
    if ("foto" in d && d.foto) { if (!/^data:image\/(jpeg|png|webp);base64,/.test(d.foto) || d.foto.length > 900000) fail("La foto non è valida o è troppo grande."); out.foto = d.foto; }
    return out;
  }
  #move(t, prize, tipo, delta, motivo, extra = {}) {
    const saldo = prize.qta + delta;
    if (saldo < 0) fail(`Pezzi insufficienti: ne restano ${prize.qta}.`);
    prize.qta = saldo; t.put("prizes", prize);
    return t.put("movements", { id: uid("mv"), seq: ++this.seq, ts: this.now(), prizeId: prize.id, nome: prize.nome, tipo, delta, saldo, motivo: String(motivo || ""), userName: this.user?.nome ?? "sistema", ...extra });
  }
  async addPrize(d) {
    this.#need("admin"); const f = this.#prizeFields(d); const qta = Number(d.qta ?? 0);
    if (!Number.isInteger(qta) || qta < 0) fail("La quantità deve essere un numero intero (0 o più).");
    return this.#tx((t) => {
      if (t.all("prizes").some((p) => !p.archiviato && p.nome.toLowerCase() === f.nome.toLowerCase())) fail("Esiste già un premio con questo nome.");
      const p = t.put("prizes", { id: uid("p"), descrizione: "", categoria: "", foto: null, ...f, qta: 0, archiviato: false, creato: this.now() });
      if (qta > 0) this.#move(t, t.get("prizes", p.id), "carico", qta, "Quantità iniziale");
      this.#log(t, { type: "premio_creato", delta: 0, note: `${f.nome} · ${f.punti} punti` });
      return p.id;
    });
  }
  async editPrize(id, d) {
    this.#need("admin"); const f = this.#prizeFields(d, true);
    await this.#tx((t) => {
      const p = t.get("prizes", id); if (!p) fail("Premio non trovato.");
      if (f.nome && t.all("prizes").some((x) => x.id !== id && !x.archiviato && x.nome.toLowerCase() === f.nome.toLowerCase())) fail("Esiste già un premio con questo nome.");
      const note = []; if (f.punti !== undefined && f.punti !== p.punti) note.push(`punti ${p.punti}→${f.punti}`); if (f.nome && f.nome !== p.nome) note.push(`nome ${p.nome}→${f.nome}`);
      Object.assign(p, f); if (f.punti > 0) p.bozza = false; t.put("prizes", p);
      this.#log(t, { type: "premio_modificato", delta: 0, note: `${p.nome}${note.length ? " · " + note.join(", ") : ""}` });
    });
  }
  async setPrizeArchived(id, archiviato) {
    this.#need("admin");
    await this.#tx((t) => {
      const p = t.get("prizes", id); if (!p) fail("Premio non trovato.");
      p.archiviato = !!archiviato; t.put("prizes", p); this.#log(t, { type: archiviato ? "premio_archiviato" : "premio_ripristinato", delta: 0, note: p.nome });
    });
  }
  #qty(q) { q = Number(q); if (!Number.isInteger(q) || q <= 0) fail("Scrivi un numero di pezzi intero maggiore di zero."); return q; }
  async stockIn(id, qty, motivo = "Carico merce") { this.#need("admin"); qty = this.#qty(qty); return this.#tx((t) => { const p = t.get("prizes", id); if (!p) fail("Premio non trovato."); return this.#move(t, p, "carico", qty, motivo || "Carico merce").saldo; }); }
  async stockOut(id, qty, motivo) { this.#need("admin"); qty = this.#qty(qty); if (!String(motivo || "").trim()) fail("Scrivi il motivo dello scarico (es. rotto, regalato)."); return this.#tx((t) => { const p = t.get("prizes", id); if (!p) fail("Premio non trovato."); return this.#move(t, p, "scarico", -qty, motivo).saldo; }); }
  async stockReturn(id, qty, motivo = "Reso") { this.#need("admin"); qty = this.#qty(qty); return this.#tx((t) => { const p = t.get("prizes", id); if (!p) fail("Premio non trovato."); return this.#move(t, p, "reso", qty, motivo || "Reso").saldo; }); }
  /** correzione inventariale: scrivi quanti pezzi ci sono davvero; la differenza resta tracciata */
  async stockCorrect(id, nuovaQta, motivo) {
    this.#need("admin"); nuovaQta = Number(nuovaQta); if (!Number.isInteger(nuovaQta) || nuovaQta < 0) fail("Scrivi quanti pezzi ci sono davvero (0 o più).");
    if (!String(motivo || "").trim()) fail("Scrivi il motivo della correzione.");
    return this.#tx((t) => { const p = t.get("prizes", id); if (!p) fail("Premio non trovato."); if (nuovaQta === p.qta) fail("La quantità è già questa."); return this.#move(t, p, "correzione", nuovaQta - p.qta, motivo).saldo; });
  }
  /** consegna di un premio: toglie i pezzi da sola. Una consegna alla volta, mai sotto zero. */
  async deliverPrize(id, { qty = 1, voucherId = null, nota = "" } = {}) {
    this.#need("base"); qty = this.#qty(qty);
    return this.#tx((t) => {
      const p = t.get("prizes", id); if (!p) fail("Premio non trovato.");
      if (p.archiviato) fail("Questo premio è archiviato.");
      if (p.bozza) fail("Mancano i punti di questo premio: completa prima la scheda.");
      if (p.qta <= 0) fail("Premio ESAURITO.");
      let v = null; if (voucherId) { v = t.get("vouchers", voucherId); if (!v) fail("Buono non trovato."); }
      const m = this.#move(t, p, "consegna", -qty, nota || (v ? `Buono ${v.codice}` : "Consegna"), { voucherId, punti: p.punti * qty });
      this.#log(t, { type: "premio_consegnato", voucherId, customerId: v?.customerId ?? null, delta: 0, note: `${qty} × ${p.nome} · ${p.punti * qty} punti` });
      return m.saldo;
    });
  }
  /** importa premi in blocco (elenco scritto o bozza dal video). Senza punti → "bozza" da completare. Nomi già presenti: saltati. */
  async importPrizes(rows) {
    this.#need("admin"); if (!Array.isArray(rows) || !rows.length) fail("Non c'è nessun premio da importare.");
    const out = { creati: 0, saltati: [], errori: [] };
    await this.#tx((t) => {
      const nomi = new Set(t.all("prizes").filter((p) => !p.archiviato).map((p) => p.nome.toLowerCase()));
      rows.forEach((r, i) => {
        const nome = String(r.nome || "").trim(); const punti = Number(r.punti || 0), qta = Number(r.qta || 0);
        if (!nome) return out.errori.push({ riga: i + 1, msg: "manca il nome" });
        if (!Number.isInteger(punti) || punti < 0 || !Number.isInteger(qta) || qta < 0) return out.errori.push({ riga: i + 1, msg: `${nome}: numeri non validi` });
        if (r.foto && (!/^data:image\/(jpeg|png|webp);base64,/.test(r.foto) || r.foto.length > 900000)) return out.errori.push({ riga: i + 1, msg: `${nome}: foto non valida` });
        if (nomi.has(nome.toLowerCase())) return out.saltati.push(nome);
        nomi.add(nome.toLowerCase());
        const p = t.put("prizes", { id: uid("p"), nome, descrizione: String(r.descrizione || ""), categoria: String(r.categoria || ""), foto: r.foto || null, punti, minimo: 2, qta: 0, bozza: punti === 0, archiviato: false, creato: this.now() });
        if (qta > 0) this.#move(t, t.get("prizes", p.id), "carico", qta, "Quantità iniziale (importazione)");
        out.creati++;
      });
      if (out.creati) this.#log(t, { type: "premi_importati", delta: 0, note: `${out.creati} premi importati${out.saltati.length ? `, ${out.saltati.length} già presenti` : ""}` });
    });
    return out;
  }

  // ---- ASSISTENTE PREMI: proposte in BOZZA. Il catalogo ufficiale e l'inventario cambiano SOLO quando un amministratore approva una proposta. ----
  get assistente() {
    const r = this.data.settings.find((x) => x.id === "assistente");
    return structuredClone({ proposte: r?.proposte || [], params: { arrotonda: 500, magg: {}, ...(r?.params || {}) } });
  }
  #assRec(t) { const r = t.get("settings", "assistente") || { id: "assistente", proposte: [], params: { arrotonda: 500, magg: {} } }; r.params = { arrotonda: 500, magg: {}, ...(r.params || {}) }; return r; }
  /** mette in bozza le proposte della ricerca. Nomi già presenti (in qualsiasi stato): saltati, mai sovrascritti. */
  async importaProposte(list) {
    this.#need("admin"); const out = { nuove: 0, saltate: [], errori: [] };
    await this.#tx((t) => {
      const rec = this.#assRec(t), noti = new Set(rec.proposte.flatMap((p) => [p.id, normalizzaNome(p.nome)]));
      (Array.isArray(list) ? list : []).forEach((raw, i) => {
        let p; try { p = validaProposta(raw); } catch (e) { return out.errori.push({ riga: i + 1, msg: e.message }); }
        if (noti.has(p.id) || noti.has(normalizzaNome(p.nome))) {
          // già presente: non si tocca nulla, tranne una foto NUOVA (con fonte) su una bozza che non ne ha ancora una; la tua foto non viene mai sostituita
          const ex = rec.proposte.find((e) => e.id === p.id || normalizzaNome(e.nome) === normalizzaNome(p.nome));
          if (ex && !ex.foto && p.foto) {
            // se la proposta è già approvata la foto va anche sul premio del catalogo, ma solo se il premio non ne ha una
            const premio = ex.stato === "approvata" && ex.prizeId ? t.get("prizes", ex.prizeId) : null;
            if (premio && !premio.foto) t.put("prizes", { ...premio, foto: p.foto });
            ex.foto = p.foto; ex.immagine = p.immagine; out.fotoAggiunte = (out.fotoAggiunte || 0) + 1;
          }
          return out.saltate.push(p.nome);
        }
        noti.add(p.id); noti.add(normalizzaNome(p.nome)); rec.proposte.push({ ...p, creata: this.now() }); out.nuove++;
      });
      if (out.nuove || out.fotoAggiunte) { t.put("settings", rec); this.#log(t, { type: "proposte_importate", delta: 0, note: `${out.nuove} proposte premio in bozza${out.fotoAggiunte ? `, ${out.fotoAggiunte} foto aggiunte` : ""}` }); }
    });
    return out;
  }
  /** un nome per riga → proposta "da cercare" (senza prezzo): la ricerca vera la fa Claude Code con la skill assistente-premi */
  async aggiungiRichieste(testo) {
    const nomi = [...new Set(String(testo || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean))];
    if (!nomi.length) fail("Scrivi almeno un prodotto da cercare (uno per riga).");
    return this.importaProposte(nomi.map((nome) => ({ nome, daCercare: true, fiducia: "bassa", avvisi: ["Prezzo da cercare: non ancora cercato."] })));
  }
  async salvaProposta(id, campi) {
    this.#need("admin");
    await this.#tx((t) => {
      const rec = this.#assRec(t), i = rec.proposte.findIndex((p) => p.id === id); if (i < 0) fail("Proposta non trovata.");
      const old = rec.proposte[i]; if (old.stato === "approvata") fail("Questa proposta è già stata approvata: modifica il premio nel catalogo.");
      const ok = {}; for (const k of ["nome", "marca", "modello", "categoria", "descrizione", "valoreEuro", "punti", "foto", "nota"]) if (k in campi) ok[k] = campi[k];
      const mia = "foto" in ok && !!ok.foto; // foto scelta da te: si sa chi l'ha messa
      let n; try { n = validaProposta({ ...old, ...ok, id: old.id, ...(mia ? { immagine: { stato: "tua", url: old.immagine?.url || "", fonte: "Foto scelta da te" } } : {}) }, { daUtente: true }); } catch (e) { fail(e.message); }
      if ("valoreEuro" in ok && n.valoreEuro != null) n.daCercare = false;
      rec.proposte[i] = { ...n, stato: old.stato, creata: old.creata, prizeId: old.prizeId };
      t.put("settings", rec); this.#log(t, { type: "proposta_modificata", delta: 0, note: n.nome });
    });
  }
  async scartaProposta(id, scarta = true) {
    this.#need("admin");
    await this.#tx((t) => { const rec = this.#assRec(t), p = rec.proposte.find((x) => x.id === id); if (!p) fail("Proposta non trovata."); if (p.stato === "approvata") fail("Questa proposta è già stata approvata."); p.stato = scarta ? "scartata" : "bozza"; t.put("settings", rec); this.#log(t, { type: scarta ? "proposta_scartata" : "proposta_ripristinata", delta: 0, note: p.nome }); });
  }
  /** punti proposti: quelli scritti a mano, altrimenti valore × regola punti × maggiorazione del gruppo */
  async puntiProposta(id) {
    const a = this.assistente, p = a.proposte.find((x) => x.id === id); if (!p) fail("Proposta non trovata.");
    return p.punti ?? calcolaPunti(p.valoreEuro, { puntiPerEuro: this.settings.puntiPerEuro, maggiorazione: a.params.magg[p.gruppoMagg] || 0, arrotonda: a.params.arrotonda });
  }
  async salvaParametriAssistente({ arrotonda, magg } = {}) {
    this.#need("admin");
    await this.#tx((t) => {
      const rec = this.#assRec(t);
      if (arrotonda !== undefined) { const n = Number(arrotonda); if (!Number.isInteger(n) || n < 1 || n > 10000) fail("L'arrotondamento deve essere un numero intero tra 1 e 10.000."); rec.params.arrotonda = n; }
      if (magg !== undefined) for (const [k, v] of Object.entries(magg || {})) { const n = Number(v); if (!Number.isFinite(n) || n < -50 || n > 200) fail("La maggiorazione deve stare tra −50% e +200%."); rec.params.magg[k] = n; }
      t.put("settings", rec); this.#log(t, { type: "parametri_punti_assistente", delta: 0, note: `arrotondamento ${rec.params.arrotonda}, maggiorazioni ${JSON.stringify(rec.params.magg)}` });
    });
  }
  /** approva: crea UN premio nel catalogo (quantità 0, nessun movimento di magazzino, nessun prezzo in euro) e chiude la proposta */
  async approvaProposta(id) {
    this.#need("admin");
    return this.#tx((t) => {
      const rec = this.#assRec(t), p = rec.proposte.find((x) => x.id === id); if (!p) fail("Proposta non trovata.");
      if (p.stato === "approvata") fail("Questa proposta è già stata approvata.");
      const punti = p.punti ?? calcolaPunti(p.valoreEuro, { puntiPerEuro: this.settings.puntiPerEuro, maggiorazione: rec.params.magg[p.gruppoMagg] || 0, arrotonda: rec.params.arrotonda });
      if (!punti) fail("Mancano i punti: scrivili a mano oppure inserisci un valore del prodotto.");
      if (t.all("prizes").some((x) => !x.archiviato && x.nome.toLowerCase() === p.nome.toLowerCase())) fail("Nel catalogo c'è già un premio con questo nome.");
      const pr = t.put("prizes", { id: uid("p"), nome: p.nome, descrizione: p.descrizione || "", categoria: p.categoria || "", foto: p.foto || null, punti, minimo: 2, qta: 0, archiviato: false, creato: this.now() });
      p.stato = "approvata"; p.prizeId = pr.id; t.put("settings", rec);
      this.#log(t, { type: "premio_creato", delta: 0, note: `${p.nome} · ${punti} punti (da assistente premi)` });
      return pr.id;
    });
  }

  stockState(p) { if (p.bozza) return "bozza"; return p.qta <= 0 ? "esaurito" : p.qta <= p.minimo ? "bassa" : "ok"; }
  /** elenco per il catalogo: ricerca, fascia di punti, stato, archiviati */
  listPrizes({ q = "", band = "tutti", stato = "tutti", archived = false } = {}) {
    const b = BANDS.find((x) => x[0] === band) || BANDS[0]; q = String(q).toLowerCase().trim();
    return this.data.prizes.filter((p) => !!p.archiviato === !!archived
      && (!q || (p.nome + " " + p.descrizione + " " + p.categoria).toLowerCase().includes(q))
      && (b[0] === "tutti" || (!p.bozza && p.punti >= b[2] && p.punti <= b[3]))
      && (stato === "tutti" || (stato === "completare" && p.bozza) || (stato === "disponibili" && !p.bozza && p.qta > 0) || (stato === "esauriti" && !p.bozza && p.qta <= 0) || (stato === "bassa" && this.stockState(p) === "bassa")))
      .sort((a, b2) => a.punti - b2.punti || a.nome.localeCompare(b2.nome));
  }
  lowStock() { return this.data.prizes.filter((p) => !p.archiviato && ["esaurito", "bassa"].includes(this.stockState(p))).sort((a, b) => a.qta - b.qta); }
  movementsHistory({ prizeId, tipo, limit = 300 } = {}) {
    return this.data.movements.filter((m) => (!prizeId || m.prizeId === prizeId) && (!tipo || m.tipo === tipo)).sort((a, b) => b.ts - a.ts || b.seq - a.seq).slice(0, limit);
  }

  // ---- storico ----
  history({ riquadroId, customerId, limit = 500 } = {}) {
    return this.data.ledger.filter((e) => (!riquadroId || e.riquadroId === riquadroId) && (!customerId || e.customerId === customerId))
      .sort((a, b) => b.ts - a.ts || (b.seq || 0) - (a.seq || 0)).slice(0, limit);
  }

  // ---- backup ----
  /** copia di tutti i dati, SENZA controllo permessi: la usa solo l'app per i backup automatici */
  snapshotData() { return this.#dump(); }
  exportBackup() { this.#need("admin"); return this.#dump(); }
  #dump() {
    return JSON.stringify({ app: "nd-gestionale", versione: 1, creato: this.now(), dati: Object.fromEntries(STORES.map((s) => [s, this.data[s]])) });
  }
  /** ripristino: PRIMA ritorna una copia di sicurezza dei dati attuali (da salvare), poi sostituisce */
  async importBackup(json) { this.#need("admin"); return this.#restore(json); }
  /** al primo avvio (archivio vuoto, nessun utente) si può ripartire direttamente da un backup: cambio iPad o dopo un azzeramento */
  async restoreOnSetup(json) { if (!this.needsSetup) fail("Il ripristino senza PIN è possibile solo su un archivio vuoto."); return this.#restore(json); }
  async #restore(json) {
    let b; try { b = JSON.parse(json); } catch { fail("Il file di backup non è valido."); }
    if (b?.app !== "nd-gestionale" || !b.dati) fail("Questo non è un backup di Night and Day Claudi.");
    for (const s of STORES) if (!Array.isArray(b.dati[s])) { if (["prizes", "movements"].includes(s)) b.dati[s] = []; else fail(`Backup incompleto (manca ${s}).`); } // i backup vecchi non hanno il catalogo
    if (!b.dati.users.some((u) => u.ruolo === "admin" && u.attivo)) fail("Backup senza amministratore attivo.");
    const sicurezza = this.#dump();
    this.rev = await this.db.replaceAll(b.dati);
    this.data = structuredClone(b.dati); this.user = null; this.sessionOpen = false;
    this.seq = Math.max(0, ...this.data.ledger.map((e) => e.seq || 0), ...this.data.movements.map((e) => e.seq || 0));
    return sicurezza;
  }
  /** AZZERA TUTTO (per ripartire dopo le prove): solo admin, richiede di nuovo il PIN, ritorna la copia di sicurezza da salvare */
  async resetEverything(pin) {
    this.#need("admin");
    if ((await hashPin(String(pin), this.user.salt)) !== this.user.pinHash) fail("PIN non corretto.");
    const sicurezza = this.#dump(), empty = Object.fromEntries(STORES.map((x) => [x, []]));
    this.rev = await this.db.replaceAll(empty); this.data = structuredClone(empty); this.user = null; this.sessionOpen = false; this.seq = 0;
    return sicurezza;
  }
}
