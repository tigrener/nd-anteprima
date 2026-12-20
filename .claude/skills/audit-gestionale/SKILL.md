---
name: audit-gestionale
description: Controllo completo e ripetibile del gestionale Night and Day Claudi (segreti nel codice pubblico, euro o omaggi esposti ai clienti, testi non protetti, uso offline, permessi, licenze). Usala quando si chiede di controllare, verificare, rivedere o fare un audit del progetto, dopo ogni modifica al codice dell'app e prima di un rilascio.
---
# Audit del gestionale

Il progetto gestisce l'attività reale del proprietario: l'audit non modifica mai niente e non usa la rete.

## Passi (in ordine)
1. `node scripts/audit.mjs` → deve dire **0 errori**. Ogni ❌ va corretto prima di andare avanti; ogni ⚠️ va spiegato (corretto o motivato).
2. `node node_modules/eslint/bin/eslint.js src tests scripts sw.js eslint.config.mjs` → 0 errori e 0 avvisi.
3. `node scripts/run-all.mjs --veloce` (oppure completo, con Safari) → tutto ✅.
4. Se hai modificato `src/app.js`: `node tests/accessibilita.mjs` (axe-core) → 0 problemi gravi.

## Cosa controlla l'audit (e perché)
- **Segreti** (chiavi, token, indirizzi Apps Script) e **dati personali** (email) nel repository, che è PUBBLICO.
- **Nessun euro, spesa cliente o buono omaggio** nelle schermate che possono vedere i clienti (buono, tagliandino, scansione, catalogo, inventario, guida) e nel QR (solo il codice).
- **Premi senza campi di costo**; la **spesa del cliente solo all'amministratore**.
- **Testi dell'utente protetti da `esc()`** (script malevoli), nessun `eval`.
- **Cache offline completa** (ogni file usato è nel service worker) e nessuna risorsa da internet.
- **Ogni operazione che modifica i dati controlla i permessi** e lascia traccia nello storico.
- Librerie copiate con licenza; l'app non ha dipendenze di esecuzione.

## Regole
- Un controllo che non ha mai fallito non prova niente: se aggiungi una regola, aggiungi in `tests/audit.test.mjs` una prova che la rompe apposta.
- Non scrivere mai nel rapporto segreti o dati dei clienti.
- Riporta al proprietario in italiano semplice: cosa hai trovato, cosa hai corretto, cosa resta.
