// Il service worker deve gestire SOLO le pagine dell'app: mai servizi esterni (Firebase/Drive) né la pagina dei clienti (/c/).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

function carica() {
  const handlers = {}; const ctx = { self: { location: { origin: "https://tigrener.github.io", hostname: "tigrener.github.io", pathname: "/nd-gestionale/sw.js" }, addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting() {}, clients: { claim() {} } }, caches: { open: async () => ({ addAll: async () => {}, put: async () => {} }), keys: async () => [], match: async () => undefined }, URL, fetch: async () => ({ clone: () => ({}) }) };
  vm.runInNewContext(fs.readFileSync(new URL("../sw.js", import.meta.url), "utf8"), ctx); return handlers.fetch;
}
const gestita = (url, method = "GET") => { let r = false; carica()({ request: { url, method }, respondWith: () => { r = true; } }); return r; };

test("pagine e file dell'app: gestiti dal service worker", () => {
  assert.equal(gestita("https://tigrener.github.io/nd-gestionale/index.html"), true);
  assert.equal(gestita("https://tigrener.github.io/nd-gestionale/src/app.js"), true);
});
test("servizi esterni (Firebase, Drive): mai gestiti", () => {
  assert.equal(gestita("https://firestore.googleapis.com/v1/projects/p/databases/(default)/documents/richieste"), false);
  assert.equal(gestita("https://script.google.com/macros/s/x/exec"), false);
});
test("pagina dei clienti /c/: mai gestita; richieste non-GET: mai gestite", () => {
  assert.equal(gestita("https://tigrener.github.io/nd-gestionale/c/"), false);
  assert.equal(gestita("https://tigrener.github.io/nd-gestionale/c/cliente.js"), false);
  assert.equal(gestita("https://tigrener.github.io/nd-gestionale/index.html", "POST"), false);
});
