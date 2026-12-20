// CONTROLLO DEI BACKUP. Uso:
//   node scripts/backup-check.mjs                 → prova di andata e ritorno (esporta → ripristina → confronta) con dati finti
//   node scripts/backup-check.mjs file.json       → controlla un backup VERO in sola lettura (formato, completezza, coerenza, età)
import fs from "node:fs";
import path from "node:path";
import { Gestionale, STORES } from "../src/core.js";
import { MemDb } from "../src/db.js";
import { checkInvariants } from "./invariants.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const esiti = []; const ok = (m) => esiti.push(["✅", m]), ko = (m) => esiti.push(["❌", m]), avv = (m) => esiti.push(["⚠️ ", m]);
const file = process.argv[2];

function controllaFile(testo, nome) {
  let b; try { b = JSON.parse(testo); } catch { return ko(`${nome}: non è un JSON valido`); }
  if (b.app !== "nd-gestionale") return ko(`${nome}: non è un backup di Night and Day Claudi`);
  ok(`${nome}: formato riconosciuto (versione ${b.versione}, creato il ${new Date(b.creato).toLocaleString("it-IT")})`);
  const mancano = STORES.filter((s) => !Array.isArray(b.dati?.[s])); const solo2 = mancano.every((s) => ["prizes", "movements"].includes(s));
  if (mancano.length && !solo2) ko(`mancano le tabelle: ${mancano.join(", ")}`); else if (mancano.length) avv(`backup di una versione precedente (senza ${mancano.join(", ")}): si ripristina ugualmente`); else ok(`tutte le ${STORES.length} tabelle presenti`);
  const n = (k) => (b.dati?.[k] || []).length; ok(`contenuto: ${n("riquadri")} riquadri, ${n("vouchers")} buoni, ${n("prizes")} premi, ${n("ledger")} operazioni, ${n("movements")} movimenti, ${n("users")} utenti`);
  const bad = checkInvariants(b.dati || {}); if (bad.length) { ko(`${bad.length} incoerenze nei dati`); bad.slice(0, 8).forEach((x) => ko(`  [${x.id}] ${x.msg}`)); } else ok("punti, buoni, magazzino e storico tornano");
  const kb = Math.round(testo.length / 1024); (kb > 30000 ? avv : ok)(`dimensione ${kb} KB${kb > 30000 ? " (vicina al limite di 40 MB del servizio Drive)" : ""}`);
  const giorni = (Date.now() - b.creato) / 86400000; (giorni > 2 ? avv : ok)(`età del backup: ${giorni < 1 ? "meno di un giorno" : Math.round(giorni) + " giorni"}`);
  if (!/"salt"/.test(testo) || /"pin"\s*:/.test(testo)) ko("l'archivio utenti non è nel formato atteso (PIN in chiaro o senza salt)"); else ok("i PIN non sono in chiaro");
}

if (file) { controllaFile(fs.readFileSync(file, "utf8"), path.basename(file)); }
else {
  // --- prova di andata e ritorno con dati finti ---
  const db = new MemDb(); const g = new Gestionale(db); await g.init(); await g.createFirstAdmin("Riki", "1234"); await g.login(g.data.users[0].id, "1234");
  const op = await g.addUser({ nome: "Mamma", pin: "5678" }); const c = await g.addCustomer({ nome: "Luca", telefono: "333" });
  const r1 = await g.addRiquadro({ customerId: c, punti: 5000, fish: 7 }), r2 = await g.addRiquadro({ punti: 300 }); const v = await g.issueVoucher(r1); await g.redeemVoucher(g.data.vouchers.find((x) => x.id === v).codice);
  await g.adjustRiquadro(r2, -50, "prova"); const foto = "data:image/jpeg;base64," + "A".repeat(2000);
  const p = await g.addPrize({ nome: "Premio", punti: 100, qta: 5, foto, descrizione: "d" }); await g.deliverPrize(p); await g.importPrizes([{ nome: "Bozza" }]); await g.saveSettings({ puntiPerEuro: 1000, emailBuono: "a@esempio.it" });
  const json = g.exportBackup(); ok(`esportazione: ${Math.round(json.length / 1024)} KB`);
  controllaFile(json, "backup di prova");
  const nuovo = new Gestionale(new MemDb()); await nuovo.init(); await nuovo.restoreOnSetup(json);
  const uguale = STORES.every((s) => JSON.stringify([...g.data[s]].sort((a, b) => a.id.localeCompare(b.id))) === JSON.stringify([...nuovo.data[s]].sort((a, b) => a.id.localeCompare(b.id))));
  uguale ? ok("ripristino su un archivio VUOTO (nuovo iPad): tutti i dati identici") : ko("il ripristino non restituisce gli stessi dati");
  await nuovo.login(op, "5678"); ok("dopo il ripristino i PIN di prima funzionano (utente di prova)");
  const sic = await nuovo.importBackup ? true : false; void sic;
  await g.addRiquadro({ punti: 1 }); const sicurezza = await g.importBackup(json); JSON.parse(sicurezza).dati.riquadri.length === 3 ? ok("ripristino su un archivio PIENO: restituisce prima la copia di sicurezza dei dati attuali (3 riquadri)") : ko("copia di sicurezza prima del ripristino mancante");
  // un backup vecchio (senza catalogo) si deve poter leggere
  const vecchio = JSON.parse(json); delete vecchio.dati.prizes; delete vecchio.dati.movements; const g3 = new Gestionale(new MemDb()); await g3.init();
  try { await g3.restoreOnSetup(JSON.stringify(vecchio)); ok("un backup di una versione precedente (senza catalogo) si ripristina"); } catch (e) { ko("backup vecchio rifiutato: " + e.message); }
  for (const [nome, testo] of [["file non JSON", "ciao"], ["altro programma", JSON.stringify({ app: "altro" })], ["senza amministratore", JSON.stringify({ ...JSON.parse(json), dati: { ...JSON.parse(json).dati, users: [] } })]]) { const g4 = new Gestionale(new MemDb()); await g4.init(); try { await g4.restoreOnSetup(testo); ko(`ha accettato un backup sbagliato (${nome})`); } catch { ok(`rifiuta un backup sbagliato (${nome})`); } }
  // il servizio Drive accetta solo quello che l'app produce
  const gs = fs.readFileSync(path.join(ROOT, "backend/backup.gs"), "utf8");
  if (gs.includes(`indexOf('"app":"nd-gestionale"')`) && json.includes('"app":"nd-gestionale"')) ok("lo script di Google Drive riconosce il formato del backup"); else ko("lo script di Google Drive e il formato del backup non coincidono");
  const nome = `backup-nd-2026-12-20-1200.json`; /\/\^backup-nd-\[0-9-\]\+\\\.json\$\//.test(gs) && /^backup-nd-[0-9-]+\.json$/.test(nome) ? ok("il nome file del backup è accettato dallo script di Drive") : ko("nome file e script di Drive non coincidono");
  const s1 = fs.readFileSync(path.join(ROOT, "src/backup.js"), "utf8"); /KEEP = 30/.test(s1) ? ok("copie sull'iPad: ne tiene 30") : avv("verifica quante copie tiene l'iPad");
}
for (const [i, m] of esiti) console.log(i, m);
const falliti = esiti.filter(([i]) => i === "❌").length; console.log(falliti ? `\n❌ ${falliti} problemi` : "\n✅ Backup a posto"); process.exit(falliti ? 1 : 0);
