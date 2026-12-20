import test from "node:test";
import assert from "node:assert/strict";
import { Gestionale } from "../src/core.js";
import { MemDb } from "../src/db.js";
import { AutoBackup, MemSnapStore, K } from "../src/backup.js";

const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
// finto "Apps Script": controlla il codice, salva i file, come backend/backup.gs
function fakeDrive(token = "CODICE-SEGRETO-LUNGO-123") {
  const files = []; let down = false, calls = 0;
  const fn = async (url, opt) => {
    calls++; if (down) throw new TypeError("Failed to fetch");
    const b = JSON.parse(opt.body); const out = (o) => ({ text: async () => JSON.stringify(o) });
    if (b.token !== token) return out({ ok: false, error: "Codice non corretto." });
    if (b.action === "ping") return out({ ok: true });
    if (!/^backup-nd-[0-9-]+\.json$/.test(b.nome) || !b.data.includes('"app":"nd-gestionale"')) return out({ ok: false, error: "Nome file non valido." });
    files.push({ nome: b.nome, data: b.data }); return out({ ok: true, nome: b.nome });
  };
  return { fn, files, setDown: (v) => (down = v), get calls() { return calls; } };
}
async function setup({ drive = fakeDrive(), cloud = true, online = true } = {}) {
  let t = 1_700_000_000_000; const timers = [];
  const g = new Gestionale(new MemDb(), () => t); await g.init(); await g.createFirstAdmin("Riki", "1234"); await g.login(g.data.users[0].id, "1234");
  const ls = mem(), snaps = new MemSnapStore(); let onl = online;
  const ab = new AutoBackup(g, { storage: ls, snaps, fetchFn: drive.fn, now: () => t, isOnline: () => onl, setTimer: (f) => { timers.push(f); return timers.length; }, debounceMs: 1 });
  g.onChange = () => ab.markChange();
  if (cloud) ab.setCloud("https://script.google.com/macros/s/XXX/exec", "CODICE-SEGRETO-LUNGO-123");
  return { g, ab, ls, snaps, drive, timers, tick: (ms) => (t += ms), online: (v) => (onl = v) };
}

test("ogni modifica segna 'da salvare' e fa partire il backup dopo una pausa", async () => {
  const { g, ab, ls, timers, drive } = await setup();
  await g.addRiquadro({ punti: 1000 });
  assert.equal(ls.getItem(K.dLocal), "1"); assert.equal(ls.getItem(K.dCloud), "1"); assert.ok(timers.length >= 1);
  await timers.at(-1)(); await ab.running; assert.equal(drive.files.length, 1);
});

test("copia su Drive: file valido, ripristinabile, segna 'fatto'", async () => {
  const { g, ab, drive, tick } = await setup();
  await g.addRiquadro({ punti: 7777 }); tick(3 * 60000);
  assert.equal(await ab.cloudBackup(), true);
  assert.match(drive.files[0].nome, /^backup-nd-\d{4}-\d\d-\d\d-\d{4}\.json$/);
  assert.equal(ab.status().pendingCloud, false); assert.ok(ab.status().lastCloud > 0); assert.ok(ab.safeAge() < 1000);
  await g.addRiquadro({ punti: 1 }); // dopo il backup altri dati: ripristino torna a 7777 solo
  await g.importBackup(drive.files[0].data); assert.deepEqual(g.data.riquadri.map((r) => r.iniziale), [7777]);
});

test("codice sbagliato: errore chiaro, i dati restano 'da salvare', nessuna eccezione", async () => {
  const { g, ab, tick } = await setup(); ab.setCloud("https://x/exec", "SBAGLIATO-SBAGLIATO-1"); await g.addRiquadro({ punti: 5 }); tick(3 * 60000);
  assert.equal(await ab.cloudBackup(), false); assert.match(ab.status().cloudError, /Codice non corretto/); assert.equal(ab.status().pendingCloud, true);
});

test("senza internet non prova nemmeno; quando torna internet salva", async () => {
  const { g, ab, drive, online, tick } = await setup(); await g.addRiquadro({ punti: 5 }); tick(3 * 60000);
  online(false); assert.equal(await ab.cloudBackup(), false); assert.equal(drive.calls, 0); assert.equal(ab.status().pendingCloud, true);
  online(true); assert.equal(await ab.cloudBackup(), true); assert.equal(drive.files.length, 1);
});

test("Drive irraggiungibile: errore segnato, l'app continua a funzionare", async () => {
  const { g, ab, drive, tick } = await setup(); ab.pausa = async () => {}; drive.setDown(true); await g.addRiquadro({ punti: 5 }); tick(3 * 60000);
  assert.equal(await ab.cloudBackup(), false); assert.match(ab.status().cloudError, /Rete instabile/);
  await g.addRiquadro({ punti: 6 }); assert.equal(g.data.riquadri.length, 2);
});

test("ping: collegamento riuscito o codice sbagliato", async () => {
  const { ab } = await setup(); assert.equal((await ab.ping()).ok, true);
  ab.setCloud("https://x/exec", "SBAGLIATO-SBAGLIATO-1"); await assert.rejects(ab.ping(), /Codice non corretto/);
  const s2 = await setup({ cloud: false }); await assert.rejects(s2.ab.ping(), /Inserisci prima/);
});

test("copie sull'iPad: una ogni 10 minuti al massimo, ne tiene 30, si possono ripristinare", async () => {
  const { g, ab, snaps, tick } = await setup({ cloud: false });
  await g.addRiquadro({ punti: 100 }); assert.equal(await ab.snapshot(), true);
  await g.addRiquadro({ punti: 200 }); assert.equal(await ab.snapshot(), false); // troppo presto
  tick(11 * 60000); assert.equal(await ab.snapshot(), true);
  for (let i = 0; i < 35; i++) { tick(11 * 60000); await g.addRiquadro({ punti: 1 + i }); await ab.snapshot(); }
  assert.equal((await snaps.list()).length, 30);
  const list = await ab.listSnaps(); const json = await ab.getSnap(list[list.length - 1].id);
  await g.importBackup(json); assert.ok(g.data.riquadri.length >= 1);
});

test("senza modifiche non fa niente; le copie sull'iPad NON contano come 'al sicuro'", async () => {
  const { ab, g, tick, drive } = await setup(); assert.equal(await ab.snapshot(), false); assert.equal(await ab.cloudBackup(), false);
  assert.equal(ab.safeAge(), Infinity); await g.addRiquadro({ punti: 1 }); await ab.snapshot({ force: true }); assert.equal(ab.safeAge(), Infinity);
  tick(1); ab.noteFileSaved(); assert.ok(ab.safeAge() < 1000); void drive;
});

test("due giri insieme = un solo giro (nessun doppione)", async () => {
  const { g, ab, drive, tick } = await setup(); await g.addRiquadro({ punti: 1 }); tick(3 * 60000);
  const [a, b] = [ab.run(), ab.run()]; assert.equal(a, b); await a; assert.equal(drive.files.length, 1);
});

test("il backup non contiene il PIN in chiaro né il codice di Drive", async () => {
  const { g, ab, drive, tick } = await setup(); await g.addCustomer({ nome: "Luca" }); tick(3 * 60000); await ab.cloudBackup();
  const d = drive.files[0].data; assert.ok(!d.includes('"pin"')); assert.ok(!d.includes("1234")); assert.ok(!d.includes("CODICE-SEGRETO"));
});

test("archivio ancora vuoto (nessun amministratore): niente copie né backup", async () => {
  const drive = fakeDrive(); const g = new Gestionale(new MemDb()); await g.init(); const ls = mem(), snaps = new MemSnapStore();
  const ab = new AutoBackup(g, { storage: ls, snaps, fetchFn: drive.fn, setTimer: () => 0 }); g.onChange = () => ab.markChange(); ab.setCloud("https://x/exec", "CODICE-SEGRETO-LUNGO-123");
  await g.saveSettings.call(g, {}).catch(() => {}); ab.markChange();
  assert.equal(await ab.snapshot({ force: true }), false); assert.equal(await ab.cloudBackup({ force: true }), false); assert.equal((await snaps.list()).length, 0); assert.equal(drive.files.length, 0);
});

test("rete instabile: l'invio si ripete da solo e poi riesce; errori chiari dello script NON si ripetono", async () => {
  const drive = fakeDrive(); let n = 0; const base = drive.fn;
  const { g, ab, tick } = await setup({ drive: { ...drive, fn: async (...a) => { if (++n <= 2) throw new TypeError("Load failed"); return base(...a); } } });
  ab.pausa = async () => {}; await g.addRiquadro({ punti: 5 }); tick(3 * 60000);
  assert.equal(await ab.cloudBackup(), true); assert.equal(n, 3); assert.equal(ab.status().pendingCloud, false); // 2 cadute + 1 riuscita
  ab.setCloud("https://x/exec", "SBAGLIATO-SBAGLIATO-1"); await g.addRiquadro({ punti: 6 }); tick(3 * 60000); n = 100;
  assert.equal(await ab.cloudBackup(), false); assert.match(ab.status().cloudError, /Codice non corretto/); // risposta chiara: un solo tentativo
});
test("rete sempre assente: dopo i tentativi segnala 'rete instabile' e i dati restano da salvare", async () => {
  const drive = fakeDrive(); const { g, ab, tick } = await setup({ drive: { ...drive, fn: async () => { throw new TypeError("Load failed"); } } });
  ab.pausa = async () => {}; await g.addRiquadro({ punti: 5 }); tick(3 * 60000);
  assert.equal(await ab.cloudBackup(), false); assert.match(ab.status().cloudError, /Rete instabile/); assert.equal(ab.status().pendingCloud, true);
});
