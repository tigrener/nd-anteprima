# Assistente intelligente premi (ramo `assistente-premi`, NON pubblicato)

**Dove:** Home → **Assistente premi** (solo amministratore). Quattro schede: *Bozze*, *Cerca nuovi premi*, *Controllo catalogo*, *Calcolo punti*.

## Come funziona (e cosa NON fa)
- L'app è offline e **non naviga sul web**. La ricerca di modelli, prezzi e fonti la fa Claude Code (skill `assistente-premi`) e salva il risultato in `data/assistente/proposte.json`. L'app lo carica con *Carica le proposte della ricerca*.
- Dall'app puoi scrivere un elenco di prodotti da cercare (o toccare le idee tipiche da sala giochi): diventano bozze "da cercare" con i link per cercare tu (Google, Amazon.it, Back Market) e un file `premi-da-cercare.json` da dare a Claude Code.
- **Tutto è BOZZA.** Il catalogo ufficiale, i pezzi e l'inventario cambiano solo quando premi **Approva** (crea 1 premio con quantità 0, senza movimenti di magazzino). Puoi modificare nome, descrizione, categoria, valore, punti e foto prima di approvare; **Scarta** si può annullare.
- **Prezzi in euro = solo interni** (calcolo dei punti): mai nel premio creato, nel catalogo clienti, nello specchio online, nel buono. Controllato da prove e da due controlli dell'audit.
- **Foto:** le foto sono solo quelle trovate su pagine che rispondono normalmente, controllate a occhio e con la fonte indicata (15 su 36). Per ogni prodotto dove c'è una pagina affidabile trovi il link da cui prenderla; poi la aggiungi con *Modifica / foto*.

## Punti
Regola: 1 € = 1.000 punti (`Impostazioni`). Arrotondamento a 500 (modificabile). Maggiorazione % per gruppo (*iPhone ricondizionati*, *Premi speciali*): parte da **0**, la scegli tu; la scheda *Calcolo punti* mostra come cambia (es. iPhone 13: 263.000 → +10% 289.500 → +20% 315.500).

## Stato (22/12/2026)
- Ricerca: 36 proposte (4 senza prezzo trovato: Xiaomi Smart Band 9, fidget spinner, set LEGO, peluche gigante), 23 con fiducia media e 13 bassa. Prezzi da negozi/aggregatori italiani, **non verificati in tempo reale**.
- Mancano: foto (tutte), prezzo Back Market Italia (trovato solo via aggregatore e Back Market Spagna), prezzi di LEGO/peluche/Smart Band.
- Prove: `node --test tests/assistente.test.mjs` (13), `node tests/assistente.mjs` (Chrome e WebKit), audit 24 controlli.

## Controllo delle 37 bozze dei video
5 senza foto (Boombox, Action cam, Macchina del caffè Petra, Tostapane digitale, Videocamera Pocket) · 10 nomi generici senza marca/modello · 37 senza punti (e senza pezzi) · 1 possibile doppione (Cassa bluetooth con subwoofer / Cassa Bestek) · 9 casse/speaker simili · 5 attrezzi per capelli simili · 2 macchine del caffè · le foto presenti sono fotogrammi dei video da rifare.
