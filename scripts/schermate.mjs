// Fotografa TUTTE le schermate (iPad e iPhone) con dati di esempio finti, per confrontare la grafica prima/dopo.
// Uso: node scripts/schermate.mjs <cartella> [webkit]     (serve il server di prova: node scripts/server.mjs)  — non tocca dati veri.
import { createRequire } from "node:module"; import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
const _pw = createRequire(import.meta.url)("playwright"), engine = process.argv[3] === "webkit" ? _pw.webkit : _pw.chromium;
const OUT = path.resolve(process.argv[2] || "anteprima-grafica/schermate"), BASE = "http://localhost:8765/"; fs.mkdirSync(OUT, { recursive: true });
const DISPOSITIVI = { ipad: { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1 }, iphone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS" };
const F = (o) => ({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" ? { stringValue: v } : typeof v === "boolean" ? { booleanValue: v } : v === null ? { nullValue: null } : Array.isArray(v) ? { arrayValue: { values: v.map((x) => ({ mapValue: F(x) })) } } : { integerValue: String(v) }])) });
const mancanti = [];
const b = await engine.launch();
for (const [dev, opts] of Object.entries(DISPOSITIVI)) {
  const ctx = await b.newContext({ ...opts, serviceWorkers: "block", bypassCSP: true }); const p = await ctx.newPage();
  const foto = async (nome) => { await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, `${dev}-${nome}.png`) }); };
  const prova = async (nome, fn) => { try { await fn(); await foto(nome); } catch (e) { mancanti.push(`${dev}-${nome}: ${String(e.message).split("\n")[0].slice(0, 90)}`); } };
  const home = async () => { for (let i = 0; i < 4 && (await p.locator("text=‹ Indietro").count()); i++) await p.click("text=‹ Indietro"); };
  await p.goto(BASE); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await foto("00-codice-recupero"); await p.click("[data-act=ackrec]"); await p.waitForSelector("text=Nuovo accumulo");
  // dati di esempio
  await p.evaluate(async () => {
    const g = window.__g; const nomi = ["Marco Rossi", "Giulia Bianchi", "Luca Ferrari", "Sara Colombo"]; const ids = [];
    for (const n of nomi) ids.push(await g.addCustomer({ nome: n, telefono: "" }));
    const r1 = await g.addRiquadro({ customerId: ids[0], punti: 24000, fish: 18 }); await g.addRiquadro({ customerId: ids[0], punti: 7500, fish: 2 }); await g.addRiquadro({ customerId: ids[1], punti: 12000, fish: 6 }); await g.addRiquadro({ customerId: ids[2], punti: 3000 });
    const r4 = await g.addRiquadro({ customerId: ids[3], punti: 9000, fish: 3 }); const v1 = await g.issueVoucher(r1); const v2 = await g.issueVoucher(r4); await g.redeemVoucher(g.data.vouchers.find((v) => v.id === v2).codice); void v1;
    await g.addRiquadro({ customerId: null, punti: 1500 });
  });
  await p.click("text=Catalogo premi"); await p.click("[data-act=importdraft]"); await p.click('.modal [data-x="1"]'); await p.waitForSelector(".pz img", { timeout: 20000 });
  await p.evaluate(async () => { const g = window.__g, pr = g.data.prizes.slice(0, 12); let i = 0; for (const x of pr) { await g.editPrize(x.id, { punti: [2500, 5000, 8000, 10000, 15000, 20000, 25000, 40000, 6000, 3000, 12000, 50000][i], qta: [12, 3, 0, 8, 1, 5, 2, 20, 6, 9, 4, 1][i], minimo: 2 }); i++; } });
  await home(); await p.click("[data-act=logout]"); await p.waitForSelector("text=Chi sei?"); await foto("01-chi-sei"); await p.click("[data-act=pickuser]"); await foto("02-pin"); for (const d of "1234") await p.click(`[data-act=digit][data-d="${d}"]`); await p.click("[data-act=digit][data-d=OK]"); await p.waitForSelector("text=Nuovo accumulo");
  await prova("03-home", async () => {});
  await prova("04-nuovo-accumulo", async () => { await p.click("text=Nuovo accumulo"); });
  await prova("05-assegna-punti", async () => { await p.click("[data-act=addriq] >> nth=0"); await p.waitForSelector(".modal"); });
  await p.keyboard.press("Escape"); if (await p.locator('.modal [data-x="0"]').count()) await p.click('.modal [data-x="0"]'); await home();
  await prova("06-clienti", async () => { await p.click("text=Punti e buoni"); });
  await prova("07-scheda-cliente", async () => { await p.click(".card:has-text('Marco Rossi') [data-go=cliente]"); });
  await prova("08-buono-tagliandino", async () => { await p.click("[data-go=buono] >> nth=0"); await p.waitForSelector(".tk"); }); await home(); await home();
  await prova("09-scrivi-codice", async () => { await p.click("text=Scrivi il codice"); }); await home();
  await prova("10-scansiona", async () => { await p.click("text=Scansiona QR"); }); await home();
  await prova("11-storico", async () => { await p.click("text=Storico operazioni"); }); await home();
  await prova("12-catalogo", async () => { await p.click("text=Catalogo premi"); await p.waitForSelector(".pz img"); });
  await prova("13-scheda-premio", async () => { await p.click(".pz >> nth=1"); await p.waitForSelector(".sheet"); }); if (await p.locator("[data-act=closesheet]").count()) await p.click("[data-act=closesheet]"); await home();
  await prova("14-inventario", async () => { await p.click("text=Inventario"); }); await home();
  await prova("15-guida", async () => { await p.click("text=Guida"); }); await home();
  await prova("16-clienti-online", async () => { await p.click("text=Clienti online"); }); await home();
  await prova("17-impostazioni", async () => { await p.click("text=Impostazioni"); });
  await ctx.close();
  // area clienti e gestione coupon (con un finto servizio online)
  const c2 = await b.newContext({ ...opts, serviceWorkers: "block", bypassCSP: true }); await c2.addInitScript(() => { window.__ND_CFG = { projectId: "p", apiKey: "K" }; });
  const now = Date.now(), GG = 86400000, docs = new Map([["membri/u1", F({ nome: "Marco", punti: 7500, buoni: [{ key: "k1", punti: 24000, stato: "disponibile", emesso: now - GG }, { key: "k2", punti: 9000, stato: "utilizzato", emesso: now - 5 * GG }], aggiornato: now })], ["profili/u1", F({ nome: "Marco", email: "m@example.it", consensoConto: true, consensoOfferte: true, ts: 1 })],
    ["catalogo/p1", F({ nome: "Peluche gigante", punti: 25000, disp: "disponibile" })], ["catalogo/p2", F({ nome: "Cuffie wireless", punti: 40000, disp: "ultimi" })], ["catalogo/p3", F({ nome: "Cassa bluetooth", punti: 15000, disp: "esaurito" })], ["catalogo/p4", F({ nome: "Powerbank", punti: 8000, disp: "disponibile" })],
    ["coupon/cp1", F({ titolo: "Giro alla ruota gratis", testo: "Un giro gratuito alla ruota", da: now - GG, a: now + 6 * GG, attivo: true })], ["coupon/cp2", F({ titolo: "Gettoni omaggio", testo: "Cinque gettoni in regalo", da: now - GG, a: now + 3 * GG, attivo: true })], ["usi/cp2_u1", F({ uid: "u1", couponId: "cp2", ts: now })], [`buoni/${crypto.createHash("sha256").update("NDABCDEFGH").digest("hex")}`, F({ punti: 24000, stato: "disponibile", emesso: now, scade: null })]]);
  await c2.route(/googleapis\.com/, async (route) => { const u = new URL(route.request().url()), m = route.request().method(); const j = (o, s = 200) => route.fulfill({ status: s, contentType: "application/json", headers: CORS, body: JSON.stringify(o) });
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: CORS }); if (u.host.startsWith("identitytoolkit")) return j({ idToken: "T", expiresIn: "3600" });
    const pa = decodeURIComponent(u.pathname.split("/documents/")[1] || ""); if (docs.has(pa)) return j({ name: "x/" + pa, ...docs.get(pa) }); const col = [...docs].filter(([k]) => k.startsWith(pa + "/")); return col.length ? j({ documents: col.map(([k, d]) => ({ name: "x/" + k, ...d })) }) : j({}, 404); });
  const q = await c2.newPage(); const fq = async (nome) => { await q.waitForTimeout(300); await q.screenshot({ path: path.join(OUT, `${dev}-${nome}.png`), fullPage: true }); };
  try { await q.goto(`${BASE}c/#b=ND-ABCD-EFGH`); await q.waitForSelector("text=Il tuo buono"); await fq("20-cliente-buono"); await q.click("button:has-text('Iscriviti')"); await q.waitForSelector("#c1"); await fq("21-cliente-iscrizione");
    await q.evaluate(() => localStorage.setItem("nd_c_sess", JSON.stringify({ uid: "u1", email: "m@example.it", idToken: "T", refreshToken: "R", exp: Date.now() + 3600000 }))); await q.goto(`${BASE}c/`); await q.waitForSelector("text=I tuoi coupon"); await fq("22-cliente-conto");
    const a = await c2.newPage(); await a.goto(`${BASE}c/admin.html`); await a.waitForSelector("#e"); await a.screenshot({ path: path.join(OUT, `${dev}-23-gestione-coupon-accesso.png`) }); await a.fill("#e", "op@example.it"); await a.fill("#p", "x"); await a.click("button[type=submit]"); await a.waitForSelector("text=Coupon (2)"); await a.screenshot({ path: path.join(OUT, `${dev}-24-gestione-coupon.png`), fullPage: true });
  } catch (e) { mancanti.push(`${dev}-area-clienti: ${String(e.message).split("\n")[0].slice(0, 90)}`); }
  await c2.close();
}
await b.close(); console.log(`Foto in ${OUT}: ${fs.readdirSync(OUT).length}`); if (mancanti.length) console.log("Non fotografate:\n - " + mancanti.join("\n - "));
