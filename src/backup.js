// Backup automatici: copie sull'iPad + copia su Google Drive (via Apps Script) quando c'è internet.
// Nessuna chiave nel codice: URL e codice si inseriscono dalle Impostazioni e restano solo sull'iPad.

export const K = { file: "nd_last_backup", cloud: "nd_last_cloud", cloudErr: "nd_cloud_err", url: "nd_cloud_url", token: "nd_cloud_token", snap: "nd_last_snap", dLocal: "nd_dirty_local", dCloud: "nd_dirty_cloud" };
const KEEP = 30;

export class MemSnapStore {
  constructor() { this.m = new Map(); }
  async put(r) { this.m.set(r.id, structuredClone(r)); }
  async list() { return [...this.m.values()].sort((a, b) => b.ts - a.ts).map(({ json, ...r }) => ({ ...r, kb: Math.round(json.length / 1024) })); }
  async get(id) { return structuredClone(this.m.get(id) || null); }
  async remove(id) { this.m.delete(id); }
  async clear() { this.m.clear(); }
}
/** copie automatiche in un archivio SEPARATO da quello dei dati (se uno si rovina, l'altro resta) */
export class IdbSnapStore {
  constructor(name = "nd-gestionale-copie") { this.name = name; this.db = null; }
  async #open() {
    if (this.db) return this.db;
    return (this.db = await new Promise((res, rej) => { const r = indexedDB.open(this.name, 1); r.onupgradeneeded = () => r.result.createObjectStore("snaps", { keyPath: "id" }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  }
  async #req(mode, fn) { const db = await this.#open(); return new Promise((res, rej) => { const tx = db.transaction("snaps", mode); const r = fn(tx.objectStore("snaps")); tx.oncomplete = () => res(r?.result); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); }); }
  async put(r) { await this.#req("readwrite", (s) => s.put(r)); }
  async list() { const all = await this.#req("readonly", (s) => s.getAll()); return all.sort((a, b) => b.ts - a.ts).map(({ json, ...r }) => ({ ...r, kb: Math.round(json.length / 1024) })); }
  async get(id) { return (await this.#req("readonly", (s) => s.get(id))) || null; }
  async remove(id) { await this.#req("readwrite", (s) => s.delete(id)); }
  async clear() { await this.#req("readwrite", (s) => s.clear()); }
}

export class AutoBackup {
  constructor(g, { storage, snaps, fetchFn, now = () => Date.now(), isOnline = () => navigator.onLine !== false, setTimer = (f, ms) => setTimeout(f, ms), debounceMs = 20000, minSnap = 600000, minCloud = 120000 } = {}) {
    this.minSnap = minSnap; this.minCloud = minCloud;
    this.g = g; this.ls = storage; this.snaps = snaps; this.fetchFn = fetchFn || ((...a) => fetch(...a)); this.now = now; this.isOnline = isOnline; this.setTimer = setTimer; this.debounceMs = debounceMs;
    this.timer = null; this.running = null; this.pausa = (ms) => new Promise((r) => setTimeout(r, ms));
  }
  get cloudConfigured() { return !!(this.ls.getItem(K.url) && this.ls.getItem(K.token)); }
  markChange() {
    this.ls.setItem(K.dLocal, "1"); this.ls.setItem(K.dCloud, "1");
    clearTimeout(this.timer); this.timer = this.setTimer(() => { this.run().catch(() => {}); }, this.debounceMs);
  }
  setCloud(url, token) { this.ls.setItem(K.url, String(url || "").trim()); this.ls.setItem(K.token, String(token || "").trim()); this.ls.removeItem(K.cloudErr); }
  status() {
    const n = (k) => Number(this.ls.getItem(k) || 0);
    return { lastFile: n(K.file), lastCloud: n(K.cloud), lastSnap: n(K.snap), cloud: this.cloudConfigured, cloudError: this.ls.getItem(K.cloudErr) || "", pendingCloud: this.ls.getItem(K.dCloud) === "1" };
  }
  /** ultima volta che i dati sono finiti FUORI dall'iPad (file salvato o Drive): le copie sull'iPad non contano */
  safeAge() { const s = this.status(), t = Math.max(s.lastFile, s.lastCloud); return t ? this.now() - t : Infinity; }
  noteFileSaved() { this.ls.setItem(K.file, String(this.now())); }

  async snapshot({ force = false } = {}) {
    if (!this.g.data?.users?.length) return false; // niente copie di un archivio ancora vuoto
    const last = Number(this.ls.getItem(K.snap) || 0);
    if (!force && (this.ls.getItem(K.dLocal) !== "1" || this.now() - last < this.minSnap)) return false;
    await this.g.refresh?.(); const json = this.g.snapshotData(); const ts = this.now();
    await this.snaps.put({ id: "s" + ts, ts, json });
    const all = await this.snaps.list(); for (const old of all.slice(KEEP)) await this.snaps.remove(old.id);
    this.ls.setItem(K.snap, String(ts)); this.ls.removeItem(K.dLocal); return true;
  }
  /** invio con tentativi: se la rete cade (Safari dice "Load failed") si riprova da solo. È sicuro: nello stesso minuto lo script sostituisce il file. */
  async #post(body) {
    const url = this.ls.getItem(K.url); let ultimo;
    for (let tentativo = 0; tentativo < 3; tentativo++) {
      if (tentativo) await this.pausa(tentativo === 1 ? 1500 : 4000);
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 40000);
      try {
        // text/plain: così il browser non fa richieste preliminari che Google non accetta
        const r = await this.fetchFn(url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body), signal: ctl.signal, redirect: "follow" });
        const txt = await r.text(); let j; try { j = JSON.parse(txt); } catch { throw new Error("Risposta non valida dall'indirizzo di backup. Controlla l'URL."); }
        if (!j.ok) throw new Error(j.error || "Backup rifiutato"); // risposta chiara dello script: niente nuovi tentativi
        return j;
      } catch (e) {
        ultimo = e; const rete = e.name === "AbortError" || e.name === "TypeError"; // solo gli errori di rete si ripetono
        if (!rete) throw e;
      } finally { clearTimeout(t); }
    }
    throw ultimo;
  }
  async ping() { if (!this.cloudConfigured) throw new Error("Inserisci prima indirizzo e codice."); return this.#post({ token: this.ls.getItem(K.token), action: "ping" }); }
  async cloudBackup({ force = false } = {}) {
    if (!this.cloudConfigured || !this.g.data?.users?.length) return false;
    if (!force && (this.ls.getItem(K.dCloud) !== "1" || this.now() - Number(this.ls.getItem(K.cloud) || 0) < this.minCloud)) return false;
    if (!this.isOnline()) return false;
    await this.g.refresh?.(); const json = this.g.snapshotData(), d = new Date(this.now()), p = (x) => String(x).padStart(2, "0");
    const nome = `backup-nd-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
    try {
      await this.#post({ token: this.ls.getItem(K.token), nome, data: json });
      this.ls.setItem(K.cloud, String(this.now())); this.ls.removeItem(K.dCloud); this.ls.removeItem(K.cloudErr); return true;
    } catch (e) { this.ls.setItem(K.cloudErr, e.name === "AbortError" ? "Tempo scaduto: internet troppo lento." : e.name === "TypeError" ? "Rete instabile: il backup potrebbe essere comunque arrivato su Drive, controlla la cartella." : e.message); return false; }
  }
  /** un giro alla volta: copia sull'iPad + (se c'è internet) copia su Drive */
  run(opts = {}) {
    if (this.running) return this.running;
    this.running = (async () => { try { const a = await this.snapshot(opts); const b = await this.cloudBackup(opts); return { local: a, cloud: b }; } finally { this.running = null; } })();
    return this.running;
  }
  /** dopo un azzeramento: via le copie e i segni di "già salvato" (l'indirizzo e il codice di Drive restano) */
  async forgetAll() { await this.snaps.clear(); for (const k of [K.file, K.cloud, K.cloudErr, K.snap, K.dLocal, K.dCloud]) this.ls.removeItem(k); }
  listSnaps() { return this.snaps.list(); }
  async getSnap(id) { return (await this.snaps.get(id))?.json ?? null; }
}
