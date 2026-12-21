import test from "node:test";
import assert from "node:assert/strict";
import { CloudClient, CloudError, MemCloud } from "../src/cloud.js";

const json = (o, status = 200) => ({ ok: status < 300, status, json: async () => o });
function mk(handler, extra = {}) {
  const calls = [];
  const fetchFn = async (url, init = {}) => { calls.push({ url, init }); return handler(url, init, calls); };
  return { calls, c: new CloudClient({ projectId: "p1", apiKey: "K", email: "o@example.it", password: "pw", fetchFn, timeoutMs: 50, ...extra }) };
}
const auth = (url) => url.includes("signInWithPassword") ? json({ idToken: "T1", expiresIn: "3600" }) : null;

test("set: PATCH con valori tipizzati e token", async () => {
  const { c, calls } = mk((u) => auth(u) || json({}));
  await c.set("membri/u1", { nome: "A", punti: 5, ok: true, lista: [{ k: "x" }], nullo: null });
  const w = calls.find((x) => x.url.includes("/documents/membri/u1"));
  assert.equal(w.init.method, "PATCH"); assert.equal(w.init.headers.Authorization, "Bearer T1");
  const f = JSON.parse(w.init.body).fields;
  assert.deepEqual(f.nome, { stringValue: "A" }); assert.deepEqual(f.punti, { integerValue: "5" }); assert.deepEqual(f.ok, { booleanValue: true });
  assert.deepEqual(f.nullo, { nullValue: null }); assert.deepEqual(f.lista.arrayValue.values[0].mapValue.fields.k, { stringValue: "x" });
});

test("list: converte i valori in oggetti semplici e segue le pagine", async () => {
  let n = 0;
  const { c } = mk((u) => auth(u) || (n++ === 0
    ? json({ documents: [{ name: "projects/p1/databases/(default)/documents/richieste/k1", fields: { uid: { stringValue: "u1" }, ts: { integerValue: "9" } } }], nextPageToken: "N" })
    : json({ documents: [{ name: "projects/p1/databases/(default)/documents/richieste/k2", fields: { uid: { stringValue: "u2" } } }] })));
  assert.deepEqual(await c.list("richieste"), [{ id: "k1", uid: "u1", ts: 9 }, { id: "k2", uid: "u2" }]);
});

test("errori tipizzati: quota, permesso, rete, timeout", async () => {
  const code = async (h) => { const { c } = mk((u, i) => auth(u) || h(u, i)); try { await c.delete("a/b"); } catch (e) { return e instanceof CloudError ? e.code : "?"; } };
  assert.equal(await code(() => json({ error: { status: "RESOURCE_EXHAUSTED" } }, 429)), "quota");
  assert.equal(await code(() => json({}, 403)), "permesso");
  assert.equal(await code(() => { throw new TypeError("Load failed"); }), "rete");
  assert.equal(await code((u, i) => new Promise((res, rej) => i.signal.addEventListener("abort", () => rej(Object.assign(new Error("x"), { name: "AbortError" }))))), "timeout");
});

test("il token si rinnova una sola volta alla scadenza", async () => {
  let t = 1000, logins = 0;
  const { c } = mk((u) => { if (u.includes("signInWithPassword")) { logins++; return json({ idToken: "T" + logins, expiresIn: "100" }); } return json({}); }, { now: () => t });
  await c.set("a/b", { x: 1 }); await c.set("a/b", { x: 2 }); assert.equal(logins, 1);
  t += 200000; await c.set("a/b", { x: 3 }); assert.equal(logins, 2);
});

test("MemCloud: set/list/delete e guasti simulati", async () => {
  const m = new MemCloud(); await m.set("richieste/k", { uid: "u" });
  assert.deepEqual(await m.list("richieste"), [{ id: "k", uid: "u" }]);
  m.failWith(new CloudError("rete", "giù")); await assert.rejects(m.set("a/b", {}), (e) => e.code === "rete");
  m.failWith(null); await m.delete("richieste/k"); assert.deepEqual(await m.list("richieste"), []);
});
