# Stato — Night and Day Claudi Gestionale
Ultimo aggiornamento: 20/12/2026

## Fase 2 (punti, riquadri, buoni, buoni gialli): PROVATA
- Logica (src/core.js): 16 test automatici OK (`node --test tests/core.test.mjs`), compresa convalida simultanea (20 tentativi, passa 1).
- Interfaccia iPad (index.html, src/app.js): giro completo provato in browser con viewport iPad (`node tests/e2e.mjs` con server su :8765): setup, PIN, accumuli separati, buono, convalida, doppio uso rifiutato, ruoli, ricarica, SENZA internet, backup e ripristino.
- NON ancora provato su iPad vero né con stampante.

## Da fare
- Fase 3: QR Code, scansione con fotocamera, stampa buono (grafica come il buono giallo cartaceo), stampante termica (da scegliere insieme).
- Fase 4: catalogo premi e inventario.
- Pubblicazione su GitHub Pages (serve nuovo repository).
