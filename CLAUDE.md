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
audit-gestionale · test-offline · sicurezza-buoni · backup-check · inventario-check · release-sicura.

## Struttura
`src/core.js` logica (Gestionale, permessi, storico) · `src/db.js` archivio (IndexedDB, controllo tra finestre) · `src/app.js` interfaccia · `src/backup.js` backup · `sw.js` offline · `backend/backup.gs` Google Apps Script · `docs/` guide e stato.
