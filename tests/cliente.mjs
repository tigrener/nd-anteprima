// Pagina del cliente (c/) con un finto servizio online: nessun dato reale, nessuna rete vera.
import { createRequire } from "node:module";
import crypto from "node:crypto";
import assert from "node:assert/strict";
const req = createRequire(import.meta.url), _pw = req("playwright"), engine = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium;
const axePath = req.resolve("axe-core/axe.min.js"), BASE = "http://localhost:8765/", ok = (m) => console.log("✔", m);
const key = (c) => crypto.createHash("sha256").update(c.toUpperCase().replace(/[^A-Z0-9]/g, "")).digest("hex");
const F = (o) => ({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "string" ? { stringValue: v } : typeof v === "boolean" ? { booleanValue: v } : v === null ? { nullValue: null } : Array.isArray(v) ? { arrayValue: { values: v.map((x) => ({ mapValue: F(x) })) } } : { integerValue: String(v) }])) });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS" };
const b = await engine.launch();

function finto(seed = {}) {
  const docs = new Map(Object.entries(seed)), log = { mail: 0, scritture: [] }; let modo = "ok";
  const handler = async (route) => {
    const u = new URL(route.request().url()), m = route.request().method(), body = route.request().postData() || "";
    const j = (o, s = 200) => route.fulfill({ status: s, contentType: "application/json", headers: CORS, body: JSON.stringify(o) });
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    if (modo === "403" && !u.host.startsWith("identitytoolkit")) return j({ error: { status: "PERMISSION_DENIED" } }, 403);
    if (modo === "429") return j({ error: { status: "RESOURCE_EXHAUSTED" } }, 429);
    if (u.host.startsWith("identitytoolkit")) { if (u.pathname.includes("sendOobCode")) { log.mail++; return j({ email: "x" }); } if (u.pathname.includes("accounts:delete")) { log.eliminato = (log.eliminato || 0) + 1; return j({}); } return j({ localId: "u1", idToken: "T", refreshToken: "R", expiresIn: "3600", email: JSON.parse(body).email }); }
    const p = decodeURIComponent(u.pathname.split("/documents/")[1] || "");
    if (m === "GET") { if (docs.has(p)) return j({ name: "x/" + p, ...docs.get(p) }); const col = [...docs].filter(([k]) => k.startsWith(p + "/")); if (col.length || p === "catalogo") return j({ documents: col.map(([k, d]) => ({ name: "x/" + k, ...d })) }); return j({}, 404); }
    if (m === "POST") { const id = u.searchParams.get("documentId"), path = `${p}/${id}`; if (docs.has(path)) return j({}, 409); docs.set(path, JSON.parse(body)); log.scritture.push(path); return j({}); }
    if (m === "PATCH") { docs.set(p, JSON.parse(body)); log.scritture.push(p); return j({}); }
    if (m === "DELETE") { docs.delete(p); log.scritture.push("del " + p); return j({}); }
    return j({}, 400);
  };
  return { docs, log, handler, set: (x) => { modo = x; } };
}
async function pagina(srv, w = 390, extra = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: 800 }, bypassCSP: true, ...extra }); await ctx.addInitScript(() => { window.__ND_CFG = { projectId: "p", apiKey: "K" }; });
  await ctx.route(/googleapis\.com/, srv.handler); const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.errs = errs; return { ctx, p };
}
const testo = (p) => p.locator("main").innerText();
const COD = "ND-AB12-CD34", K = key(COD);
const premi = { "catalogo/p1": F({ nome: "Peluche", punti: 5000, disp: "disponibile" }), "catalogo/p2": F({ nome: "Cuffie", punti: 9000, disp: "ultimi" }) };

// (a) buono valido, senza login
let srv = finto({ [`buoni/${K}`]: F({ punti: 24000, stato: "disponibile", emesso: 1, scade: null }), ...premi }); let { ctx, p } = await pagina(srv);
await p.goto(`${BASE}c/#b=${COD}`); await p.waitForSelector("text=24.000 punti"); let t = await testo(p);
assert.match(t, /Valido/); assert.doesNotMatch(t, /fish|omaggio|euro|€/i); ok("buono valido: 24.000 punti, nessun dato interno");
// (g-bis) la pagina non si sovrappone al gestionale
assert.doesNotMatch(await p.title(), /Gestionale/); ok("titolo della pagina cliente (non è il gestionale)");

// (c)+(d) iscrizione: senza la spunta obbligatoria non invia; consenso offerte non preselezionato
await p.click("text=Iscriviti >> nth=-1").catch(async () => { await p.click("button:has-text('Iscriviti')"); });
await p.fill("#n", "Marco"); await p.fill("#e", "marco@example.it");
assert.equal(await p.locator("#c2").isChecked(), false); ok("consenso alle offerte NON preselezionato");
await p.click("button[type=submit]"); await p.waitForSelector("text=spunta obbligatoria"); assert.equal(srv.log.mail, 0); ok("senza spunta obbligatoria non parte nessuna email");
await p.check("#c1"); await p.click("button[type=submit]"); await p.waitForSelector("text=Controlla la tua email"); assert.equal(srv.log.mail, 1); ok("email di conferma inviata");

// rientro dal link (stesso telefono): profilo + richiesta, poi conto in attesa
await p.goto(`${BASE}c/?b=${K}&oobCode=OOB&mode=signIn`); await p.waitForSelector("text=Quasi fatto");
const prof = srv.docs.get("profili/u1"); assert.equal(prof.fields.consensoConto.booleanValue, true); assert.equal(prof.fields.consensoOfferte.booleanValue, false);
assert.ok(srv.docs.has(`richieste/${K}`)); ok("profilo e richiesta create; consenso offerte salvato come NO");
assert.ok(!(await p.url()).includes("oobCode")); ok("il codice sparisce dall'indirizzo");

// conto con dati (come se l'iPad avesse sincronizzato)
srv.docs.set("membri/u1", F({ nome: "Marco", punti: 15000, buoni: [{ key: K, punti: 9000, stato: "utilizzato", emesso: 5 }], aggiornato: 1_700_000_000_000 })); await p.click("button:has-text('Aggiorna')"); await p.waitForTimeout(500);
await p.waitForSelector("text=15.000 punti", { timeout: 5000 }).catch(async () => { console.log(await testo(p), p.errs); throw new Error("conto non mostrato"); }); t = await testo(p);
assert.match(t, /Ultimo aggiornamento/); assert.match(t, /Già utilizzato/); assert.match(t, /Peluche/); assert.match(t, /Ultimi pezzi/); assert.doesNotMatch(t, /fish|omaggio|euro|€/i); ok("conto: punti, buoni, catalogo e orario di aggiornamento");
// il cliente non ha pulsanti per cambiare punti
assert.equal(await p.locator("input[type=number]").count(), 0); ok("nessun campo per modificare i punti");
// il cliente non ha mai scritto in membri/buoni/catalogo
assert.ok(srv.log.scritture.every((x) => /^(profili|richieste|del profili|cancellazioni)\//.test(x))); ok("scritture del cliente solo su profili/richieste");

// cancellazione del conto
await p.click("text=Cancella il mio conto"); await p.click("text=Sì, cancella"); await p.waitForSelector("text=Fatto");
assert.ok(srv.docs.has("cancellazioni/u1") && !srv.docs.has("profili/u1")); ok("cancellazione: richiesta creata e profilo tolto");
assert.equal(srv.log.eliminato, 1); assert.equal(await p.evaluate(() => localStorage.getItem("nd_c_sess")), null); ok("cancellazione: anche l'utente (email) viene tolto dall'elenco di accesso, e il telefono si dimentica la sessione"); await ctx.close();

// (b) buono già utilizzato
srv = finto({ [`buoni/${K}`]: F({ punti: 24000, stato: "utilizzato", emesso: 1, scade: null }) }); ({ ctx, p } = await pagina(srv));
await p.goto(`${BASE}c/#b=${COD}`); await p.waitForSelector("text=24.000 punti"); t = await testo(p); assert.match(t, /Già utilizzato/); assert.doesNotMatch(t, /\bValido\b/); ok("buono già utilizzato: non appare come valido"); await ctx.close();

// buono sconosciuto
srv = finto(); ({ ctx, p } = await pagina(srv)); await p.goto(`${BASE}c/#b=ND-ZZZZ-ZZZZ`); await p.waitForSelector("text=non riconosciuto"); ok("buono sconosciuto: messaggio chiaro"); await ctx.close();

// buono già collegato a un altro conto: il cliente lo vede spiegato (non resta "Quasi fatto")
srv = finto({ [`rifiutate/${K}`]: F({ uid: "u1", motivo: "Buono già collegato a un altro conto.", ts: 1 }), ...premi }); ({ ctx, p } = await pagina(srv));
await p.goto(`${BASE}c/#b=${COD}`).catch(() => {}); await p.evaluate(() => { localStorage.setItem("nd_c_email", "m@example.it"); localStorage.setItem("nd_c_pend", JSON.stringify({ nome: "M", email: "m@example.it", consensoOfferte: false, key: "" })); });
await p.goto(`${BASE}c/?b=${K}&oobCode=OOB&mode=signIn`); await p.waitForSelector("text=già collegato a un altro conto"); assert.doesNotMatch(await testo(p), /Quasi fatto/); ok("buono rifiutato: spiegazione chiara al cliente"); await ctx.close();


// ---- coupon nel conto del cliente ----
{
  const now = Date.now(), GG = 86400000, PROF = (on) => F({ nome: "Marco", email: "m@example.it", consensoConto: true, consensoOfferte: on, ts: 1 });
  srv = finto({ "membri/u1": F({ nome: "Marco", punti: 100, buoni: [], aggiornato: now }), "profili/u1": PROF(true), ...premi,
    "coupon/cp1": F({ titolo: "Giro alla ruota gratis", testo: "Un giro gratuito alla ruota", da: now - GG, a: now + GG, attivo: true }),
    "coupon/cp2": F({ titolo: "Gettone omaggio", testo: "Un gettone", da: now - GG, a: now + GG, attivo: true }),
    "coupon/cp3": F({ titolo: "Coupon scaduto", testo: "x", da: now - 5 * GG, a: now - GG, attivo: true }),
    "coupon/cp4": F({ titolo: "Coupon spento", testo: "x", da: now - GG, a: now + GG, attivo: false }),
    "usi/cp2_u1": F({ uid: "u1", couponId: "cp2", ts: now }) });
  ({ ctx, p } = await pagina(srv)); await p.goto(`${BASE}c/`); await p.evaluate(() => localStorage.setItem("nd_c_sess", JSON.stringify({ uid: "u1", email: "m@example.it", idToken: "T", refreshToken: "R", exp: Date.now() + 3600000 })));
  await p.goto(`${BASE}c/`); await p.waitForSelector("text=I tuoi coupon"); t = await testo(p);
  assert.match(t, /Giro alla ruota gratis/); assert.match(t, /Gettone omaggio/); assert.match(t, /Già usato/); assert.doesNotMatch(t, /Coupon scaduto|Coupon spento/); assert.doesNotMatch(t, /fish|euro|€/i); ok("coupon: solo quelli attivi e nelle date; quello usato è segnato");
  assert.equal(await p.locator(".qrc svg").count(), 1); ok("un QR solo, per il coupon ancora da usare");
  await p.addScriptTag({ path: req.resolve("../src/vendor/jsQR.js") }).catch(async () => { await p.addScriptTag({ path: new URL("../src/vendor/jsQR.js", import.meta.url).pathname }); });
  const dec = await p.evaluate(async () => { const svg = document.querySelector(".qrc svg"); const img = new Image(); await new Promise((r) => { img.onload = r; img.src = "data:image/svg+xml;utf8," + encodeURIComponent(new XMLSerializer().serializeToString(svg)); }); const c = document.createElement("canvas"); c.width = c.height = 500; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, 500, 500); x.drawImage(img, 0, 0, 500, 500); const im = x.getImageData(0, 0, 500, 500); return window.jsQR(im.data, 500, 500)?.data || null; });
  assert.equal(dec, `${BASE}c/#k=cp1.u1`); ok("il QR contiene il coupon e il cliente: " + dec);
  await p.setViewportSize({ width: 360, height: 800 }); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "scorrimento orizzontale sul conto con coupon");
  await p.addScriptTag({ path: axePath }); const ax = await p.evaluate(() => window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] } }));
  assert.deepEqual(ax.violations.filter((v) => ["critical", "serious"].includes(v.impact)).map((v) => v.id), [], "accessibilità conto con coupon"); ok("conto con coupon a 360 px: nessuno scorrimento orizzontale, accessibilità ok");
  // ritiro del consenso dalle offerte
  await p.click("text=Non voglio più ricevere offerte"); await p.waitForSelector("text=Offerte non attive");
  assert.equal(srv.docs.get("profili/u1").fields.consensoOfferte.booleanValue, false); assert.equal(srv.docs.get("profili/u1").fields.consensoConto.booleanValue, true); ok("consenso alle offerte ritirato (il conto resta)");
  assert.equal(await p.locator("text=Giro alla ruota gratis").count(), 0); ok("senza consenso i coupon non si vedono");
  await p.click("text=Attiva le offerte"); await p.waitForSelector("text=I tuoi coupon"); assert.equal(srv.docs.get("profili/u1").fields.consensoOfferte.booleanValue, true); ok("consenso riattivato dal cliente");
  assert.deepEqual(p.errs, []); await ctx.close();
}

// accesso vecchio (utente cancellato): il cliente ha un pulsante per ripartire, non un vicolo cieco
srv = finto(); srv.set("403"); ({ ctx, p } = await pagina(srv)); await p.goto(`${BASE}c/`);
await p.evaluate(() => localStorage.setItem("nd_c_sess", JSON.stringify({ uid: "uVecchio", email: "m@example.it", idToken: "T", refreshToken: "R", exp: Date.now() + 3600000 })));
await p.goto(`${BASE}c/`); await p.waitForSelector("text=Esci e riprova"); await p.click("text=Esci e riprova"); await p.waitForSelector("text=Entra nel tuo conto");
assert.equal(await p.evaluate(() => localStorage.getItem("nd_c_sess")), null); ok("accesso non più valido: pulsante 'Esci e riprova' e si riparte da capo"); await ctx.close();

// (e) link aperto su un altro telefono: chiede l'email
srv = finto(); ({ ctx, p } = await pagina(srv)); await p.goto(`${BASE}c/?b=${K}&oobCode=OOB&mode=signIn`); await p.waitForSelector("text=Conferma la tua email"); ok("link su telefono diverso: chiede di riscrivere l'email"); await ctx.close();

// (f) quota finita
srv = finto(); srv.set("429"); ({ ctx, p } = await pagina(srv)); await p.goto(`${BASE}c/#b=${COD}`); await p.waitForSelector("text=momentaneamente non disponibile"); assert.ok((await testo(p)).length > 20); ok("quota finita: messaggio chiaro, pagina non vuota"); await ctx.close();

// (g) senza rete
srv = finto({ [`buoni/${K}`]: F({ punti: 1, stato: "disponibile", emesso: 1, scade: null }) }); ({ ctx, p } = await pagina(srv)); await ctx.route(/googleapis\.com/, (r) => r.abort("internetdisconnected"));
await p.goto(`${BASE}c/#b=${COD}`); await p.waitForSelector("text=connessione a Internet"); ok("senza rete: messaggio chiaro"); await ctx.close();

// servizio non configurato
{ const c2 = await b.newContext({ viewport: { width: 390, height: 800 } }); await c2.addInitScript(() => { window.__ND_CFG = { projectId: "DA-COMPILARE", apiKey: "DA-COMPILARE" }; }); const p2 = await c2.newPage(); await p2.goto(`${BASE}c/#b=${COD}`); await p2.waitForSelector("text=non ancora attivo"); ok("senza configurazione: 'servizio non ancora attivo'"); await c2.close(); }

// (h) 360 px: niente scorrimento orizzontale e accessibilità
srv = finto({ [`buoni/${K}`]: F({ punti: 24000, stato: "disponibile", emesso: 1, scade: null }), ...premi }); ({ ctx, p } = await pagina(srv, 360));
await p.goto(`${BASE}c/#b=${COD}`); await p.waitForSelector("text=24.000 punti");
for (const nome of ["buono", "iscrizione"]) {
  if (nome === "iscrizione") await p.click("button:has-text('Iscriviti')");
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "scorrimento orizzontale su " + nome);
  await p.addScriptTag({ path: axePath }); const r = await p.evaluate(() => window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] } }));
  assert.deepEqual(r.violations.filter((v) => ["critical", "serious"].includes(v.impact)).map((v) => v.id), [], "accessibilità " + nome);
}
ok("360 px senza scorrimento orizzontale, accessibilità senza problemi gravi"); assert.deepEqual(p.errs, []); await ctx.close();

// il service worker del gestionale non intercetta /c/
{ const c3 = await b.newContext(); const p3 = await c3.newPage(); await p3.goto(BASE); await p3.waitForSelector("#app h1, #app form, #app .card", { timeout: 10000 }); await p3.evaluate(() => navigator.serviceWorker.ready); await p3.reload();
  await c3.setOffline(true); let rifiutata; try { await p3.goto(`${BASE}c/`, { timeout: 5000 }); rifiutata = !/Gestionale/.test(await p3.content()); } catch { rifiutata = true; }
  assert.ok(rifiutata, "offline /c/ non deve mostrare il gestionale"); ok("offline, /c/ non mostra mai il gestionale"); await c3.close(); }
await b.close(); console.log("\nPAGINA CLIENTE OK");
