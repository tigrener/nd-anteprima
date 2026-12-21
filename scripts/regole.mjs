// Prova le regole di sicurezza con l'emulatore Firestore (serve Java; strumenti installati in firebase/node_modules, fuori dall'app).
// Uso: node scripts/regole.mjs   — se l'emulatore non è disponibile lo dice chiaramente ed esce con 2 (NON provato).
import { spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "firebase");
const sh = (cmd, args, opt = {}) => spawnSync(cmd, args, { cwd: dir, encoding: "utf8", ...opt });
const java = spawnSync("java", ["-version"], { encoding: "utf8" }); if (java.error) { console.log("⚠️  NON PROVATO: Java non installato (serve per l'emulatore)."); process.exit(2); }
if (!fs.existsSync(path.join(dir, "node_modules", ".bin", "firebase"))) { console.log("Installo gli strumenti di prova (una volta sola, gratis)…"); const i = sh("npm", ["install", "--no-audit", "--no-fund"], { stdio: "inherit" }); if (i.status) { console.log("⚠️  NON PROVATO: installazione non riuscita."); process.exit(2); } }
const r = sh("npx", ["firebase", "emulators:exec", "--only", "firestore", "--project", "demo-nd", "node prova-regole.mjs"], { stdio: ["ignore", "pipe", "pipe"] });
const out = (r.stdout || "") + (r.stderr || ""); console.log(out.split("\n").filter((l) => /^(✔|✘|\d+ controlli)/.test(l)).join("\n"));
if (r.status) { console.log("❌ Regole: prova NON superata (o emulatore non partito).\n" + out.split("\n").filter((l) => /Error|rror:/.test(l)).slice(0, 3).join("\n")); process.exit(1); }
console.log("✅ Regole di sicurezza verificate con l'emulatore.");
