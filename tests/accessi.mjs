// Prova: codice di recupero, PIN scelto da ognuno, PIN dimenticato, clienti modificabili.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), devices = _pw.devices, chromium = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium; // BROWSER=webkit → motore di Safari
const URL = "http://localhost:8765/"; const ok = (m) => console.log("✔", m);
const b = await chromium.launch(); const ctx = await b.newContext({ ...devices["iPad (gen 7)"] }); const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const modal = async (vals) => { for (const [k, v] of Object.entries(vals)) { const el = p.locator(`.modal [name=${k}]`); if ((await el.evaluate((e) => e.tagName)) === "SELECT") await el.selectOption(v); else await el.fill(String(v)); } await p.click('.modal [data-x="1"]'); };
const pin = async (s) => { for (const d of s) await p.click(`[data-act=digit][data-d="${d}"]`); await p.click("[data-act=digit][data-d=OK]"); };

await p.goto(URL); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button");
await p.waitForSelector("text=Codice di recupero"); const code1 = (await p.textContent(".code")).trim(); assert.match(code1, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/); ok("dopo la creazione: codice di recupero " + code1);
await p.screenshot({ path: "/tmp/nd-recupero.png" });
await p.click("[data-act=ackrec]"); await p.waitForSelector("text=Nuovo accumulo"); ok("conferma 'Ho scritto il codice' → home");

// Melany senza PIN
await p.click("text=Impostazioni"); await p.click("[data-act=newuser]"); await modal({ nome: "Melany", pin: "", ruolo: "operatore" }); await p.waitForSelector("text=deve scegliere il PIN"); ok("Melany creata SENZA PIN (lo sceglie lei)");
await p.click("text=‹ Indietro"); await p.click("[data-act=logout]"); await p.waitForSelector("text=Primo accesso: scegli il PIN");
await p.click("[data-act=pickuser]:has-text('Melany')"); await modal({ pin: "4321", pin2: "4321" }); await p.waitForSelector("text=Nuovo accumulo"); assert.equal(await p.locator("text=Impostazioni").count(), 0); ok("Melany sceglie il PIN ed entra (da operatore)");
await p.click("[data-act=logout]"); await p.click("[data-act=pickuser]:has-text('Melany')"); await pin("4321"); await p.waitForSelector("text=Nuovo accumulo"); ok("la volta dopo entra con il suo PIN");
await p.click("[data-act=logout]");

// PIN dimenticato dell'admin
await p.click("text=Ho dimenticato il PIN"); await modal({ code: "AAAA-AAAA-AAAA-AAAA", pin: "7777", pin2: "7777" }); await p.waitForSelector("#toast.bad:has-text('non corretto')"); ok("codice di recupero sbagliato: rifiutato");
await p.click("text=Ho dimenticato il PIN"); await modal({ code: code1.toLowerCase(), pin: "7777", pin2: "7777" }); await p.waitForSelector("text=Codice di recupero"); const code2 = (await p.textContent(".code")).trim(); assert.notEqual(code1, code2); ok("PIN recuperato con il codice; arriva un NUOVO codice " + code2);
await p.click("[data-act=ackrec]"); await p.waitForSelector("text=Impostazioni"); ok("entrato da amministratore con il nuovo PIN");
await p.click("[data-act=logout]"); await p.click("[data-act=pickuser]:has-text('Riki')"); await pin("1234"); await p.waitForSelector("#toast.bad"); ok("il vecchio PIN non funziona più");
await p.click("[data-act=pickuser]:has-text('Riki')").catch(() => {}); await p.waitForSelector("[data-act=digit]").catch(() => {});

// clienti
await p.goto(URL); await p.click("[data-act=pickuser]:has-text('Riki')"); await pin("7777"); await p.waitForSelector("text=Nuovo accumulo");
await p.click("text=Punti e buoni"); await p.click("[data-act=newcust]"); await modal({ nome: "Luka Rosi" }); await p.waitForSelector("text=Luka Rosi");
await p.click("[data-act=editcust]"); await modal({ nome: "Luca Rossi", telefono: "333 1234567" }); await p.waitForSelector(".top .t:has-text('Luca Rossi')"); ok("cliente corretto: Luca Rossi");
await p.click("[data-act=archivecust]"); await p.click('.modal [data-x="1"]'); await p.waitForSelector("text=Nessun cliente trovato"); ok("cliente archiviato: sparisce dall'elenco");
assert.deepEqual(errs, []); ok("nessun errore nella console"); await b.close(); console.log("\nACCESSI OK");
