// Client minimo (solo REST, nessuna libreria, nessun CDN) per Firestore + accesso operatore di Firebase.
export class CloudError extends Error { constructor(code, msg) { super(msg || code); this.code = code; } }

const enc = (v) => {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "string") return { stringValue: v };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
};
const dec = (v) => {
  if ("stringValue" in v) return v.stringValue; if ("integerValue" in v) return Number(v.integerValue); if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue; if ("nullValue" in v) return null;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(dec);
  if ("mapValue" in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)]));
  return null;
};

export class CloudClient {
  constructor({ projectId, apiKey, email, password, fetchFn = (...a) => fetch(...a), timeoutMs = 10000, now = Date.now }) {
    Object.assign(this, { projectId, apiKey, email, password, fetchFn, timeoutMs, now }); this.token = null; this.exp = 0; this.pending = null;
  }
  async #call(url, init = {}) {
    const ac = new AbortController(); const to = setTimeout(() => ac.abort(), this.timeoutMs);
    try {
      const r = await this.fetchFn(url, { ...init, signal: ac.signal });
      if (r.ok) return r;
      if (r.status === 429) throw new CloudError("quota", "Limite gratuito raggiunto");
      let st = ""; try { st = (await r.json())?.error?.status || ""; } catch { /* corpo non JSON */ }
      if (st === "RESOURCE_EXHAUSTED") throw new CloudError("quota", "Limite gratuito raggiunto");
      if (r.status === 401 || r.status === 403) throw new CloudError("permesso", "Accesso negato");
      throw new CloudError("altro", `Errore ${r.status}`);
    } catch (e) {
      if (e instanceof CloudError) throw e;
      if (e?.name === "AbortError") throw new CloudError("timeout", "Il servizio non risponde");
      throw new CloudError("rete", "Rete non raggiungibile");
    } finally { clearTimeout(to); }
  }
  async signIn() {
    let r;
    try {
      r = await this.#call(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(this.apiKey)}`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: this.email, password: this.password, returnSecureToken: true }) });
    } catch (e) { if (e.code === "altro") throw new CloudError("permesso", "Email o password non valide"); throw e; } // Firebase risponde 400 se i dati sono sbagliati
    const j = await r.json(); this.token = j.idToken; this.exp = this.now() + (Number(j.expiresIn || 3600) - 60) * 1000;
  }
  async #auth() { if (!this.token || this.now() >= this.exp) { this.pending ||= this.signIn().finally(() => { this.pending = null; }); await this.pending; } return { Authorization: `Bearer ${this.token}`, "Content-Type": "application/json" }; }
  #url(path) { return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(this.projectId)}/databases/(default)/documents/${path}`; }
  async set(path, doc) { await this.#call(this.#url(path), { method: "PATCH", headers: await this.#auth(), body: JSON.stringify({ fields: enc(doc).mapValue.fields }) }); }
  async delete(path) { try { await this.#call(this.#url(path), { method: "DELETE", headers: await this.#auth() }); } catch (e) { if (!(e.code === "altro" && /404/.test(e.message))) throw e; } }
  async list(collection) {
    const out = []; let tok = "";
    do {
      const r = await this.#call(this.#url(collection) + `?pageSize=300${tok ? "&pageToken=" + encodeURIComponent(tok) : ""}`, { headers: await this.#auth() });
      const j = await r.json();
      for (const d of j.documents || []) out.push({ id: d.name.split("/").pop(), ...dec({ mapValue: { fields: d.fields || {} } }) });
      tok = j.nextPageToken || "";
    } while (tok);
    return out;
  }
}

/** versione in memoria per i test */
export class MemCloud {
  constructor() { this.docs = new Map(); this.err = null; this.writes = 0; }
  failWith(e) { this.err = e; }
  #chk() { if (this.err) throw this.err; }
  async signIn() { this.#chk(); }
  async set(path, doc) { this.#chk(); this.writes++; this.docs.set(path, structuredClone(doc)); }
  async delete(path) { this.#chk(); this.docs.delete(path); }
  async list(col) { this.#chk(); return [...this.docs].filter(([p]) => p.startsWith(col + "/") && !p.slice(col.length + 1).includes("/")).map(([p, d]) => ({ id: p.slice(col.length + 1), ...structuredClone(d) })); }
}
