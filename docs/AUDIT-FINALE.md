# Audit finale — Night and Day Claudi Gestionale (21/12/2026)

Eseguito dopo la pubblicazione della versione `nd-gest-v23` (ramo `main`, commit `abaf0fd`). Tutti i numeri sono **misurati**, non stimati. Dove una cosa non è stata provata, c'è scritto.

## 1. Verdetto
**Il sistema è pronto per essere usato con dati veri, a tre condizioni** (sezione 6): backup su Drive collegato sull'iPad, informativa privacy verificata da un consulente, premi veri inseriti. Nessun difetto bloccante aperto.

## 2. Sito in produzione (https://tigrener.github.io/nd-gestionale/)
| Controllo | Esito |
|---|---|
| Pagine (app, cliente, gestione coupon, privacy, sw, manifest, icona) | tutte rispondono 200 |
| Politica di sicurezza (CSP) attiva online, nessuno script scritto nelle pagine | ✅ |
| Prova nel browser sul sito vero (`scripts/sito-vero.mjs`): nessuna violazione CSP, nessun errore | ✅ |
| Regole Firebase dall'esterno: un buono si legge; elenco buoni, conti, coupon, usi e scritture sono **vietati** | ✅ |
| Versione dell'app in cache | v23 |
| **Lighthouse sul sito vero** (gestionale / pagina cliente) | prestazioni 100/100 · accessibilità 100/100 · buone pratiche 100/100 |

## 3. Prove automatiche (ultima esecuzione completa: tutte verdi)
- **175 prove di logica** (`node --test`): permessi, PIN, riquadri, buoni, inventario, backup, coupon, sincronizzazione, iscritti, collegamenti QR, service worker, audit stesso (con "prove che le prove funzionano": ogni controllo fallisce se si introduce il difetto).
- **9.000 operazioni casuali** (fuzz) senza incoerenze di punti o pezzi.
- **~34 prove nel browser** su **Chrome e Safari/WebKit**: app completa, scansione con fotocamera finta, offline reale (server spento), aggiornamento dalla versione storica, due finestre, backup, accessibilità (axe-core), pagina cliente a 360 px, gestione coupon, politica di sicurezza, diagnostica.
- **56 controlli sulle regole di sicurezza** con l'emulatore Firestore.
- **Audit statico: 22 controlli, 0 errori, 0 avvisi** (segreti, euro/fish mai ai clienti, permessi, storico, offline, CDN, licenze, regole, CSP, XSS, ecc.).
- ESLint: 0 problemi. `npm audit`: 0 vulnerabilità; l'app ha **0 dipendenze di esecuzione**.

## 4. Prove dal vivo con dispositivi veri (oggi)
Su **iPad vero** (installato sulla Home) e computer, con Firebase vero e posta vera: collegamento al servizio; buono emesso; iscrizione di un cliente con link via email; conto con buono e coupon; **fotocamera dell'iPad che legge il QR del coupon**; "COUPON VALIDO" con nome del cliente; uso; secondo uso rifiutato; "Già usato" sul conto; cancellazione e pulizia dei dati; azzeramento e ricollegamento dell'iPad.
Prima, su **iPhone**: aggiornamento senza perdere dati, backup su Google Drive vero, collegamento ai clienti online.

## 5. Sicurezza (OWASP Top 10) — sintesi
Dettaglio in `docs/SICUREZZA-OWASP.md`. Punti di forza: il cliente non può mai scrivere punti/buoni/coupon (regole provate); PIN con PBKDF2; credenziali del servizio solo sul dispositivo e mai nei backup; incasso unico garantito anche con due finestre; nessun segreto nel repository pubblico (controllato a ogni audit); CSP restrittiva verificata sul sito vero.
**Limiti onesti:** GitHub Pages non permette intestazioni HTTP (niente protezione `frame-ancestors`); la CSP permette stili nella pagina; nessuna prova di intrusione professionale; l'email di accesso dei clienti ha mittente tecnico e data in inglese (limite del servizio gratuito).

## 6. Cosa resta prima dell'uso vero (nessuna è un difetto del codice)
1. **Backup su Google Drive sull'iPad** — sull'iPad oggi risulta "ultimo backup: mai". Con dati veri un guasto dell'iPad significherebbe perdere tutto. Serve inserire indirizzo e codice segreto dello script (mai in chat).
2. **Informativa privacy** (`c/privacy.html`): è una bozza; va verificata da un consulente prima di dare i QR ai clienti.
3. **Premi veri**: punti e quantità del catalogo (37 bozze pronte dai video).
4. **Non ancora provati:** telefono di un cliente (fotocamera nativa su QR del buono, Android), stampante termica, uso prolungato con molti clienti, utenti della famiglia.
5. **Facoltativi:** monitoraggio esterno (account gratuito del proprietario), email di offerte (fase 3), foto nei coupon.

## 7. Come ripetere questo audit
`node scripts/run-all.mjs` · `node scripts/audit.mjs` · `node scripts/regole.mjs` · `node scripts/lighthouse.mjs [indirizzo]` · `node scripts/sito-vero.mjs` · `node scripts/release-check.mjs`.
Strumenti valutati e decisioni: `docs/VALUTAZIONE-STRUMENTI.md`.
