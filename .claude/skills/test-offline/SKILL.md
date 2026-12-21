---
name: test-offline
description: Verifica che il gestionale funzioni davvero senza internet (iPad in giostra senza rete), anche su Safari. Usala quando si tocca il service worker (sw.js), la cache, l'archivio IndexedDB, l'avvio dell'app, i file importati, oppure quando si chiede "funziona offline?", "funziona senza rete?", "si installa sull'iPad?".
---
# Prova del funzionamento offline

L'architettura è **offline-first**: si deve poter fare tutto senza rete. Si prova **spegnendo davvero il server**, non con la simulazione offline dei browser (su WebKit non è affidabile).

## Passi
1. `node tests/offline.mjs` (Chrome) e `BROWSER=webkit node tests/offline.mjs` (motore di Safari). Entrambi devono finire con **OFFLINE OK**.
   Cosa fa: installa l'app, spegne il server, ricarica, entra con il PIN, registra un accumulo, emette un buono con QR e logo, lo incassa, consegna un premio, rifiuta il secondo incasso, apre tutte le schermate, scarica un backup, riapre l'app in una scheda nuova, riaccende la rete.
2. `node scripts/audit.mjs` → controlli `offline-cache`, `offline-fantasma`, `cdn` devono essere ✅.
3. Se hai aggiunto o rinominato un file dell'app: aggiungilo a `FILES` in `sw.js` **e aumenta la versione** (`const VERSIONE = "nd-gest-vNN"`).
4. Se hai cambiato la struttura dell'archivio: `node tests/migrazione.mjs` (aggiorna dalla versione in produzione senza perdere dati).

## Regole
- Mai caricare script, font o immagini da internet (CDN): l'audit lo vieta.
- La fotocamera e l'installazione sulla Home dell'iPad vero NON si possono provare qui: dillo, non dichiararle verificate.
- Lavora su dati di prova, mai sui dati reali.
