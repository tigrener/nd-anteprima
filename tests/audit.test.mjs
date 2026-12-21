// Prova dell'AUDIT: rompe apposta una copia del progetto e controlla che l'audit se ne accorga.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execSync, spawnSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
function copyProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ndaudit-"));
  const files = execSync("git ls-files", { cwd: ROOT }).toString().split("\n").filter(Boolean).concat(["scripts/audit.mjs"]);
  for (const f of new Set(files)) { if (!fs.existsSync(path.join(ROOT, f))) continue; fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.copyFileSync(path.join(ROOT, f), path.join(dir, f)); }
  execSync("git init -q && git add -A", { cwd: dir });
  return dir;
}
const run = (dir) => { const r = spawnSync("node", ["scripts/audit.mjs"], { cwd: dir, encoding: "utf8" }); return { code: r.status, out: r.stdout }; };
function mutate(file, fn) { const dir = copyProject(); const p = path.join(dir, file); fs.writeFileSync(p, fn(fs.readFileSync(p, "utf8"))); execSync("git add -A", { cwd: dir }); const r = run(dir); fs.rmSync(dir, { recursive: true, force: true }); return r; }

test("il progetto com'è: audit senza errori", () => { const dir = copyProject(); const r = run(dir); fs.rmSync(dir, { recursive: true, force: true }); assert.equal(r.code, 0, r.out); assert.match(r.out, /0 errori/); });

test("euro sul tagliandino → ERRORE", () => {
  const r = mutate("src/app.js", (s) => s.replace('<div class="tbox"><span class="tv">${fmt(v.punti)}</span>', '<div class="tbox"><span class="tv">${fmt(v.punti)} (≈ 5 €)</span>'));
  assert.equal(r.code, 1); assert.match(r.out, /\[tagliandino\]|\[euro-clienti\]/);
});

test("buoni omaggio sul tagliandino → ERRORE", () => {
  const r = mutate("src/app.js", (s) => s.replace('<div class="tx">', '<div class="tx">${v.fish} omaggi '));
  assert.equal(r.code, 1); assert.match(r.out, /\[tagliandino\]/);
});

test("importo in euro nella scheda del catalogo → ERRORE", () => {
  const r = mutate("src/app.js", (s) => s.replace('<div class="pts">${p.bozza ? "punti da inserire"', '<div class="pts">${g.euro(p.punti)} €${p.bozza ? "punti da inserire"'));
  assert.equal(r.code, 1); assert.match(r.out, /\[euro-clienti\]|\[euro-metodo\]/);
});

test("campo di costo nel premio → ERRORE", () => {
  const r = mutate("src/core.js", (s) => s.replace('if ("descrizione" in d) out.descrizione', 'if ("costo" in d) out.costo = Number(d.costo);\n    if ("descrizione" in d) out.descrizione'));
  assert.equal(r.code, 1); assert.match(r.out, /\[euro-premi\]/);
});

test("file importato ma non nella cache offline → ERRORE", () => {
  const r = mutate("sw.js", (s) => s.replace('"src/lettere.js", ', ""));
  assert.equal(r.code, 1); assert.match(r.out, /\[offline-cache\]/); assert.match(r.out, /src\/lettere\.js/);
});

test("la cache cita un file che non esiste → ERRORE", () => {
  const r = mutate("sw.js", (s) => s.replace('"src/lettere.js", ', '"src/lettere.js", "src/non-esiste.js", '));
  assert.equal(r.code, 1); assert.match(r.out, /\[offline-fantasma\]/);
});

test("risorsa da internet (CDN) → ERRORE", () => {
  const r = mutate("index.html", (s) => s.replace('<script src="src/vendor/jsQR.js"></script>', '<script src="https://cdn.example.com/jsQR.js"></script>'));
  assert.equal(r.code, 1); assert.match(r.out, /\[cdn\]/);
});

test("chiave segreta nel codice pubblico → ERRORE", () => {
  const r = mutate("src/backup.js", (s) => s + '\nconst chiave = "' + "ghp" + "_" + 'abcdefghijklmnopqrstuvwxyz0123456789AB";\n');
  assert.equal(r.code, 1); assert.match(r.out, /\[segreti\]/);
});

test("operazione che modifica dati SENZA controllo permessi → ERRORE", () => {
  const r = mutate("src/core.js", (s) => s.replace('  async setPrizeArchived(id, archiviato) {\n    this.#need("admin");', '  async setPrizeArchived(id, archiviato) {'));
  assert.equal(r.code, 1); assert.match(r.out, /\[permessi\]/); assert.match(r.out, /setPrizeArchived/);
});

test("spesa del cliente senza permesso admin → ERRORE", () => {
  const r = mutate("src/core.js", (s) => s.replace('spesaCliente(customerId) { this.#need("admin");', 'spesaCliente(customerId) {'));
  assert.equal(r.code, 1); assert.match(r.out, /\[spesa-admin\]/);
});

test("testo dell'utente scritto senza protezione esc() → AVVISO xss", () => {
  const r = mutate("src/app.js", (s) => s.replace('<h2 style="margin:8px 0 0">${esc(p.nome)}</h2>', '<h2 style="margin:8px 0 0">${p.nome}</h2>'));
  assert.match(r.out, /\[xss\]/); assert.match(r.out, /p\.nome/);
});

test("il QR contiene altro oltre al codice → ERRORE", () => {
  const r = mutate("src/app.js", (s) => s.replace('${qrSvg(voucherUrl(v.codice))}<div class="c">', '${qrSvg(voucherUrl(v.codice) + v.fish)}<div class="c">'));
  assert.equal(r.code, 1); assert.match(r.out, /\[qr-contenuto\]/);
});

test("dipendenza di esecuzione aggiunta al package.json → ERRORE", () => {
  const r = mutate("package.json", (s) => s.replace('"scripts"', '"dependencies": { "lodash": "4.0.0" },\n  "scripts"'));
  assert.equal(r.code, 1); assert.match(r.out, /\[dipendenze\]/);
});

test("fidelizzazione: euro nella pagina cliente → ERRORE", () => {
  const r = mutate("c/cliente.js", (s) => s.replace("Il tuo buono", "Il tuo buono da 5 euro"));
  assert.equal(r.code, 1); assert.match(r.out, /\[cliente-interno\]/);
});
test("fidelizzazione: fish nello specchio online → ERRORE", () => {
  const r = mutate("src/mirror.js", (s) => s.replace("punti: v.punti,", "punti: v.punti, fish: 1,"));
  assert.equal(r.code, 1); assert.match(r.out, /\[cliente-interno\]/);
});
test("regole aperte a tutti → ERRORE", () => {
  const r = mutate("firebase/firestore.rules", (s) => s.replace("allow write: if operatore();\n    }\n    // Conto", "allow write: if true;\n    }\n    // Conto"));
  assert.equal(r.code, 1); assert.match(r.out, /\[regole\]/);
});
test("UID reale dell'operatore scritto nelle regole del repository pubblico → ERRORE", () => {
  const r = mutate("firebase/firestore.rules", (s) => s.replace('function operatore() { return request.auth != null && request.auth.uid == "__OPERATORE_UID__"; }', 'function operatore() { return request.auth != null && request.auth.uid == "AbC123RealUid"; }'));
  assert.equal(r.code, 1); assert.match(r.out, /\[regole\]/);
});
test("chiave API Google in src/app.js → ERRORE, ma l'apiKey web di Firebase in src/pubblico.js è ammessa", () => {
  const chiave = "AIza" + "x".repeat(35);
  assert.equal(mutate("src/app.js", (s) => s + `\nconst k = "${chiave}";\n`).code, 1);
  const r = mutate("src/pubblico.js", (s) => s.replace(/apiKey: "[^"]+"/, `apiKey: "${chiave}"`));
  assert.equal(r.code, 0, r.out);
});
test("email dentro c/config.js → ERRORE", () => {
  const r = mutate("c/config.js", (s) => s.replace('contatto: ""', 'contatto: "nome@esempio.it"'));
  assert.equal(r.code, 1); assert.match(r.out, /\[cliente-config\]/);
});

test("pagina di gestione coupon: può vietare la parola euro ma non mostrare fish/omaggi → ERRORE", () => {
  assert.equal(mutate("c/admin.js", (s) => s.replace('h("h1", {}, "Gestione coupon")', 'h("h1", {}, "Gestione coupon e omaggi")')).code, 1);
});

test("CSP: se si toglie la politica di sicurezza dalla pagina cliente → ERRORE", () => {
  const r = mutate("c/index.html", (s) => s.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, "")); assert.equal(r.code, 1); assert.match(r.out, /\[csp\]/);
});
test("CSP: uno script scritto dentro la pagina o un indirizzo non previsto → ERRORE", () => {
  assert.equal(mutate("index.html", (s) => s.replace('<script src="src/avvio.js"></script>', "<script>window.x=1</script>")).code, 1);
  const r = mutate("c/admin.html", (s) => s.replace("https://identitytoolkit.googleapis.com", "https://cattivo.example.org")); assert.equal(r.code, 1); assert.match(r.out, /\[csp\]/);
});
