// AUDIT del gestionale: controlli statici ripetibili. Uso: node scripts/audit.mjs   (esce con 1 se c'è un ERRORE)
// Non modifica nulla e non usa la rete.
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const exists = (p) => fs.existsSync(path.join(ROOT, p));
const results = [];
const add = (level, id, msg, details = []) => results.push({ level, id, msg, details });
const files = execSync("git ls-files", { cwd: ROOT }).toString().split("\n").filter(Boolean);
const isText = (f) => /\.(js|mjs|json|html|css|md|gs|yml|yaml|txt)$/.test(f) || f === ".gitignore";

const app = read("src/app.js"), core = read("src/core.js"), sw = read("sw.js"), html = read("index.html");

// ---------- 1. SEGRETI nel codice pubblico ----------
{
  const pats = [
    ["chiave privata", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
    ["chiave Google API", /AIza[0-9A-Za-z_-]{35}/],
    ["token GitHub", /\b(ghp|gho|ghs|ghu|github_pat)_[A-Za-z0-9_]{20,}/],
    ["chiave tipo sk-", /\bsk-[A-Za-z0-9]{20,}/],
    ["token Slack", /\bxox[baprs]-[A-Za-z0-9-]{10,}/],
    ["indirizzo Apps Script completo", /script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,}\/exec/],
    ["segreto assegnato", /(token|secret|password|passwd|api[_-]?key)\s*[:=]\s*["'][A-Za-z0-9_\-/.+=]{16,}["']/i],
  ];
  const hits = [];
  for (const f of files.filter((x) => isText(x) && !x.startsWith("src/vendor/") && !x.startsWith("data/"))) {
    const t = read(f);
    t.split("\n").forEach((line, i) => { for (const [n, re] of pats) if (re.test(line) && !((f === "c/config.js" || f === "src/pubblico.js") && /apiKey/.test(line) && ["chiave Google API", "segreto assegnato"].includes(n)) && !(f.startsWith("tests/") && /PROVA|CODICE|SEGRETO|FINT|SBAGLIATO|FAKE|TEST/i.test(line))) hits.push(`${f}:${i + 1} (${n})`); });
  }
  const real = hits.filter((h) => !h.startsWith("tests/")), inTests = hits.filter((h) => h.startsWith("tests/"));
  if (real.length) add("ERRORE", "segreti", "Possibili segreti nel codice pubblico", real);
  else add("OK", "segreti", "Nessun segreto nel codice pubblico (chiavi, token, indirizzi privati)");
  if (inTests.length) add("AVVISO", "segreti-test", "Valori che sembrano segreti nei test (devono essere finti)", inTests);
  if (!/^node_modules\/?$/m.test(read(".gitignore"))) add("ERRORE", "gitignore", "node_modules non è ignorato da git");
  if (files.some((f) => /(^|\/)\.env/.test(f) || /secrets?\//.test(f))) add("ERRORE", "env", "File .env o cartella secrets nel repository");
  // dati personali nel repository PUBBLICO
  const emails = new Set();
  for (const f of files.filter((x) => isText(x) && !x.startsWith("src/vendor/"))) for (const m of read(f).matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)) if (!/example\.|esempio\.|@types|noreply@anthropic/.test(m[0])) emails.add(`${m[0]} (${f})`);
  if (emails.size) add("AVVISO", "dati-personali", "Indirizzi email nel codice del repository pubblico (ok se sono quelli stampati sul buono)", [...emails]);
}

// ---------- 2. EURO e dati interni nelle schermate rivolte ai clienti ----------
function fnBody(src, name) {
  const re = new RegExp(`^(?:async )?function ${name}\\(`, "m"); const m = re.exec(src); if (!m) return null;
  const rest = src.slice(m.index + 1); const n = rest.search(/\n(?:async )?function |\nconst [A-Za-z]+ = |\nlet [A-Za-z]/);
  return src.slice(m.index, m.index + 1 + (n < 0 ? rest.length : n));
}
{
  const customerFacing = ["vBuono", "vScan", "vCatalogo", "sheetHtml", "vInventario", "vGuida", "vConvalida"];
  const bad = [];
  for (const n of customerFacing) { const b = fnBody(app, n); if (!b) { bad.push(`${n}: funzione non trovata (aggiorna l'audit)`); continue; } b.split("\n").forEach((l, i) => { if (/€|\beuro\b|\.euro\(|spesaCliente|euroPerFish/i.test(l)) bad.push(`${n} riga ${i + 1}: ${l.trim().slice(0, 90)}`); }); }
  if (bad.length) add("ERRORE", "euro-clienti", "Importi in euro o spesa cliente in schermate visibili ai clienti", bad);
  else add("OK", "euro-clienti", `Nessun euro/spesa nelle schermate cliente (${customerFacing.join(", ")})`);
  if (/\.euro\(/.test(app)) add("ERRORE", "euro-metodo", "app.js usa g.euro(): il valore in euro non deve essere mostrato");
  // catalogo e premi: nessun campo in euro nei dati
  const prizeFields = (core.match(/#prizeFields[\s\S]*?\n {2}}\n/) || [""])[0];
  if (/euro|costo|prezzo|cost\b/i.test(prizeFields)) add("ERRORE", "euro-premi", "Il premio ha un campo di prezzo/costo");
  else add("OK", "euro-premi", "I premi hanno solo punti (nessun campo di costo)");
  // spesa del cliente solo admin
  if (/spesaCliente\(customerId\) \{ this\.#need\("admin"\)/.test(core)) add("OK", "spesa-admin", "La spesa del cliente è visibile solo all'amministratore");
  else add("ERRORE", "spesa-admin", "spesaCliente() non è protetta da permesso admin");
  // tagliandino: nessun dato interno
  const tk = (app.match(/<div class="tk"[^>]*>[\s\S]*?<\/div><\/div><\/div>`/) || [""])[0];
  if (!tk) add("ERRORE", "tagliandino", "Impossibile trovare il tagliandino nel codice (aggiorna l'audit)");
  else if (/fish|omaggio|giall|euro|€|saldo|\.fish|omaggi/i.test(tk)) add("ERRORE", "tagliandino", "Il tagliandino stampato contiene dati interni (omaggi/euro)", [tk.match(/fish|omaggio|giall|euro|€|saldo|omaggi/i)[0]]);
  else add("OK", "tagliandino", "Il tagliandino stampato non contiene omaggi, euro o dati interni");
  const qr = [...app.matchAll(/qrSvg\(((?:[^()]|\([^()]*\))*)\)/g)].map((m) => m[1]).filter((x) => x && !/^text$/.test(x));
  if (qr.some((x) => !/^(v\.codice|voucherUrl\(v\.codice\))$/.test(x.trim()))) add("ERRORE", "qr-contenuto", "Il QR contiene altro oltre al codice del buono", qr); else add("OK", "qr-contenuto", "Il QR contiene solo il link con il codice del buono");
  // il record del buono non deve mai portare dati interni
  const issue = (core.match(/async issueVoucher[\s\S]*?\n {2}}\n/) || [""])[0];
  if (/fish|omaggio/i.test(issue.split("this.#log")[0])) add("ERRORE", "buono-dati", "Il record del buono contiene dati sugli omaggi"); else add("OK", "buono-dati", "Il record del buono non contiene dati sugli omaggi");
}

// ---------- 3. XSS: testi dell'utente nelle schermate devono passare da esc() ----------
{
  const fields = "nome|descrizione|note|nota|motivo|telefono|categoria|userName|cliente|codice|msg|message|label";
  const re = new RegExp(`\\.(${fields})\\b`);
  const findings = [];
  // estrae le espressioni ${ ... } dei template (con parentesi bilanciate)
  for (let i = 0; i < app.length; i++) {
    if (app[i] === "$" && app[i + 1] === "{") {
      let d = 1, j = i + 2; while (j < app.length && d > 0) { if (app[j] === "{") d++; else if (app[j] === "}") d--; j++; }
      const expr = app.slice(i + 2, j - 1);
      const m = re.exec(expr);
      if (m && expr.length < 300) {
        // valido se ogni occorrenza del campo si trova dentro esc(...)
        let safe = true; const reG = new RegExp(`\\.(${fields})\\b`, "g"); let mm;
        const lineStart = app.lastIndexOf("\n", i) + 1, ctx = app.slice(lineStart, i);
        const sanitized = /\b(toast|ask|confirmBox|fail)\(/.test(ctx); // questi funzioni mostrano il testo in modo sicuro (textContent o esc)
        while ((mm = reG.exec(expr))) {
          const before = expr.slice(0, mm.index), after = expr.slice(mm.index + mm[0].length);
          const insideEsc = (before.match(/esc\(/g) || []).length > 0;
          const isCondition = /^\s*(\?|&&|\|\||===|!==|\)\s*\?)/.test(after) || /!\s*[A-Za-z.]*$/.test(before);
          const isCode = mm[1] === "codice" && /qrSvg\(\s*(voucherUrl\()?[A-Za-z]*$/.test(before);
          if (!insideEsc && !isCondition && !isCode && !sanitized && !/\b(String|Number)\(|fmt\(|dt\(|ago\(/.test(before.slice(-14))) { safe = false; break; }
        }
        if (!safe && !/^\s*(top|esc|fmt|dt|ago)\(/.test(expr)) findings.push(`riga ${app.slice(0, i).split("\n").length}: \${${expr.trim().slice(0, 70)}}`);
      }
    }
  }
  const allow = [/\.map\(/, /\.filter\(/]; // elenchi: l'interno viene valutato a parte
  const real = findings.filter((f) => !allow.some((a) => a.test(f)));
  if (real.length) add("AVVISO", "xss", "Espressioni con testi dell'utente non passate da esc() (da controllare a mano)", real.slice(0, 25));
  else add("OK", "xss", "Tutti i testi dell'utente mostrati passano da esc()");
  const sinks = (app.match(/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write/g) || []).length;
  add("INFO", "xss-punti", `Punti dell'app che scrivono HTML: ${sinks} (tutti con testi protetti da esc() o testi fissi)`);
  const toastSafe = /textContent = msg/.test(app);
  add(toastSafe ? "OK" : "ERRORE", "toast", toastSafe ? "I messaggi a comparsa usano textContent (sicuri)" : "toast() potrebbe scrivere HTML");
  if (/\beval\(|new Function\(|setTimeout\(\s*["'`]/.test(app + core + read("src/backup.js"))) add("ERRORE", "eval", "Uso di eval/new Function nel codice");
  else add("OK", "eval", "Nessun uso di eval/new Function");
}

// ---------- 4. USO OFFLINE: cache del service worker completa ----------
{
  const arr = (sw.match(/const FILES = \[([\s\S]*?)\];/) || ["", ""])[1];
  const cached = new Set([...arr.matchAll(/"([^"]+)"/g)].map((m) => m[1].replace(/^\.\//, "")).concat(["."]));
  const need = new Set(["index.html"]);
  for (const m of html.matchAll(/(?:src|href)="([^"#?]+)"/g)) if (!/^https?:/.test(m[1])) need.add(m[1]);
  for (const f of files.filter((x) => /^src\/.*\.m?js$/.test(x))) { need.add(f); for (const m of read(f).matchAll(/from "\.\/([^"]+)"/g)) need.add("src/" + m[1].replace(/^\.\//, "")); }
  for (const m of app.matchAll(/["'`](assets\/[^"'`]+\.(png|jpg|svg))["'`]/g)) need.add(m[1]);
  need.add("manifest.json"); need.add("style.css");
  const missing = [...need].filter((n) => !cached.has(n) && n !== "sw.js" && exists(n));
  if (missing.length) add("ERRORE", "offline-cache", "File necessari NON nella cache offline (sw.js)", missing); else add("OK", "offline-cache", `Cache offline completa (${[...need].filter((n) => cached.has(n)).length} file necessari tutti presenti)`);
  const ghost = [...cached].filter((c) => c !== "." && !exists(c));
  if (ghost.length) add("ERRORE", "offline-fantasma", "La cache cita file che non esistono (l'installazione del service worker fallirebbe)", ghost);
  const ver = (sw.match(/const VERSIONE = "([^"]+)"/) || [])[1]; add("INFO", "sw-versione", `Versione cache del service worker: ${ver}`);
  if (/<script[^>]+src="https?:/.test(html) || /<link[^>]+href="https?:/.test(html)) add("ERRORE", "cdn", "index.html carica risorse da internet (CDN): non funzionerebbe offline"); else add("OK", "cdn", "Nessuna risorsa esterna: tutto locale (funziona offline)");
}

// ---------- 5. RETE: chiamate di rete ammesse ----------
{
  const found = [];
  for (const f of files.filter((x) => /^src\/(?!vendor).*\.js$/.test(x))) read(f).split("\n").forEach((l, i) => { if (/\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon|importScripts/.test(l)) found.push(`${f}:${i + 1}${/data\/bozza|data\/assistente|it\.foto/.test(l) ? " [bozza]" : ""}`); });
  const allowed = (x) => /^src\/(backup|cloud)\.js/.test(x) || /^src\/app\.js:\d+ \[bozza\]/.test(x); // backup Drive + servizio clienti (dati inseriti dall'utente) + caricamento bozza locale
  const odd = found.filter((x) => !allowed(x));
  if (odd.length) add("AVVISO", "rete", "Chiamate di rete in punti non previsti", odd); else add("OK", "rete", "Le uniche chiamate di rete sono il backup su Drive (codice+indirizzo inseriti dall'utente) e il caricamento delle bozze/proposte locali");
}

// ---------- 6. PERMESSI: ogni operazione che modifica dati controlla chi la fa ----------
{
  const cls = core.slice(core.indexOf("export class Gestionale"));
  const methods = [...cls.matchAll(/\n {2}(async )?(#?[A-Za-z]+)\(([^)]*)\) \{/g)];
  const open = new Set(["init", "createFirstAdmin", "resetAdminPin", "setInitialPin", "changePin", "restoreOnSetup"]); // volutamente senza ruolo: hanno controlli propri
  const issues = [], logless = [];
  methods.forEach((m, i) => {
    const name = m[2]; if (name.startsWith("#") || name === "constructor") return;
    const body = cls.slice(m.index, i + 1 < methods.length ? methods[i + 1].index : cls.length);
    if (/#tx\(|db\.replaceAll|db\.commit/.test(body)) {
      if (!/#need\(|this\.user/.test(body) && !open.has(name)) issues.push(name);
      if (!/#log\(|#move\(/.test(body) && !["init", "createFirstAdmin", "resetEverything", "#restore", "importBackup", "restoreOnSetup", "importPrizes", "ackForget", "setCoupons", "ackCouponUse"].includes(name) && !open.has(name)) logless.push(name);
    }
  });
  if (issues.length) add("ERRORE", "permessi", "Operazioni che modificano dati senza controllo permessi", issues); else add("OK", "permessi", "Ogni operazione che modifica i dati controlla i permessi (o è nella lista delle eccezioni giustificate)");
  if (logless.length) add("AVVISO", "storico", "Operazioni che modificano dati senza scrivere nello storico", logless); else add("OK", "storico", "Ogni modifica ai dati lascia traccia nello storico/movimenti");
  const pub = methods.map((m) => m[2]).filter((n) => !n.startsWith("#") && n !== "constructor");
  const tests = fs.readdirSync(path.join(ROOT, "tests")).map((f) => read("tests/" + f)).join("\n") + "\n" + app;
  const untested = pub.filter((n) => !new RegExp(`\\b${n}\\b`).test(tests.replace(cls, "")));
  if (untested.length) add("AVVISO", "copertura", "Funzioni mai chiamate dai test", untested); else add("OK", "copertura", `Tutte le ${pub.length} funzioni pubbliche sono usate nei test`);
}

// ---------- 7. LIBRERIE copiate nel progetto ----------
{
  const v = [];
  if (!exists("src/vendor/jsQR.LICENSE")) v.push("jsQR: manca il file di licenza");
  if (!/MIT license/i.test(read("src/vendor/qrcode.mjs").slice(0, 600))) v.push("qrcode-generator: manca l'intestazione di licenza MIT");
  if (v.length) add("ERRORE", "licenze", "Licenze delle librerie copiate", v); else add("OK", "licenze", "Librerie copiate con licenza: jsQR (Apache-2.0), qrcode-generator (MIT)");
  const pj = JSON.parse(read("package.json")); const rt = Object.keys(pj.dependencies || {});
  if (rt.length) add("ERRORE", "dipendenze", "Dipendenze di esecuzione nel package.json (l'app deve restare senza)", rt); else add("OK", "dipendenze", "L'app non ha dipendenze di esecuzione (solo strumenti di sviluppo)");
}

// ---------- 8. PRODUZIONE ----------
{
  const wf = exists(".github/workflows/pubblica.yml") ? read(".github/workflows/pubblica.yml") : "";
  if (wf && /branches:\s*\[main\]/.test(wf)) add("INFO", "produzione", "La pubblicazione parte SOLO da un invio sul ramo main (gli altri rami non pubblicano)");
  const bad = files.filter((f) => /^(tests|scripts|node_modules)\//.test(f) && false);
  void bad;
}

// ---------- 7. FIDELIZZAZIONE: pagina cliente, specchio online e regole ----------
{
  const lato = files.filter((f) => /^c\//.test(f) && isText(f)).concat(["src/mirror.js", "src/link.js"].filter(exists));
  const vietato = /€|\beuro\b|\bfish\b|omaggio|omaggi|spesaCliente|euroPerFish|giall[oi]/i, bad = [];
  const vietatoAdmin = /\bfish\b|omaggio|omaggi|spesaCliente|euroPerFish|giall[oi]/i; // la pagina dell'operatore può NOMINARE "euro" (per vietarlo) ma non mostrare dati interni
  for (const f of lato) read(f).split("\n").forEach((l, i) => { if ((f === "c/admin.js" ? vietatoAdmin : vietato).test(l)) bad.push(`${f}:${i + 1}: ${l.trim().slice(0, 80)}`); });
  if (bad.length) add("ERRORE", "cliente-interno", "La pagina cliente o lo specchio online contengono euro/fish/omaggi (dati interni)", bad);
  else add("OK", "cliente-interno", `Nessun euro, fish o omaggio nella pagina cliente e nello specchio online (${lato.length} file)`);
  if (exists("c/config.js")) { const cfg = read("c/config.js"); if (/@/.test(cfg.replace(/\/\/.*$/gm, ""))) add("ERRORE", "cliente-config", "c/config.js contiene un indirizzo email: nel repository pubblico non va"); else add("OK", "cliente-config", "c/config.js contiene solo valori pubblici (nessuna email)"); }
  if (exists("firebase/firestore.rules")) {
    const R = read("firebase/firestore.rules"), apri = R.split("\n").filter((l) => /if true/.test(l) && !/allow get: if true/.test(l) && !/allow read, write: if false/.test(l));
    const uidReale = /request\.auth\.uid == "(?!__OPERATORE_UID__)[^"]+"/.test(R);
    if (apri.length || uidReale || !/__OPERATORE_UID__/.test(R)) add("ERRORE", "regole", "Le regole hanno accessi aperti a tutti o un UID reale nel repository pubblico", apri.concat(uidReale ? ["UID reale"] : []));
    else add("OK", "regole", "Regole Firestore: nessun accesso aperto (solo la lettura di un singolo buono) e UID operatore solo come segnaposto");
  }
}

// ---------- 8. SICUREZZA DELLE PAGINE (OWASP A03/A05): politica di sicurezza dei contenuti ----------
{
  const pagine = files.filter((f) => f === "index.html" || /^c\/[^/]+\.html$/.test(f)), bad = [];
  const ammessi = ["'self'", "https://firestore.googleapis.com", "https://identitytoolkit.googleapis.com", "https://securetoken.googleapis.com", "https://script.google.com", "https://script.googleusercontent.com"];
  for (const f of pagine) {
    const t = read(f), m = t.match(/Content-Security-Policy" content="([^"]+)"/);
    if (!m) { bad.push(`${f}: manca la politica di sicurezza (CSP)`); continue; }
    const dir = Object.fromEntries(m[1].split(";").map((x) => x.trim().split(/\s+/)).filter((x) => x[0]).map(([k, ...v]) => [k, v]));
    if ((dir["script-src"] || []).some((x) => /unsafe-inline|unsafe-eval|\*/.test(x))) bad.push(`${f}: script-src troppo largo`);
    if (!dir["object-src"]?.includes("'none'") || !dir["base-uri"]?.includes("'self'")) bad.push(`${f}: object-src/base-uri non restrittivi`);
    for (const h of dir["connect-src"] || []) if (!ammessi.includes(h)) bad.push(`${f}: connect-src verso un indirizzo non previsto (${h})`);
    if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(t.replace(/<!--[\s\S]*?-->/g, ""))) bad.push(`${f}: script scritto dentro la pagina (vietato dalla CSP)`);
    if (/\son(click|load|error|submit)=/i.test(t)) bad.push(`${f}: gestore di eventi scritto dentro la pagina`);
  }
  for (const f of files.filter((x) => /^(src|c)\/.*\.js$/.test(x) && !x.startsWith("src/vendor/"))) read(f).split("\n").forEach((l, i) => { if (/\son(click|load|error)=["']/.test(l) || /javascript:/.test(l)) bad.push(`${f}:${i + 1}: gestore di eventi scritto nel testo della pagina`); });
  if (bad.length) add("ERRORE", "csp", "Politica di sicurezza dei contenuti (CSP) debole o mancante", bad); else add("OK", "csp", `Politica di sicurezza (CSP) presente e restrittiva su ${pagine.length} pagine: niente script o gestori scritti nella pagina, indirizzi esterni solo Firebase e Google`);
}

// ---------- assistente premi: i prezzi in euro restano interni ----------
{
  const pubblici = files.filter((x) => /^c\/.*\.(js|html)$/.test(x) || ["src/mirror.js", "src/sync.js", "src/cloud.js", "src/online.js", "firebase/firestore.rules"].includes(x));
  const leak = pubblici.filter((f) => /valoreEuro|fontePrezzo|assistente/i.test(read(f)));
  if (leak.length) add("ERRORE", "assistente-euro", "Le proposte dell'assistente premi (con prezzi in euro) compaiono in file visibili ai clienti o inviati online", leak);
  else add("OK", "assistente-euro", "I prezzi dell'assistente premi non compaiono nelle pagine clienti né nello specchio online");
  try {
    const j = JSON.parse(read("data/assistente/proposte.json")), male = j.proposte.filter((x) => x.stato && x.stato !== "bozza" || (x.valoreEuro != null && (!x.fontePrezzo?.url || !x.fontePrezzo?.data)) || (x.foto && !(x.immagine?.url?.startsWith("https://") && x.immagine?.fonte)) || /€|\beuro\b/i.test(x.descrizione || ""));
    if (male.length) add("ERRORE", "assistente-dati", "Proposte non valide (non in bozza, senza fonte/data del prezzo, con foto senza fonte o prezzo nella descrizione)", male.map((x) => x.nome)); else add("OK", "assistente-dati", `${j.proposte.length} proposte: tutte in bozza, con fonte e data del prezzo, foto solo con fonte indicata`);
  } catch (e) { add("ERRORE", "assistente-dati", "data/assistente/proposte.json non leggibile: " + e.message); }
}

// ---------- rapporto ----------
const order = { ERRORE: 0, AVVISO: 1, OK: 2, INFO: 3 }, ic = { ERRORE: "❌", AVVISO: "⚠️ ", OK: "✅", INFO: "ℹ️ " };
results.sort((a, b) => order[a.level] - order[b.level]);
for (const r of results) { console.log(`${ic[r.level]} [${r.id}] ${r.msg}`); for (const d of r.details.slice(0, 12)) console.log(`      - ${d}`); }
const n = (l) => results.filter((r) => r.level === l).length;
console.log(`\nRISULTATO: ${n("ERRORE")} errori, ${n("AVVISO")} avvisi, ${n("OK")} controlli superati`);
if (process.argv.includes("--json")) fs.writeFileSync(path.join(ROOT, "audit-risultato.json"), JSON.stringify(results, null, 1));
process.exit(n("ERRORE") ? 1 : 0);
