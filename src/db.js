// Archivio dati. IdbDb = vero salvataggio sull'iPad (IndexedDB). MemDb = solo per i test.
import { STORES, StaleError } from "./core.js";

export class MemDb {
  constructor() { this.s = Object.fromEntries(STORES.map((k) => [k, []])); this.failNext = false; this.rev = 0; }
  async getRev() { return this.rev; }
  async load() { return structuredClone(this.s); }
  /** scrive SOLO se nessun altro ha scritto dopo la lettura (expected = revisione che ho letto); ritorna la nuova revisione */
  async commit(changes, expected) {
    if (this.failNext) { this.failNext = false; throw new Error("disco pieno (simulato)"); }
    if (expected !== undefined && expected !== this.rev) throw new StaleError("I dati sono cambiati nel frattempo");
    for (const { store, rec } of changes) {
      const i = this.s[store].findIndex((r) => r.id === rec.id);
      if (i >= 0) this.s[store][i] = structuredClone(rec); else this.s[store].push(structuredClone(rec));
    }
    return ++this.rev;
  }
  async replaceAll(d) { this.s = structuredClone(d); return ++this.rev; }
}

export class IdbDb {
  constructor(name = "nd-gestionale") { this.name = name; this.db = null; }
  async #open() {
    if (this.db) return this.db;
    this.db = await new Promise((res, rej) => {
      const rq = indexedDB.open(this.name, 3); // v2: catalogo e movimenti · v3: contatore di revisione (più finestre)
      rq.onupgradeneeded = () => { for (const s of [...STORES, "meta"]) if (!rq.result.objectStoreNames.contains(s)) rq.result.createObjectStore(s, { keyPath: "id" }); }; // non tocca i dati esistenti
      rq.onsuccess = () => { rq.result.onversionchange = () => { rq.result.close(); this.db = null; }; res(rq.result); };
      rq.onerror = () => rej(rq.error);
      rq.onblocked = () => { try { this.onBlocked?.(); } catch { /* solo un avviso */ } }; // una scheda vecchia tiene aperto l'archivio: si ASPETTA (parte da sola appena si chiude) e intanto si avvisa
    });
    return this.db;
  }
  async getRev() {
    const db = await this.#open();
    return new Promise((res, rej) => { const r = db.transaction("meta").objectStore("meta").get("rev"); r.onsuccess = () => res(r.result?.n ?? 0); r.onerror = () => rej(r.error); });
  }
  async load() {
    const db = await this.#open(); const out = {};
    for (const s of STORES) {
      out[s] = await new Promise((res, rej) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    }
    return out;
  }
  /** controllo e scrittura nella STESSA transazione di IndexedDB (le transazioni di più finestre si mettono in fila): niente buchi */
  async commit(changes, expected) {
    const db = await this.#open(); let stale = false, newRev = 0;
    await new Promise((res, rej) => {
      const tx = db.transaction([...new Set(changes.map((c) => c.store)), "meta"], "readwrite"), meta = tx.objectStore("meta"), g = meta.get("rev");
      g.onsuccess = () => {
        const cur = g.result?.n ?? 0;
        if (expected !== undefined && cur !== expected) { stale = true; tx.abort(); return; }
        for (const { store, rec } of changes) tx.objectStore(store).put(rec);
        newRev = cur + 1; meta.put({ id: "rev", n: newRev });
      };
      tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(stale ? new StaleError("I dati sono cambiati nel frattempo") : tx.error || new Error("scrittura annullata"));
    });
    return newRev;
  }
  async replaceAll(d) {
    const db = await this.#open(); let newRev = 0;
    await new Promise((res, rej) => {
      const tx = db.transaction([...STORES, "meta"], "readwrite"), meta = tx.objectStore("meta"), g = meta.get("rev");
      g.onsuccess = () => { for (const s of STORES) { const os = tx.objectStore(s); os.clear(); for (const r of d[s]) os.put(r); } newRev = (g.result?.n ?? 0) + 1; meta.put({ id: "rev", n: newRev }); };
      tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error("ripristino annullato"));
    });
    return newRev;
  }
}
