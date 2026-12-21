// CONTROLLO PRIMA DI UN RILASCIO. NON pubblica e NON modifica niente: dice se si può chiedere conferma al proprietario.
// Uso: node scripts/release-check.mjs [--con-prove]     (--con-prove esegue anche TUTTE le prove: lungo)
import { execSync, spawnSync } from "node:child_process";
import path from "node:path"; import fs from "node:fs";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const sh = (c) => { try { return execSync(c, { cwd: ROOT, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { return ""; } };
const esiti = []; const ok = (m) => esiti.push(["✅", m]), ko = (m) => esiti.push(["❌", m]), avv = (m) => esiti.push(["⚠️ ", m]);
const ramo = sh("git branch --show-current"), prod = sh("git rev-parse origin/main"), testa = sh("git rev-parse HEAD");
ramo && ramo !== "main" ? ok(`si lavora sul ramo "${ramo}" (la produzione è il ramo main)`) : ko("sei sul ramo main: un invio pubblicherebbe subito. Lavora su un ramo separato.");
sh("git status --porcelain") ? ko("ci sono modifiche non salvate (commit)") : ok("tutto il lavoro è salvato nei commit");
prod ? ok(`produzione attuale: ${prod.slice(0, 7)} · versione da rilasciare: ${testa.slice(0, 7)}`) : ko("non riesco a leggere origin/main");
const contiene = sh(`git branch -r --contains ${prod}`).split("\n").map((x) => x.trim()).filter((x) => /origin\/backup-/.test(x));
contiene.length ? ok(`la produzione attuale è salvata nel ramo di sicurezza ${contiene[0]}`) : ko("la produzione attuale NON ha una copia di sicurezza: crea prima un ramo backup-… che punti a origin/main");
const swV = (t) => (t.match(/const VERSIONE = "([^"]+)"/) || [])[1]; const vNuova = swV(fs.readFileSync(path.join(ROOT, "sw.js"), "utf8")), vProd = swV(sh("git show origin/main:sw.js"));
vNuova && vNuova !== vProd ? ok(`versione della cache aggiornata: ${vProd} → ${vNuova}`) : ko(`la versione della cache offline (${vNuova}) è uguale a quella in produzione: aggiornala in sw.js`);
const diff = sh("git diff --name-only origin/main...HEAD").split("\n").filter(Boolean); ok(`file cambiati rispetto alla produzione: ${diff.length}`);
const tocca = diff.filter((f) => /^src\/(db|core)\.js$/.test(f)); tocca.length ? avv(`cambiano il cuore dei dati (${tocca.join(", ")}): la prova di aggiornamento senza perdere dati (tests/migrazione.mjs) è OBBLIGATORIA`) : ok("il cuore dei dati non cambia");
const wf = sh("git show origin/main:.github/workflows/pubblica.yml"); /branches:\s*\[main\]/.test(wf) ? ok("la pubblicazione parte solo dal ramo main (un invio su un altro ramo non pubblica)") : avv("non trovo la regola di pubblicazione in main");
const audit = spawnSync("node", ["scripts/audit.mjs"], { cwd: ROOT, encoding: "utf8" }); audit.status === 0 ? ok("audit del progetto: nessun errore") : ko("audit del progetto: ci sono errori (node scripts/audit.mjs)");
if (process.argv.includes("--con-prove")) { const r = spawnSync("node", ["scripts/run-all.mjs"], { cwd: ROOT, encoding: "utf8", timeout: 1800000 }); r.status === 0 ? ok("TUTTE le prove passano (Chrome e Safari)") : ko("alcune prove falliscono:\n" + r.stdout.split("\n").filter((l) => l.startsWith("❌")).join("\n")); }
else avv("le prove complete non sono state eseguite in questo controllo (usa --con-prove o node scripts/run-all.mjs)");
for (const [i, m] of esiti) console.log(i, m);
const falliti = esiti.filter(([i]) => i === "❌").length;
console.log(falliti ? `\n❌ NON PRONTO: ${falliti} problemi da risolvere prima di chiedere la conferma.` : `\n✅ PRONTO PER LA CONFERMA DEL PROPRIETARIO.\n\nPassi (NESSUNO eseguito da questo controllo; servono il via libera del proprietario):\n  1. git checkout main && git merge --ff-only ${ramo}\n  2. git push origin main        ← questo PUBBLICA in produzione\n  3. controllare che la pubblicazione sia riuscita (gh run list) e aprire l'indirizzo dell'app\n  4. se qualcosa non va, tornare indietro: git push --force-with-lease origin ${contiene[0] || "origin/backup-…"}:main  (richiede nuova conferma)`);
process.exit(falliti ? 1 : 0);
