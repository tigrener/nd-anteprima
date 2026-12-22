---
name: assistente-premi
description: Cerca prodotti per il catalogo premi (modelli, prezzi indicativi, fonti, pagine per le foto) e li prepara come BOZZE nel file data/assistente/proposte.json, da caricare nel gestionale con "Assistente premi". Usala quando l'utente chiede di cercare, aggiornare o controllare premi/prezzi, di leggere l'elenco "da cercare" scaricato dall'app, o di analizzare le bozze del catalogo.
---
# Assistente premi: ricerca → bozze → approvazione dell'utente

L'app è offline e non naviga sul web: **la ricerca la fai tu** (strumenti già disponibili: `WebSearch`, ricerca approfondita), il risultato è un file di BOZZE che l'utente controlla e approva nell'app (Home → Assistente premi).

## Regole assolute
- Ogni prodotto è una **bozza** (`stato: "bozza"`): mai approvata, mai inserita nel catalogo, **mai toccare quantità, inventario, premi esistenti, dati reali**.
- Lavora su un **ramo** (mai push su `main`, mai pubblicare). Copia di sicurezza prima di modifiche strutturali.
- **Il prezzo in euro è interno**: serve solo al calcolo dei punti. Mai in `nome`/`descrizione` (i clienti li vedono), mai in `c/`, mirror, Firebase. L'audit lo controlla (`assistente-euro`, `assistente-dati`).
- **Niente invenzioni**: ogni `valoreEuro` ha `fontePrezzo.url` (https) + `nome` + `data` (AAAA-MM-GG) presi da risultati reali. Se non trovi il prezzo: `valoreEuro: null` e avviso "Prezzo non trovato". Fonti discordanti → `fiducia: "bassa"` + avviso, mai una media inventata.
- **Foto**: mai inventarle né associare immagini di modelli diversi. Prendi l'immagine (og:image) solo da pagine che rispondono normalmente: **se un sito risponde 403/blocca, NON aggirare la protezione** (niente finti browser/User-Agent). Guarda sempre l'immagine (Read) e accetta solo il prodotto ESATTO (no scene con persone, no banner, no altro modello/personaggio). Ridimensiona a 800 px JPEG, salvala in `foto` (data URL) con `immagine.url` (pagina https) e `immagine.fonte` (provenienza, data, avviso sui diritti): `validaProposta` rifiuta foto senza fonte. Senza foto affidabile: `foto: null`, `immagine.stato: "da-verificare"` con la pagina del prodotto, oppure `"mancante"`. Preferisci fonti con licenza libera (es. Wikimedia Commons) e riporta autore e licenza.
- Costo zero: nessuna API a pagamento, nessun abbonamento, nessun acquisto.
- Prodotti da segnalare con un avviso: modello superato/successore esistente, offerta temporanea, giocattoli (marcatura CE, età), monopattini (obblighi di legge), ricondizionati (garanzia, batteria), sovrapposizioni con le bozze (casse, tostapane, caffè).

## Passi
1. Leggi l'elenco da cercare: file `premi-da-cercare.json` scaricato dall'app (campo `daCercare`) oppure l'elenco scritto dall'utente.
2. Per ogni prodotto: cerca modello preciso, prezzo indicativo in Italia (negozi italiani, preferisci più fonti), eventuale successore. Back Market per i ricondizionati: distingui modello, memoria, condizione, prezzo; se non trovi la pagina italiana dillo.
3. Aggiungi le voci a `data/assistente/proposte.json` (schema: vedi le voci esistenti; campi in `src/assistente.js` → `validaProposta`). `gruppoMagg`: `iphone-ricondizionato` o `premio-speciale` (per le maggiorazioni configurabili dall'utente; **non decidere tu le percentuali**).
4. Verifica: `node --test tests/assistente.test.mjs` e `node scripts/audit.mjs` (0 errori).
5. Riporta in italiano semplice: quanti prodotti, cosa è incerto, cosa manca (foto, prezzi), cosa deve controllare l'utente.

## Controllo delle bozze del catalogo
`analizzaBozze()` in `src/assistente.js` segnala foto mancanti, nomi generici, gruppi di premi simili, doppioni, punti mancanti (schermata Controllo catalogo). Non modifica nulla.
