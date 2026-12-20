---
name: sicurezza-buoni
description: Protezione dei buoni premio dalla duplicazione, dalla contraffazione e dagli incassi simultanei (QR, convalida, annullamento, due finestre sullo stesso iPad). Usala quando si tocca emissione, convalida, annullamento, scadenza o QR dei buoni, il cuore dei dati (src/core.js, src/db.js), oppure quando si chiede se un buono può essere usato due volte o falsificato.
---
# Sicurezza dei buoni

Regole non negoziabili: **un buono si incassa una sola volta**, i punti non si perdono, i dati interni (omaggi/"fish", euro) non compaiono mai sul buono del cliente.

## Passi
1. `node --test tests/core.test.mjs tests/fuzz.test.mjs` → convalida atomica, due finestre, 9.000 operazioni casuali con `checkInvariants`.
2. `node tests/schede.mjs` (con `BROWSER=webkit` per Safari): due finestre vere sugli stessi dati. Deve dire **SCHEDE OK** (incasso doppio rifiutato, incasso simultaneo = 1 solo, punti non persi, ultimo pezzo una volta).
3. `node tests/scan.mjs`: QR vero letto con fotocamera simulata → punti e omaggi, convalida, "già utilizzato" al secondo passaggio.
4. `node scripts/audit.mjs`: controlli `tagliandino`, `qr-contenuto`, `buono-dati`, `permessi`.

## Come funziona la protezione (non romperla)
- Ogni scrittura passa da `#tx` in `src/core.js`: rilegge se un'altra finestra ha scritto (contatore di revisione in IndexedDB), decide sui dati freschi e scrive **solo se** la revisione non è cambiata (controllo e scrittura nella stessa transazione IndexedDB); altrimenti rilegge e riprova.
- Il QR contiene **solo il codice** (`ND-XXXX-XXXX`, 32^8 possibilità, alfabeto senza 0/O/1/I). Un codice inventato non esiste nell'archivio: "non riconosciuto".
- Limite onesto: il controllo è sull'**archivio di UN dispositivo**. Con più dispositivi e dati non condivisi il doppio incasso non si può impedire (serve un archivio online comune).

## Se modifichi il cuore
- Prima scrivi la prova che fallisce (come `tests/schede.mjs` fece col difetto trovato), poi correggi.
- Rimuovere di nascosto la protezione deve far **fallire** `fuzz.test.mjs`: verificalo (mutazione).
- Non toccare dati reali. Crea una copia di sicurezza prima di cambiamenti strutturali.
