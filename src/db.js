// Archivio dati. IdbDb = vero salvataggio sull'iPad (IndexedDB). MemDb = solo per i test.
import { STORES } from "./core.js";

export class MemDb {
  constructor() { this.s = Object.fromEntries(STORES.map((k) => [k, []])); this.failNext = false; }
  async load() { return structuredClone(this.s); }
  async commit(changes) {
    if (this.failNext) { this.failNext = false; throw new Error("disco pieno (simulato)"); }
    for (const { store, rec } of changes) {
      const i = this.s[store].findIndex((r) => r.id === rec.id);
      if (i >= 0) this.s[store][i] = structuredClone(rec); else this.s[store].push(structuredClone(rec));
    }
  }
  async replaceAll(d) { this.s = structuredClone(d); }
}

export class IdbDb {
  constructor(name = "nd-gestionale") { this.name = name; this.db = null; }
  async #open() {
    if (this.db) return this.db;
    this.db = await new Promise((res, rej) => {
      const rq = indexedDB.open(this.name, 2); // v2: catalogo e movimenti
      rq.onupgradeneeded = () => { for (const s of STORES) if (!rq.result.objectStoreNames.contains(s)) rq.result.createObjectStore(s, { keyPath: "id" }); }; // non tocca i dati esistenti
      rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
    });
    return this.db;
  }
  async load() {
    const db = await this.#open(); const out = {};
    for (const s of STORES) {
      out[s] = await new Promise((res, rej) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    }
    return out;
  }
  async commit(changes) {
    const db = await this.#open();
    await new Promise((res, rej) => {
      const tx = db.transaction([...new Set(changes.map((c) => c.store))], "readwrite");
      for (const { store, rec } of changes) tx.objectStore(store).put(rec);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error("scrittura annullata"));
    });
  }
  async replaceAll(d) {
    const db = await this.#open();
    await new Promise((res, rej) => {
      const tx = db.transaction(STORES, "readwrite");
      for (const s of STORES) { const os = tx.objectStore(s); os.clear(); for (const r of d[s]) os.put(r); }
      tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error("ripristino annullato"));
    });
  }
}
