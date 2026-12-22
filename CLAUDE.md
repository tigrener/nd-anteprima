# Night and Day Claudi — Gestionale

Gestionale (punti, buoni con QR, catalogo premi, inventario) per un'attrazione itinerante. **Gestisce operazioni reali di un'attività commerciale.** Rispondere sempre in italiano semplice: il proprietario è principiante.

## Regole assolute
- **Budget aggiuntivo 0 €**: niente abbonamenti, servizi a pagamento, prove con rinnovo automatico, API a pagamento.
- **Architettura offline-first**: l'app deve funzionare senza internet (IndexedDB + service worker). Nessuna risorsa da CDN.
- **Il buono si incassa una sola volta** (anche con due finestre aperte). Non indebolire `#tx` in `src/core.js` / `commit` in `src/db.js`.
- **Mai valori in euro** nelle schermate per i clienti; **mai buoni omaggio (fish)** né spesa del cliente sul buono o dove li vedono i clienti; i premi hanno solo punti.
- Il repository è **pubblico**: nessun segreto, backup, dato dei clienti, email personale (l'audit lo controlla).
- **Non modificare dati reali** nei test. Copia di sicurezza prima di modifiche strutturali. **Non cancellare backup.**
- **Non dichiarare completato** ciò che non è stato provato (iPad vero, stampante termica, vero Google Drive NON sono provati).

## Autonomia
Sviluppo, test, debug, documentazione e installazioni **gratuite e verificate** (provenienza, licenza, costo, permessi) sono autonomi. Chiedere conferma SOLO per: cancellare/sovrascrivere dati reali, eliminare backup, cambiare credenziali o permessi, attivare servizi a pagamento, **pubblicare in produzione** (un push su `main` pubblica subito su GitHub Pages: lavorare su un ramo).

## Comandi
- `node scripts/run-all.mjs` — TUTTE le prove (codice, audit, logica, Chrome e Safari/WebKit). `--veloce` salta le lunghe.
- `node scripts/audit.mjs` — audit del progetto. `node scripts/invariants.mjs backup.json` — coerenza conti (sola lettura).
- `node scripts/backup-check.mjs [file]` — backup · `node scripts/release-check.mjs` — pronto per il rilascio? (non pubblica).
- Prove nel browser: server su :8765 (`node scripts/server.mjs`), poi `node tests/<nome>.mjs`; `BROWSER=webkit` per il motore di Safari.

## Skill del progetto (`.claude/skills`)
audit-gestionale · test-offline · sicurezza-buoni · backup-check · inventario-check · release-sicura · **assistente-premi** · **calcolo-punti-premi** · **nd-design-system** (stile grafico: usarla per ogni modifica visibile).

## Fidelizzazione (conto cliente online)
- `c/` è la pagina pubblica dei clienti: **mai** euro, fish, omaggi, telefoni, note. Solo `c/config.js` può contenere l'apiKey web di Firebase (pubblica) e **nessuna email**.
- Solo l'iPad scrive punti/buoni/catalogo online (`src/sync.js`, `src/mirror.js`). Il cliente può scrivere solo profilo, richiesta di aggancio e cancellazione (`firebase/firestore.rules`). Dopo ogni modifica alle regole: `node scripts/regole.mjs`.
- Credenziali del servizio solo in `localStorage` dell'iPad (`nd_fid_*`), mai nei dati/backup. La sincronizzazione non deve mai rallentare o bloccare il lavoro offline.
- Il service worker non deve gestire servizi esterni né `/c/`. Tutto si deve poter modificare dal computer con Claude Code: passi della console Firebase in `docs/FIDELIZZAZIONE.md`.

## Struttura
`src/core.js` logica (Gestionale, permessi, storico) · `src/db.js` archivio (IndexedDB, controllo tra finestre) · `src/app.js` interfaccia · `src/backup.js` backup · `src/mirror.js` `src/cloud.js` `src/sync.js` `src/online.js` conto cliente online · `c/` pagina clienti · `firebase/` regole · `sw.js` offline · `backend/backup.gs` Google Apps Script · `docs/` guide e stato.
