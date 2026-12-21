---
name: nd-design-system
description: Stile grafico di Night and Day Claudi (Minimal Premium Dark / Red): colori, caratteri, spaziature, pulsanti, schede, icone, tastierino. Usala ogni volta che si crea o si modifica una schermata, un pulsante, un colore o un testo visibile del gestionale (src/app.js, style.css) o dell'area clienti (c/), così il tema resta uguale e veloce anche nelle modifiche future.
---
# Design system Night and Day Claudi

**Una sola fonte di verità:** `tokens.css` (colori, raggi, spaziature, caratteri). `style.css` (gestionale) e `c/stile.css` (area clienti e gestione coupon) li usano entrambi. Niente colori scritti a mano fuori da `tokens.css`.

## Identità
Nero profondo e bordeaux scuro, **un solo colore forte: il rosso** (`--red` pulsanti, `--red2` numeri e evidenze), testo bianco e grigio caldo, bordi sottili (`--line`), angoli moderati (`--r` 16 px, `--r2` 12 px), luce rossa molto discreta (`--glow`). Riferimento: dashboard scura con dettagli rossi, in versione **semplificata** (niente menu laterali, grafici o decorazioni).

## Regola d'oro: deve essere veloce
Operazioni frequenti in 1-2 tocchi; pulsanti grandi (≥ 50 px, iPad); poche informazioni; nessun passaggio superfluo; nessuna animazione pesante (solo `transform` breve sul tocco, nessuna libreria, nessun font scaricato).

## Componenti (classi già pronte in `style.css`)
- **Pagina iniziale:** `.grid` con tessere `.big` (`B(vista, icona, titolo, sottotitolo, "pri")` in `src/app.js`); le due azioni principali sono `.pri` (rosso pieno, larghezza doppia).
- **Pulsanti:** `.btn` (secondario), `.btn.pri` (rosso, uno solo per schermata), `.btn.ok` (conferma verde), `.btn.bad` (pericolo, solo bordo), `.btn.ghost`, `.btn.sm`.
- **Schede:** `.card` (`--surf` bordeaux scuro), `.card.sub`; elenchi `.row`, tabelle `table`.
- **Campi:** `input/select/textarea` (sfondo `--bg2`, bordo sottile, anello rosso al focus); etichette `label` (maiuscoletto grigio).
- **Etichette di stato:** `.tag` (`.ok` verde, `.bad` rosso chiaro, `.y` ambra = buoni gialli, contatore interno).
- **Messaggi:** `toast()` (pillola bianca; rossa se errore), `.err` (riquadro con barra rossa), conferme con `ask()`/`confirmBox()`.
- **Punti:** `.pts` (numero grande, `--red2`). **Assegnazione punti:** `askPunti()` (totale, pulsanti rapidi 100/200/500/1.000/5.000/10.000 che SI SOMMANO, tastierino, C e cancella-cifra, buoni omaggio con − e +).
- **Icone:** `ic("nome")` da `src/icone.js`, tutte in linea sottile e di un solo stile; **mai emoji** nell'interfaccia. Per un'icona nuova aggiungila a `src/icone.js` (stesso stile: 24×24, tratto 1.8, `currentColor`). Mai dentro attributi HTML (`placeholder`, `title`…).

## Vincoli da non rompere
- Mai euro, prezzi, fish/buoni omaggio o spesa nelle schermate dei **clienti** (l'audit lo controlla). I premi hanno solo punti.
- Contrasto minimo AA (testo ≥ 4.5:1): provarlo con `node tests/accessibilita.mjs` (axe-core) dopo ogni cambio di colore.
- Compatibilità iPad (1180×820) e iPhone (390×844): `node scripts/schermate.mjs <cartella>` fotografa tutte le schermate.
- Il tagliandino stampato (`.tk`, `.ticket`) resta **bianco e nero**: non va colorato.
- `tokens.css` e `src/icone.js` sono nella cache offline (`sw.js`): se si aggiunge un file di stile o di icone, aggiungerlo anche lì e salire la versione `nd-gest-vNN`.

## Procedura per una modifica grafica
1. Usa le classi e i token esistenti; se serve un componente nuovo, scrivilo in `style.css` con i token e descrivilo qui.
2. `node scripts/schermate.mjs anteprima-grafica/dopo` e guarda le foto (iPad e iPhone).
3. `node scripts/run-all.mjs` (prove su Chrome e Safari) e `node scripts/lighthouse.mjs` (accessibilità/prestazioni).
4. Non pubblicare senza la conferma del proprietario (skill `release-sicura`).
