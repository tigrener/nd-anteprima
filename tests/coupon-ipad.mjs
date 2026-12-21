// Coupon sull'iPad: scansione del QR del cliente (finta fotocamera sul QR vero), uso una sola volta, con il servizio online spento.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import assert from "node:assert/strict";
const _pw = createRequire(import.meta.url)("playwright"), chromium = _pw.chromium;
const URL = "http://localhost:8765/", dir = fs.mkdtempSync(path.join(os.tmpdir(), "ndcp-")), prof = path.join(dir, "profilo"); const ok = (m) => console.log("✔", m);
const pin = async (p, s) => { for (const d of s) await p.click(`[data-act=digit][data-d="${d}"]`); await p.click("[data-act=digit][data-d=OK]"); };

// 1) dati: cliente iscritto con consenso, coupon valido; QR del coupon
let c = await chromium.launchPersistentContext(prof, { viewport: { width: 820, height: 1180 } }); let p = c.pages()[0] || await c.newPage();
await p.goto(URL); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.click("[data-act=ackrec]");
await p.evaluate(async () => {
  const g = window.__g, core = await import("/src/core.js"); const cu = await g.addCustomer({ nome: "Marco" }); const r = await g.addRiquadro({ customerId: cu, punti: 5000, fish: 7 });
  const vid = await g.issueVoucher(r); const key = await core.voucherKey(g.data.vouchers.find((v) => v.id === vid).codice);
  await g.linkMember({ uid: "uMarco", nome: "Marco", email: "m@example.it", consensoOfferte: true, voucherKey: key });
  const n = Date.now(); await g.setCoupons([{ id: "cpRuota", titolo: "Giro alla ruota gratis", testo: "Un giro gratuito alla ruota", da: n - 86400000, a: n + 86400000, attivo: true }, { id: "cpScaduto", titolo: "Vecchio", testo: "x", da: n - 5 * 86400000, a: n - 86400000, attivo: true }]);
  const { voucherUrl } = await import("/src/link.js"); void voucherUrl;
});
const qr = async (id, uid, file) => { await p.evaluate(async ([id, uid]) => { const { couponUrl } = await import("/src/link.js"); const q = (await import("/src/vendor/qrcode.mjs")).default(0, "M"); q.addData(couponUrl(id, uid, location.href)); q.make(); const d = document.createElement("div"); d.id = "qrtmp"; d.style.cssText = "position:fixed;left:0;top:0;background:#fff;padding:20px;z-index:99999"; d.innerHTML = q.createSvgTag(6, 0); document.body.append(d); }, [id, uid]); await p.locator("#qrtmp").screenshot({ path: path.join(dir, file) }); await p.evaluate(() => document.getElementById("qrtmp").remove()); };
await qr("cpRuota", "uMarco", "ok.png"); await qr("cpScaduto", "uMarco", "scaduto.png"); await c.close();
const video = (f) => execSync(`ffmpeg -v error -y -loop 1 -i ${dir}/${f}.png -vf "scale=360:360,pad=640:480:140:60:white" -t 2 -r 10 -pix_fmt yuvj420p -f mjpeg ${dir}/${f}.mjpeg`);
video("ok"); video("scaduto");

const apri = async (f) => { const cx = await chromium.launchPersistentContext(prof, { viewport: { width: 820, height: 1180 }, permissions: ["camera"], args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${dir}/${f}.mjpeg`] }); const pg = cx.pages()[0] || await cx.newPage(); pg.errs = []; pg.on("pageerror", (e) => pg.errs.push(e.message)); await pg.goto(URL); await pg.click("[data-act=pickuser]"); await pin(pg, "1234"); await pg.click("text=Scansiona QR"); return { cx, pg }; };
// 2) coupon scaduto: rifiutato
let a = await apri("scaduto"); await a.pg.waitForSelector("text=Coupon NON valido", { timeout: 15000 }); assert.match(await a.pg.locator("#app").innerText(), /scaduto/i); ok("coupon scaduto: rifiutato con il motivo"); await a.cx.close();
// 3) coupon valido: mostra titolo e cliente, poi lo uso
a = await apri("ok"); await a.pg.waitForSelector("text=COUPON VALIDO", { timeout: 15000 }); let t = await a.pg.locator("#app").innerText();
assert.match(t, /Giro alla ruota gratis/); assert.match(t, /Marco/); assert.doesNotMatch(t, /fish|omaggio|euro|€/i); ok("coupon valido: titolo, testo e nome del cliente (nessun dato interno)");
await a.pg.click("[data-act=usecoupon]"); await a.pg.waitForSelector("text=COUPON USATO"); ok("coupon segnato come usato"); await a.pg.screenshot({ path: "/tmp/nd-coupon.png" });
await a.pg.click("text=Scansiona il prossimo"); await a.pg.waitForSelector("text=già usato", { timeout: 15000 }); ok("seconda scansione: già usato"); assert.equal(await a.pg.locator("[data-act=usecoupon]").count(), 0);
assert.deepEqual(a.pg.errs, []); await a.cx.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log("\nCOUPON IPAD OK");
