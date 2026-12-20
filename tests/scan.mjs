// Prova della scansione con una FINTA fotocamera che inquadra il QR vero generato dall'app.
import { createRequire } from "node:module";
import { execSync } from "node:child_process";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const URL = "http://localhost:8765/", dir = fs.mkdtempSync(path.join(os.tmpdir(), "ndscan-")), prof = path.join(dir, "profilo");
const ok = (m) => console.log("✔", m);
const modal = async (p, vals) => { for (const [k, v] of Object.entries(vals)) await p.fill(`.modal [name=${k}]`, v); await p.click('.modal [data-x="1"]'); };
const pin = async (p, s) => { for (const d of s) await p.click(`[data-act=digit][data-d="${d}"]`); await p.click("[data-act=digit][data-d=OK]"); };

// 1) preparo i dati e prendo il QR vero
let c = await chromium.launchPersistentContext(prof, { viewport: { width: 820, height: 1180 } }); let p = c.pages()[0] || await c.newPage();
await p.goto(URL); await p.fill("[name=pin]", "1234"); await p.fill("[name=pin2]", "1234"); await p.click("form button"); await p.click("[data-act=ackrec]");
await p.click("text=Punti e buoni"); await p.click("[data-act=newcust]"); await modal(p, { nome: "Marco" });
await p.click("[data-act=addriq]"); await modal(p, { punti: "24000", fish: "18" });
await p.locator("[data-act=emetti]").click(); await p.click('.modal [data-x="1"]'); await p.waitForSelector(".qrbox");
const codice = (await p.textContent(".code")).trim(); await p.locator(".qrbox").screenshot({ path: path.join(dir, "qr.png") });
ok("buono emesso con QR: " + codice); await c.close();
execSync(`ffmpeg -v error -y -loop 1 -i ${dir}/qr.png -vf "scale=360:360,pad=640:480:140:60:white" -t 2 -r 10 -pix_fmt yuvj420p -f mjpeg ${dir}/qr.mjpeg`);

// 2) riapro con la finta fotocamera
c = await chromium.launchPersistentContext(prof, { viewport: { width: 820, height: 1180 }, permissions: ["camera"],
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${dir}/qr.mjpeg`] });
p = c.pages()[0] || await c.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.goto(URL); await p.click("[data-act=pickuser]"); await pin(p, "1234");
await p.click("text=Scansiona QR"); await p.waitForSelector("text=24.000 punti", { timeout: 15000 });
assert.ok(await p.locator("text=18 buoni omaggio").count()); ok("scansione: 24.000 punti e 18 buoni omaggio");
await p.screenshot({ path: "/tmp/nd-scan.png" });
assert.ok(await p.locator("text=Buono valido").count()); assert.ok(await p.locator("text=Marco").count());
await p.click("[data-act=redeem]"); await p.click('.modal [data-x="1"]'); await p.waitForSelector("text=CONVALIDATO"); ok("convalidato dalla scansione");
await p.click("text=Scansiona il prossimo"); await p.waitForSelector("text=GIÀ UTILIZZATO", { timeout: 15000 }); ok("seconda scansione dello stesso QR: GIÀ UTILIZZATO");
assert.equal(await p.locator("[data-act=redeem]").count(), 0); ok("nessun pulsante per riusarlo");
assert.deepEqual(errs, []); await c.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log("\nSCANSIONE OK");
