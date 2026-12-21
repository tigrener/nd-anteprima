// Stampa del tagliandino: "normale/PDF" (150×55 mm) e "Brother QL con nastro da 62 mm" (foglio 62×150 mm, tagliandino girato di lato).
// Senza stampante: si simula la stampa in PDF e si controlla misura, posizione e che il QR si legga ancora.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import assert from "node:assert/strict";
const req = createRequire(import.meta.url), { chromium } = req("playwright");
const BASE = "http://localhost:8765/", ok = (m) => console.log("✔", m), dir = fs.mkdtempSync(path.join(os.tmpdir(), "nd-stampa-"));
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1180, height: 820 }, bypassCSP: true }); const p = await ctx.newPage();
await p.addInitScript(() => { window.print = () => { window.__stampato = (window.__stampato || 0) + 1; }; });
await p.goto(BASE); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.click("[data-act=ackrec]"); await p.waitForSelector("text=Nuovo accumulo");
const codice = await p.evaluate(async () => { const g = window.__g; const c = await g.addCustomer({ nome: "Marco" }); const r = await g.addRiquadro({ customerId: c, punti: 24000, fish: 18 }); const v = await g.issueVoucher(r); return g.data.vouchers.find((x) => x.id === v).codice; });
const pdf = async (nome) => { await p.emulateMedia({ media: "print" }); const f = path.join(dir, nome + ".pdf"); await p.pdf({ path: f, preferCSSPageSize: true, printBackground: true }); await p.emulateMedia({ media: "screen" }); return f; };
const misura = (f) => { const m = execSync(`pdfinfo "${f}"`).toString().match(/Page size:\s+([\d.]+) x ([\d.]+) pts/); return [Number(m[1]) / 72 * 25.4, Number(m[2]) / 72 * 25.4]; };
const pagine = (f) => Number(execSync(`pdfinfo "${f}"`).toString().match(/Pages:\s+(\d+)/)[1]);
const decodifica = async (png) => { const q = await ctx.newPage(); await q.goto(BASE + "src/vendor/jsQR.js").catch(() => {}); await q.setContent(`<img id=i src="data:image/png;base64,${fs.readFileSync(png).toString("base64")}">`); await q.addScriptTag({ url: BASE + "src/vendor/jsQR.js" });
  const r = await q.evaluate(async () => { const i = document.getElementById("i"); await i.decode(); const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext("2d"); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height); return window.jsQR(d.data, c.width, c.height)?.data || null; }); await q.close(); return r; };

// 1) impostazione predefinita: stampa normale 150×55
await p.click("text=Punti e buoni"); await p.click(".card:has-text('Marco') [data-go=cliente]"); await p.click("[data-go=buono] >> nth=0"); await p.waitForSelector(".tk");
await p.click("[data-act=print]"); assert.equal(await p.evaluate(() => window.__stampato), 1);
let f = await pdf("normale"); let [w, h] = misura(f); assert.ok(Math.abs(w - 150) < 1 && Math.abs(h - 55) < 1, `misura ${w}×${h}`); assert.equal(pagine(f), 1); ok(`stampa normale: foglio ${w.toFixed(0)}×${h.toFixed(0)} mm, una pagina`);

// 2) Brother QL con nastro da 62 mm: nelle Impostazioni
await p.click("text=‹ Indietro"); await p.click("text=‹ Indietro"); await p.click("text=‹ Indietro").catch(() => {}); await p.click("text=Impostazioni"); await p.waitForSelector("select[name=stampante]"); await p.selectOption("select[name=stampante]", "e62"); await p.click("form[data-form=settings] .pri");
await p.waitForTimeout(300); assert.equal(await p.evaluate(() => window.__g.settings.stampante), "e62"); ok("Impostazioni: scelta 'Brother QL, nastro da 62 mm' salvata");
await p.click("text=‹ Indietro"); await p.click("text=Punti e buoni"); await p.click(".card:has-text('Marco') [data-go=cliente]"); await p.click("[data-go=buono] >> nth=0"); await p.waitForSelector(".tk"); await p.click("[data-act=print]");
f = await pdf("e62"); [w, h] = misura(f); assert.ok(Math.abs(w - 62) < 1 && Math.abs(h - 150) < 1, `misura ${w}×${h}`); assert.equal(pagine(f), 1, "il tagliandino deve stare in UNA pagina da 62×150"); ok(`Brother 62 mm: foglio ${w.toFixed(0)}×${h.toFixed(0)} mm, una pagina`);
execSync(`pdftoppm -r 300 -png "${f}" "${dir}/e62"`); const png = fs.readdirSync(dir).filter((x) => x.startsWith("e62") && x.endsWith(".png")).map((x) => path.join(dir, x))[0];
const { size } = fs.statSync(png); assert.ok(size > 20000); const letto = await decodifica(png); assert.ok(letto && letto.includes(codice), "il QR del tagliandino girato NON si legge: " + letto); ok("il QR sul tagliandino girato (300 dpi) si legge: " + letto);
// il tagliandino sta dentro la larghezza stampabile del nastro (58 mm) e non è tagliato
const bb = execSync(`python3 -c "
from PIL import Image, ImageChops
im=Image.open('${png}').convert('L'); bg=Image.new('L',im.size,255); box=ImageChops.difference(im,bg).getbbox(); dpi=300; print(box[0]/dpi*25.4, box[1]/dpi*25.4, box[2]/dpi*25.4, box[3]/dpi*25.4)"`).toString().trim().split(" ").map(Number);
assert.ok(bb[0] >= 2.0 && bb[2] <= 60.0, `fuori dai 58 mm stampabili: ${bb}`); assert.ok(bb[3] <= 150.5 && bb[3] >= 140, `altezza anomala: ${bb}`); ok(`inchiostro tra ${bb[0].toFixed(1)} e ${bb[2].toFixed(1)} mm di larghezza (nastro stampabile: 58 mm), lungo ${bb[3].toFixed(0)} mm`);
fs.copyFileSync(png, "/tmp/nd-etichetta62.png"); await b.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log("\nSTAMPA OK");
