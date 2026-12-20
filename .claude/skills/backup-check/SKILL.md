---
name: backup-check
description: Verifica backup e ripristino del gestionale (file di backup, copie automatiche, Google Drive, cambio iPad). Usala quando si tocca src/backup.js, backend/backup.gs, il formato dei dati, quando si ricevono o si creano file di backup, oppure quando si chiede se i dati sono al sicuro, se il backup funziona o come ripristinare.
---
# Controllo dei backup

I dati dell'attività vivono sull'iPad: il backup è l'unica protezione se si rompe. Non cancellare MAI backup esistenti e non sovrascrivere dati reali.

## Passi
1. `node scripts/backup-check.mjs` → prova di andata e ritorno con dati finti: esporta, ripristina su archivio vuoto (nuovo iPad) e su archivio pieno, backup di versione precedente, file sbagliati rifiutati, coerenza con lo script di Drive.
2. `node --test tests/backup.test.mjs tests/strumenti.test.mjs` e `node tests/backup-e2e.mjs` (finto Drive nel browser: copie automatiche, offline → in attesa, errore di codice).
3. **Su un backup vero** (in SOLA LETTURA): `node scripts/backup-check.mjs percorso/backup.json` e `node scripts/invariants.mjs percorso/backup.json`. Controlla formato, tabelle, coerenza di punti/buoni/magazzino, età (oltre 2 giorni = avviso), dimensione (Drive accetta fino a 40 MB).
4. `node tests/azzera.mjs`: azzeramento protetto e ripristino dal primo avvio.

## Da ricordare
- Il collegamento al **vero** Google Drive lo può fare solo il proprietario (guida: `docs/BACKUP.md`). È stato provato solo con un finto Drive: non dichiararlo verificato finché non c'è un backup vero nella cartella.
- Le copie dentro l'iPad NON proteggono dalla rottura del dispositivo; contano solo file salvati o Drive.
- Il codice segreto e l'indirizzo di Drive stanno solo sul dispositivo, mai nel repository (l'audit lo controlla).
- Non incollare mai il contenuto di un backup in chat: contiene nomi e telefoni dei clienti.
