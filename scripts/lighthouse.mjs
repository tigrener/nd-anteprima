// Misura prestazioni, accessibilità e buone pratiche con Lighthouse (gratuito, di Google). NON è una dipendenza del progetto:
// si scarica solo quando serve (npx) e non modifica nulla. Uso: node scripts/lighthouse.mjs [indirizzo del sito vero]   (esce con 1 se i punteggi scendono sotto la soglia)
import { spawn } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { createRequire } from "node:module";
import { avvia } from "./server.mjs";
const SOGLIE = { performance: 80, accessibility: 95, "best-practices": 95 };
const PAGINE = [["Gestionale", "/"], ["Pagina cliente", "/c/"]];
const chrome = process.env.CHROME_PATH || createRequire(import.meta.url)("playwright").chromium.executablePath();
const SITO = process.argv[2] && process.argv[2].replace(/\/?$/, ""), server = SITO ? { close() {} } : await avvia(8771), BASE = SITO || "http://localhost:8771", dir = fs.mkdtempSync(path.join(os.tmpdir(), "lh-")); let falliti = 0;
for (const [nome, url] of PAGINE) {
  const out = path.join(dir, "r.json");
  // asincrono: il server di prova (in questo processo) deve restare libero di rispondere mentre Lighthouse lavora
  const r = await new Promise((ok) => { const c = spawn("npx", ["--yes", "lighthouse@13", `${BASE}${url === "/" ? (SITO ? "/" : "") : url}`, "--chrome-flags=--headless --no-sandbox", "--only-categories=performance,accessibility,best-practices", "--output=json", `--output-path=${out}`, "--quiet"], { env: { ...process.env, CHROME_PATH: chrome } }); const t = setTimeout(() => c.kill("SIGKILL"), 280000); c.on("close", (status) => { clearTimeout(t); ok({ status }); }); });
  if (r.status !== 0 || !fs.existsSync(out)) { console.log(`⚠️  ${nome}: Lighthouse non è partito (serve internet per scaricarlo la prima volta)`); falliti++; continue; }
  const cat = JSON.parse(fs.readFileSync(out, "utf8")).categories; const riga = Object.entries(SOGLIE).map(([k, min]) => { const v = Math.round(cat[k].score * 100); if (v < min) falliti++; return `${k} ${v}${v < min ? ` ❌ (< ${min})` : " ✅"}`; });
  console.log(`${nome}: ${riga.join(" · ")}`); fs.rmSync(out);
}
server.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log(falliti ? "\n❌ Qualità sotto la soglia" : "\n✅ Qualità sopra la soglia"); process.exit(falliti ? 1 : 0);
