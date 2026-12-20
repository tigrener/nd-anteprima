---
name: inventario-check
description: Controlla la coerenza di catalogo premi, inventario e punti (pezzi, carichi, scarichi, consegne, resi, premi da completare, punti dei riquadri, buoni). Usala quando si tocca catalogo, inventario, consegna premi, importazione premi, o quando i numeri di un conto o di una scorta non tornano.
---
# Controllo di inventario e conti

Ogni quantità deve avere una storia: nessuna modifica silenziosa.

## Passi
1. `node --test tests/core.test.mjs tests/fuzz.test.mjs` (catalogo, inventario, importazione, due finestre, casuale).
2. `node tests/catalogo.mjs`, `node tests/bozza.mjs`, `node tests/azioni.mjs` (interfaccia: foto, ricerca, consegna, bozze, archivio).
3. **Su un backup vero** (sola lettura): `node scripts/invariants.mjs backup.json`.

## Le regole controllate (`scripts/invariants.mjs`)
- Pezzi di ogni premio = somma dei suoi movimenti; la catena dei saldi torna; mai negativi.
- Consegna = movimento negativo, carico/reso positivi, scarico negativo; le consegne con buono puntano a un buono esistente.
- Residuo di ogni riquadro = somma dei suoi movimenti nello storico; mai negativo; stato coerente (aperto / convertito / esaurito).
- Buono: una sola emissione, **mai più di un incasso**, punti uguali a quelli tolti al riquadro, annullo coerente.
- Bozze (premi senza punti): non consegnabili e non fanno falso allarme nelle scorte.
- Nessun campo di costo nei premi, nessun omaggio/euro nei buoni, PIN mai in chiaro.

## Se un numero non torna
1. Scarica/prepara un backup e lancia `invariants.mjs`: ti dice quale record è incoerente.
2. Non correggere a mano i dati reali: serve una **correzione registrata** dall'amministratore (con motivo) dall'app.
3. Aggiungi una prova che riproduce il problema prima di cambiare il codice.
