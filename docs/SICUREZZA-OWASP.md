# Sicurezza — mappa OWASP Top 10 (2021) sul gestionale

Il gestionale è una PWA statica senza server nostro; i dati dei clienti stanno in Firebase (gratuito) protetto da regole provate con l'emulatore. Ogni voce indica il controllo e **dove viene verificato automaticamente**.

| OWASP | Rischio | Cosa abbiamo | Verifica |
|---|---|---|---|
| A01 Controllo accessi | il cliente tocca i punti; un operatore fa cose da amministratore | Regole Firestore: solo l'operatore scrive; il cliente legge solo sé stesso; permessi `base`/`admin` in `core.js` | `scripts/regole.mjs` (56 controlli), audit "permessi" |
| A02 Crittografia | PIN in chiaro, dati sensibili | PIN con PBKDF2 + sale; HTTPS (GitHub Pages, Firebase); password dell'operatore solo nel dispositivo, mai nei backup | `core.test`, `iscritti.test`, `online.mjs` |
| A03 Iniezione / XSS | testi dell'utente nella pagina | Ogni testo passa da `esc()`/`textContent`; **CSP** senza script inline | audit "xss" e "csp", `tests/csp.mjs` |
| A04 Progettazione insicura | buono incassato due volte | Controllo di revisione tra finestre; uso del coupon atomico | `schede.mjs`, `fuzz.test`, `coupon.test` |
| A05 Configurazione errata | intestazioni mancanti, regole aperte | CSP restrittiva (script solo `self`, connessioni solo Firebase/Google); audit blocca regole aperte e UID reali nel repository pubblico | audit "csp" e "regole" |
| A06 Componenti vulnerabili | librerie vecchie | Nessuna dipendenza di esecuzione; due librerie copiate con licenza (jsQR, qrcode-generator) | `npm audit`, audit "licenze" |
| A07 Autenticazione | accesso dei clienti | Link via email (prova che l'email è del cliente), nessuna password da rubare; blocco PIN dopo 5 tentativi | `cliente.mjs`, `core.test` |
| A08 Integrità del software | codice modificato | Pubblicazione solo da `main` con conferma; copie di sicurezza `backup-prima-*` | `release-check`, audit "produzione" |
| A09 Log e monitoraggio | errori invisibili | Storico di ogni operazione; scheda Diagnostica locale | `diagnostica.mjs`, audit "storico" |
| A10 SSRF | richieste verso indirizzi arbitrari | Nessun server nostro; la CSP limita gli indirizzi raggiungibili dal browser | `tests/csp.mjs` |

## Limiti noti (onesti)
- GitHub Pages **non permette** intestazioni HTTP: `frame-ancestors`/`X-Frame-Options` (clickjacking) non si possono impostare. Rischio basso: le azioni sensibili richiedono PIN o collegamento personale.
- La CSP consente stili scritti nella pagina (`style-src 'unsafe-inline'`): necessario per l'interfaccia attuale; non permette di eseguire codice.
- Il servizio gratuito di Google per le email di accesso ha mittente e testi limitati.
- Nessuna prova di intrusione professionale è stata fatta: se i dati dei clienti crescono molto, valutarne una.
