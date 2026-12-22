---
name: calcolo-punti-premi
description: Regole per calcolare e proporre i punti dei premi (1 € di valore = 1.000 punti, arrotondamento, maggiorazioni configurabili per gruppo). Usala quando si toccano punti dei premi, proposte dell'assistente premi, maggiorazioni (iPhone ricondizionati, premi speciali) o quando serve dire come cambia il risultato.
---
# Calcolo dei punti dei premi

Regola ufficiale: **1 € di valore = 1.000 punti** (`settings.puntiPerEuro`, modificabile in Impostazioni). 5 € = 5.000 · 10 € = 10.000 · 100 € = 100.000.

`calcolaPunti(valoreEuro, { puntiPerEuro, maggiorazione, arrotonda })` in `src/assistente.js`:
- punti = valore × puntiPerEuro × (1 + maggiorazione/100), arrotondati al multiplo di `arrotonda` (default 500), mai meno di un gradino; valore mancante/non valido → `null` (niente punti inventati).
- La **maggiorazione** è un parametro per gruppo (`params.magg[gruppo]`), parte da 0: **le percentuali le sceglie l'utente**, tu mostri come cambia il risultato (`scenariMagg`: 0 / +10 / +20 %).
- I punti scritti a mano (`proposta.punti`) hanno la precedenza sul calcolo.
- Il valore in euro è **solo interno**: non finisce nel premio, nel catalogo clienti, nel mirror online, nel buono stampato. Il premio creato all'approvazione ha solo nome, descrizione, categoria, foto, punti, quantità 0.

Prove: `node --test tests/assistente.test.mjs`, `node tests/assistente.mjs` (Chrome e `BROWSER=webkit`), `node scripts/audit.mjs`.
