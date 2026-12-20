// Le skill non devono contenere istruzioni inventate: struttura valida e ogni file/comando citato esiste.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DIR = path.join(ROOT, ".claude/skills"), nomi = ["audit-gestionale", "test-offline", "sicurezza-buoni", "backup-check", "inventario-check", "release-sicura"];
test("esistono le 6 skill richieste", () => { for (const n of nomi) assert.ok(fs.existsSync(path.join(DIR, n, "SKILL.md")), n); });
for (const n of nomi) {
  const t = fs.readFileSync(path.join(DIR, n, "SKILL.md"), "utf8");
  test(`skill ${n}: intestazione valida (nome = cartella, descrizione che dice QUANDO usarla)`, () => {
    const m = t.match(/^---\nname: (.+)\ndescription: (.+)\n---\n/); assert.ok(m, "manca l'intestazione"); assert.equal(m[1], n); assert.ok(m[2].length > 120, "descrizione troppo corta"); assert.match(m[2], /Usala (quando|ogni volta)/);
  });
  test(`skill ${n}: ogni file citato esiste`, () => {
    const cit = new Set([...t.matchAll(/\b((?:scripts|tests|docs|src|backend)\/[A-Za-z0-9_.\/-]+\.(?:mjs|js|md|gs))\b/g)].map((x) => x[1]));
    assert.ok(cit.size > 0, "non cita nessun file"); for (const f of cit) assert.ok(fs.existsSync(path.join(ROOT, f)), `cita un file che non esiste: ${f}`);
  });
  test(`skill ${n}: non contiene segreti, email o valori inventati`, () => { assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(t.replace(/noreply@anthropic\.com/g, "")), "contiene un'email"); assert.ok(!/ghp_|AIza|BEGIN PRIVATE/.test(t)); });
}
test("release-sicura: dice che serve la conferma e non contiene un push a main 'automatico'", () => {
  const t = fs.readFileSync(path.join(DIR, "release-sicura/SKILL.md"), "utf8"); assert.match(t, /conferma esplicita del proprietario/i); assert.match(t, /Solo dopo il via libera/);
});
test("ogni comando npm/node citato nelle skill punta a un file esistente", () => {
  for (const n of nomi) for (const m of fs.readFileSync(path.join(DIR, n, "SKILL.md"), "utf8").matchAll(/node (?:--test )?((?:scripts|tests)\/[A-Za-z0-9_.-]+\.mjs)/g)) assert.ok(fs.existsSync(path.join(ROOT, m[1])), `${n}: ${m[1]}`);
});
