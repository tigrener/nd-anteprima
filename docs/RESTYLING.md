# Restyling grafico — "Minimal Premium Dark / Red" (21/12/2026)

Ramo di lavoro: `restyling` (NON in produzione). Riferimento visivo: dashboard scura con dettagli rossi, in versione **semplificata** e **veloce**.

## Cosa è cambiato
- **Design system** (`tokens.css`): palette nero/bordeaux + rosso acceso, raggi, spaziature, caratteri di sistema (nessun font da scaricare). Usato da gestionale (`style.css`) e area clienti (`c/stile.css`).
- **Icone uniformi** (`src/icone.js`): tutte in linea sottile, al posto delle emoji. Nessuna libreria.
- **Pagina iniziale**: due azioni principali grandi e rosse (Nuovo accumulo, Scansiona QR), poi 8 tessere uguali con icona, titolo e una riga di informazione.
- **Assegnazione punti** (`askPunti`): totale grande, pulsanti rapidi **100 · 200 · 500 · 1.000 · 5.000 · 10.000 che si SOMMANO** al totale, tastierino numerico, C e cancella-cifra per correggere, "Azzera totale", buoni omaggio con − e +, nota, un solo pulsante Conferma (spento finché il totale è 0). Su iPad tastierino a destra; su telefono sotto ai pulsanti rapidi. I calcoli, lo storico e i buoni gialli non sono cambiati.
- **Tutte le schermate** ristilizzate con gli stessi componenti: clienti, scheda cliente, buono, convalida, storico, catalogo e scheda premio, inventario, guida, clienti online, impostazioni e diagnostica, PIN, scansione.
- **Area clienti e gestione coupon** (`c/`): stesso tema scuro/rosso, conto con punti grandi, buoni, coupon con QR, catalogo.
- **Tagliandino stampato**: invariato (bianco e nero).
- **Skill permanente** `nd-design-system` (`.claude/skills/nd-design-system/SKILL.md`): regole e componenti per mantenere lo stesso stile nelle modifiche future (con prove automatiche).
- **Anteprima separata** (`src/ambiente.js`): permette di provare la nuova grafica su un altro indirizzo senza toccare dati, copie offline e impostazioni di produzione (provato in `tests/anteprima.mjs`).

## Cosa NON è cambiato (protetto)
Logica (`core.js`), archivio dati (`db.js`), sincronizzazione e Firebase, regole di sicurezza, backup, QR, riscatti, offline, sicurezza (CSP). Unico ritocco di struttura: i nomi dell'archivio e delle copie offline ricevono un prefisso **solo in anteprima**; in produzione i nomi sono identici a prima.

## Risultati dei test (ultima esecuzione)
Vedi la sezione finale del rapporto. Strumenti: `node scripts/run-all.mjs`, `node scripts/lighthouse.mjs`, `node scripts/schermate.mjs <cartella> [webkit]` (foto di tutte le schermate, iPad e iPhone).

## Come provare la nuova versione SENZA sostituire la produzione
1. **Foto** (subito): `anteprima-grafica/confronto/` (prima e dopo) e `anteprima-grafica/dopo/`.
2. **Su iPad/iPhone veri**: pubblicare il ramo `restyling` in un **sito di anteprima separato** (nuovo repository `nd-anteprima`, stesso workflow). Indirizzo: `https://tigrener.github.io/nd-anteprima/`. Dati, copie offline e impostazioni sono separati da quelli veri (fascia rossa "ANTEPRIMA" in alto) e il collegamento ai clienti online non è attivo.
3. Per mettere la nuova grafica in produzione serve la conferma esplicita; la produzione resta com'è (copia di sicurezza: rami `backup-prima-*`).
