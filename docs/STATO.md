# Stato — Night and Day Claudi Gestionale
Ultimo aggiornamento: 20/12/2026

## Fatto e PROVATO (in browser con formato iPad, non su iPad vero)
- Punti, riquadri (una giocata = un riquadro, restano separati), buoni premio, convalida atomica, PIN e ruoli, storico, backup/ripristino, funzionamento senza internet.
- Buoni omaggio (le "fish gialle", 1 = 5 € spesi): dato INTERNO per giocata. Sul buono del cliente non compaiono mai (test automatico). Spesa del cliente visibile solo all'amministratore.
- QR Code sul buono (schermo + stampa) e scansione con la fotocamera: mostra punti e buoni omaggio, poi "Convalida". Provata con fotocamera simulata sul QR vero.
- Nessun valore in euro mostrato in nessuna schermata. Il catalogo avrà solo punti.
- Librerie (copiate nel progetto, funzionano offline): jsQR (Apache-2.0), qrcode-generator (MIT).

## Test
- `node --test tests/core.test.mjs` (19 test) · con server su :8765: `node tests/e2e.mjs` e `node tests/scan.mjs`.

## Da fare
- Provare su iPad vero (fotocamera, installazione sulla Home, stampa).
- Grafica del buono stampato come quello giallo cartaceo (serve il file del logo) + stampante termica (da scegliere insieme).
- Catalogo premi (solo punti, foto grandi, veloce) e inventario.
- Pubblicazione (GitHub Pages, serve un nuovo repository; l'app deve stare su HTTPS per usare la fotocamera).
