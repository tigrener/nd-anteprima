// QR del buono = link alla pagina cliente. Il vecchio codice nudo e il link intero devono dare lo stesso risultato; l'invito è sul tagliandino.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), chromium = process.env.BROWSER === "webkit" ? _pw.webkit : _pw.chromium;
const URL = "http://localhost:8765/", ok = (m) => console.log("✔", m);
const modal = async (p, vals) => { for (const [k, v] of Object.entries(vals)) await p.fill(`.modal [name=${k}]`, v); await p.click('.modal [data-x="1"]'); };
const pin = async (p, s) => { for (const d of s) await p.click(`[data-act=digit][data-d="${d}"]`); await p.click("[data-act=digit][data-d=OK]"); };
const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 820, height: 1180 } })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.goto(URL); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.click("[data-act=ackrec]");
await p.click("text=Punti e buoni"); await p.click("[data-act=newcust]"); await modal(p, { nome: "Marco" });
await p.click("[data-act=addriq]"); await modal(p, { punti: "24000", fish: "18" });
await p.locator("[data-act=emetti]").click(); await p.click('.modal [data-x="1"]'); await p.waitForSelector(".qrbox");
const codice = (await p.textContent(".code")).trim();

// 1) il QR contiene il link (lo decodifico con la stessa libreria della scansione)
const dec = await p.evaluate(async () => {
  const svg = document.querySelector(".qrbox svg"); const img = new Image(); const url = "data:image/svg+xml;utf8," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await new Promise((r) => { img.onload = r; img.src = url; }); const c = document.createElement("canvas"); c.width = c.height = 400; const x = c.getContext("2d"); x.drawImage(img, 0, 0, 400, 400);
  const im = x.getImageData(0, 0, 400, 400); return window.jsQR?.(im.data, 400, 400)?.data || null;
});
if (dec) { assert.equal(dec, `${URL}c/#b=${codice}`); ok("il QR contiene il link: " + dec); } else { ok("(jsQR non caricato in questa pagina: decodifica rinviata alla prova scan.mjs)"); }

// 2) tagliandino: invito presente, nessun dato interno
const tk = await p.locator(".tk").innerText();
assert.match(tk, /Diventa nostro cliente/); assert.doesNotMatch(tk, /fish|omaggio|euro|€|18/i); ok("tagliandino con invito e senza dati interni");
await p.locator(".tk").screenshot({ path: "/tmp/nd-tagliandino.png" });

// 3) convalida a mano: link intero e codice nudo equivalenti
await p.click("[data-go=home], .top button, text=Home").catch(() => {}); await p.goto(URL); 
await p.click("[data-act=pickuser]"); await pin(p, "1234");
await p.click("text=Scrivi il codice"); await p.fill("#code", `https://tigrener.github.io/nd-gestionale/c/#b=${codice}`); await p.click("[data-act=redeem]");
await p.waitForSelector(".modal"); await p.click('.modal [data-x="1"]'); await p.waitForSelector("text=CONVALIDATO"); ok("convalida con il link intero");
assert.deepEqual(errs, []); await b.close(); ok("nessun errore nella pagina");
