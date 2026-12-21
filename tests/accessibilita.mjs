// Controllo accessibilità e leggibilità (axe-core, regole WCAG 2 A/AA) sulle schermate principali.
// Uso: node tests/accessibilita.mjs [--strict]   (con --strict esce con 1 anche per problemi "moderati")
import { createRequire } from "node:module";
const req = createRequire(import.meta.url), _pw = req("playwright"), devices = _pw.devices, engine = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium;
const axePath = req.resolve("axe-core/axe.min.js"), INDIRIZZO = "http://localhost:8765/", strict = process.argv.includes("--strict");
const b = await engine.launch(); const ctx = await b.newContext({ ...devices["iPad (gen 7)"], bypassCSP: true }); const p = await ctx.newPage();
const home = async () => { while (await p.locator("text=‹ Indietro").count()) await p.click("text=‹ Indietro"); };
const risultati = [];
async function controlla(nome) {
  await p.addScriptTag({ path: axePath }); const r = await p.evaluate(() => window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }));
  for (const v of r.violations) risultati.push({ schermata: nome, regola: v.id, gravita: v.impact, n: v.nodes.length, aiuto: v.help, esempio: v.nodes[0].html.slice(0, 110), colore: v.nodes[0].any?.[0]?.message?.slice(0, 120) || "" });
}
await p.goto(INDIRIZZO); await p.waitForSelector("form[data-form=setup]"); await controlla("Benvenuto (creazione amministratore)");
await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.waitForSelector("[data-act=ackrec]"); await controlla("Codice di recupero"); await p.click("[data-act=ackrec]");
await p.waitForSelector("text=Nuovo accumulo"); await controlla("Home");
await p.evaluate(async () => { const g = window.__g; const c = await g.addCustomer({ nome: "Cliente" }); const r = await g.addRiquadro({ customerId: c, punti: 5000, fish: 3 }); await g.issueVoucher(r); await g.addRiquadro({ customerId: c, punti: 900 }); await g.addPrize({ nome: "Premio", punti: 100, qta: 1, descrizione: "d" }); await g.importPrizes([{ nome: "Bozza" }]); });
await p.click("text=Punti e buoni"); await controlla("Elenco clienti"); await p.click(".card:has-text('Cliente') [data-go=cliente]"); await controlla("Scheda cliente con riquadri");
await p.click("[data-go=buono]").catch(() => {}); if (await p.locator(".tk").count()) await controlla("Buono e tagliandino");
await home(); await p.click("text=Catalogo premi"); await controlla("Catalogo premi"); await p.click('.pz:has-text("Premio")'); await controlla("Scheda del premio"); await p.click("[data-act=closesheet]");
await p.click("[data-act=newprize]"); await controlla("Finestra: nuovo premio"); await p.click('.modal [data-x="0"]');
await home(); await p.click("text=Inventario"); await controlla("Inventario"); await home(); await p.click("text=Storico operazioni"); await controlla("Storico");
await home(); await p.click("text=Guida"); await controlla("Guida"); await home(); await p.click("text=Scrivi il codice"); await controlla("Scrivi il codice");
await home(); await p.click("text=Impostazioni"); await controlla("Impostazioni"); await home(); await p.click("[data-act=logout]"); await p.waitForSelector("text=Chi sei?"); await controlla("Scelta utente"); await p.click("[data-act=pickuser]"); await controlla("Tastierino PIN");
await b.close();
const per = {}; for (const r of risultati) { const k = r.regola + "|" + r.gravita; (per[k] ||= { ...r, schermate: new Set(), n: 0 }).schermate.add(r.schermata); per[k].n += r.n; }
const gravi = Object.values(per).filter((r) => ["critical", "serious"].includes(r.gravita)), altri = Object.values(per).filter((r) => !["critical", "serious"].includes(r.gravita));
console.log(`Controllate 14 schermate (${process.env.BROWSER === "webkit" ? "WebKit" : "Chrome"}). Problemi diversi: ${gravi.length} gravi, ${altri.length} minori`);
for (const r of [...gravi, ...altri]) console.log(`${["critical", "serious"].includes(r.gravita) ? "❌" : "⚠️ "} [${r.gravita}] ${r.regola}: ${r.aiuto} — ${r.n} punti in ${[...r.schermate].slice(0, 4).join(", ")}${r.schermate.size > 4 ? "…" : ""}\n      es. ${r.esempio}${r.colore ? "\n      " + r.colore : ""}`);
if (!risultati.length) console.log("✅ Nessun problema trovato");
process.exit(gravi.length || (strict && altri.length) ? 1 : 0);
