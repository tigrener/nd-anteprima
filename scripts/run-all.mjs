// TUTTE LE PROVE in un comando. Uso: node scripts/run-all.mjs [--veloce] [--senza-safari]
//   --veloce: salta le prove casuali lunghe e Safari.   Esce con 1 se qualcosa fallisce.
import { spawn } from "node:child_process";
import fs from "node:fs"; import path from "node:path";
import { avvia } from "./server.mjs";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const veloce = process.argv.includes("--veloce"), senzaSafari = veloce || process.argv.includes("--senza-safari");
const haWebkit = (() => { try { return fs.readdirSync(process.env.PLAYWRIGHT_BROWSERS_PATH || "/opt/pw-browsers").some((d) => d.startsWith("webkit")); } catch { return false; } })();
let server; try { server = await avvia(8765); } catch { /* una già attiva */ }
const righe = []; let falliti = 0;
function esegui(nome, cmd, args, env = {}, nonProvato = false) { // asincrono: il server di prova (in questo processo) deve restare libero di rispondere
  return new Promise((risolvi) => {
    const t0 = Date.now(); let out = ""; const c = spawn(cmd, args, { cwd: ROOT, env: { ...process.env, ...env } });
    const kill = setTimeout(() => c.kill("SIGKILL"), 600000); c.stdout.on("data", (d) => (out += d)); c.stderr.on("data", (d) => (out += d));
    c.on("close", (code) => { clearTimeout(kill); if (nonProvato && code === 2) { righe.push(`⚠️  ${nome.padEnd(34)} NON PROVATO (strumenti mancanti)`); return risolvi(); } const ok = code === 0, sec = ((Date.now() - t0) / 1000).toFixed(0); if (!ok) falliti++;
      righe.push(`${ok ? "✅" : "❌"} ${nome.padEnd(34)} ${sec}s`); if (!ok) righe.push("      " + out.split("\n").filter((l) => /✘|❌|not ok|Error|error|warning/.test(l)).slice(0, 4).join("\n      ")); risolvi(); });
  });
}
const node = process.execPath;
await esegui("Controllo del codice (ESLint)", node, ["node_modules/eslint/bin/eslint.js", "src", "c", "tests", "scripts", "sw.js", "eslint.config.mjs"]);
await esegui("Audit del progetto", node, ["scripts/audit.mjs"]);
await esegui("Prove sulla logica e sul backup", node, ["--test", ...fs.readdirSync(path.join(ROOT, "tests")).filter((f) => f.endsWith(".test.mjs") && !(veloce && /fuzz|audit/.test(f))).map((f) => "tests/" + f)]);
const browser = ["qr-link", "cliente", "online", "admin", "coupon-ipad", "csp", "diagnostica", "punti", "anteprima", "e2e", "catalogo", "backup-e2e", "accessi", "azioni", "bozza", "azzera", "schede", "offline", "migrazione", "blocco", "accessibilita"];
for (const t of browser) await esegui(`Browser Chrome · ${t}`, node, [`tests/${t}.mjs`]);
await esegui("Regole di sicurezza (emulatore Firestore)", node, ["scripts/regole.mjs"], {}, true);
await esegui("Browser Chrome · scansione QR", node, ["tests/scan.mjs"]);
await esegui("Aggiornamento dalla versione storica (archivio v2)", node, ["tests/migrazione.mjs", "origin/backup-pre-modalita-autonoma"]);
if (!senzaSafari && haWebkit) for (const t of browser) await esegui(`Browser Safari/WebKit · ${t}`, node, [`tests/${t}.mjs`], { BROWSER: "webkit" });
else righe.push(senzaSafari ? "⏭️  Prove su Safari/WebKit saltate (richiesto)" : "⚠️  Safari/WebKit non installato: prove su Safari NON eseguite (vedi docs/STRUMENTI.md)");
server?.close(); console.log(righe.join("\n")); console.log(falliti ? `\n❌ ${falliti} PROVE FALLITE` : "\n✅ TUTTO A POSTO"); process.exit(falliti ? 1 : 0);
