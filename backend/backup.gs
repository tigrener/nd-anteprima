// Backup del gestionale Night and Day Claudi su Google Drive (gratis).
// Istruzioni passo passo: docs/BACKUP.md
//
// Il CODICE SEGRETO non va scritto qui: si mette in "Proprietà script" (BACKUP_TOKEN).
// Così, anche se questo file è pubblico, nessuno può scrivere nel tuo Drive.

const CARTELLA = "ND Gestionale - Backup";
const TIENI = 60; // quanti backup tenere (i più vecchi vanno nel cestino)

function doPost(e) {
  try {
    const token = PropertiesService.getScriptProperties().getProperty("BACKUP_TOKEN");
    if (!token || token.length < 16) return risposta({ ok: false, error: "Il codice segreto non è stato impostato nello script." });
    const body = JSON.parse((e.postData && e.postData.contents) || "{}");
    if (body.token !== token) return risposta({ ok: false, error: "Codice non corretto." });
    if (body.action === "ping") return risposta({ ok: true, messaggio: "Collegamento riuscito." });

    const nome = String(body.nome || "").replace(/[^A-Za-z0-9._-]/g, "");
    const dati = String(body.data || "");
    if (!/^backup-nd-[0-9-]+\.json$/.test(nome)) return risposta({ ok: false, error: "Nome file non valido." });
    if (dati.indexOf('"app":"nd-gestionale"') < 0) return risposta({ ok: false, error: "Il file non è un backup del gestionale." });
    if (dati.length > 40 * 1024 * 1024) return risposta({ ok: false, error: "Backup troppo grande." });

    const cartella = trovaCartella();
    const vecchi = cartella.getFilesByName(nome);
    while (vecchi.hasNext()) vecchi.next().setTrashed(true); // stesso nome = stesso minuto: sostituisce
    cartella.createFile(nome, dati, MimeType.PLAIN_TEXT);
    pulisci(cartella);
    return risposta({ ok: true, nome: nome, byte: dati.length });
  } catch (err) {
    return risposta({ ok: false, error: String(err) });
  }
}

function doGet() { return risposta({ ok: true, messaggio: "Servizio di backup attivo." }); }

function trovaCartella() {
  const it = DriveApp.getFoldersByName(CARTELLA);
  return it.hasNext() ? it.next() : DriveApp.createFolder(CARTELLA);
}

function pulisci(cartella) {
  const lista = [];
  const files = cartella.getFiles();
  while (files.hasNext()) { const f = files.next(); lista.push({ f: f, t: f.getDateCreated().getTime() }); }
  lista.sort(function (a, b) { return b.t - a.t; });
  for (let i = TIENI; i < lista.length; i++) lista[i].f.setTrashed(true);
}

function risposta(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
