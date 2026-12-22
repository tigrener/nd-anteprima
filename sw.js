// Service worker: l'app si apre anche senza internet (dopo la prima apertura con rete).
// Anteprima (altro indirizzo dello stesso sito): copie offline con un nome diverso, così non cancellano mai quelle di produzione.
const PREFISSO = (self.location.pathname.startsWith("/anteprima/") || (self.location.hostname === "tigrener.github.io" && !self.location.pathname.startsWith("/nd-gestionale/"))) ? "anteprima-nd-gest-" : "nd-gest-";
const VERSIONE = "nd-gest-v25"; // da aumentare a ogni rilascio (vedi skill release-sicura)
const V = PREFISSO === "nd-gest-" ? VERSIONE : "anteprima-" + VERSIONE;
const FILES = ["./", "index.html", "style.css", "tokens.css", "manifest.json", "src/app.js", "src/assistente.js", "src/core.js", "src/db.js", "src/backup.js", "src/lettere.js", "src/link.js", "src/mirror.js", "src/cloud.js", "src/sync.js", "src/online.js", "src/pubblico.js", "src/icone.js", "src/ambiente.js", "src/avvio.js", "assets/logo.png", "assets/logo-termica.png", "src/vendor/jsQR.js", "src/vendor/qrcode.mjs", "icon-180.png", "icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith(PREFISSO) && x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  if (u.origin !== self.location.origin) return; // servizi esterni (Firebase, Drive): mai dalla copia salvata
  if (u.pathname.includes("/c/")) return; // pagina dei clienti: mai dalla copia del gestionale
  // prima la rete (aggiornamenti), se manca internet usa la copia salvata
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then((r) => { const c = r.clone(); caches.open(V).then((x) => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
