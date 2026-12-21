// La regola "produzione o anteprima" decide il NOME dell'archivio dati: se sbagliasse in produzione, l'iPad sembrerebbe vuoto.
// Qui la si prova con indirizzi finti, in particolare quello VERO di produzione.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

function ambiente(hostname, pathname) {
  const codice = fs.readFileSync(new URL("../src/ambiente.js", import.meta.url), "utf8").replace(/^export const /gm, "var ").replace(/\nif \(ANTEPRIMA\)[\s\S]*$/, "");
  const ctx = { location: { hostname, pathname } }; vm.runInNewContext(codice, ctx); return { ANTEPRIMA: ctx.ANTEPRIMA, NS: ctx.NS };
}
test("PRODUZIONE vera (tigrener.github.io/nd-gestionale/): nessun prefisso, stessi nomi di sempre", () => {
  for (const p of ["/nd-gestionale/", "/nd-gestionale/index.html", "/nd-gestionale/c/", "/nd-gestionale/c/admin.html"]) assert.deepEqual(ambiente("tigrener.github.io", p), { ANTEPRIMA: false, NS: "" }, p);
});
test("computer e prove locali (localhost): come la produzione", () => { for (const p of ["/", "/index.html", "/c/"]) assert.deepEqual(ambiente("localhost", p), { ANTEPRIMA: false, NS: "" }, p); });
test("ANTEPRIMA (nd-anteprima e /anteprima/): prefisso, dati separati", () => {
  assert.deepEqual(ambiente("tigrener.github.io", "/nd-anteprima/"), { ANTEPRIMA: true, NS: "anteprima-" }); assert.deepEqual(ambiente("localhost", "/anteprima/"), { ANTEPRIMA: true, NS: "anteprima-" });
});
test("il sito di produzione non dipende dal nome di un altro archivio", () => { assert.equal(ambiente("tigrener.github.io", "/nd-gestionale-altro/").ANTEPRIMA, true); });
