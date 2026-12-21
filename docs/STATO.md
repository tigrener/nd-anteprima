# Stato — Night and Day Claudi Gestionale
Ultimo aggiornamento: 21/12/2026

## Fatto e PROVATO (in browser con formato iPad, non su iPad vero)
- Punti, riquadri (una giocata = un riquadro, restano separati), buoni premio, convalida atomica, PIN e ruoli, storico, backup/ripristino, funzionamento senza internet.
- Buoni omaggio (le "fish gialle", 1 = 5 € spesi): dato INTERNO per giocata. Sul buono del cliente non compaiono mai (test automatico). Spesa del cliente visibile solo all'amministratore.
- QR Code sul buono (schermo + stampa) e scansione con la fotocamera: mostra punti e buoni omaggio, poi "Convalida". Provata con fotocamera simulata sul QR vero.
- Nessun valore in euro mostrato in nessuna schermata. Il catalogo avrà solo punti.
- Librerie (copiate nel progetto, funzionano offline): jsQR (Apache-2.0), qrcode-generator (MIT).

- Catalogo premi (SOLO punti, nessun euro): foto dall'iPad (ridotte a 900 px), ricerca immediata, fasce di punti, filtri disponibili/ultimi pezzi/esauriti/archiviati, scheda premio. Parte VUOTO: i premi veri vanno inseriti (o caricati dal video della giostra).
- Inventario collegato: carico, scarico, reso, correzione (motivo obbligatorio), consegna che scala da sola (atomica, mai sotto zero), scorte basse, storico movimenti. Dopo la convalida di un buono: "Consegna premi" con totale punti consegnati contro il valore del buono (avviso se lo supera, non blocca).
- Solo l'amministratore crea/modifica premi e movimenti di magazzino; gli operatori consegnano.
- Velocità provata: 150 premi con foto, ricerca in ~30 ms, apertura catalogo ~110 ms, anche senza internet.

- Codice di recupero (16 caratteri) mostrato una volta alla creazione dell'amministratore: serve per il PIN dimenticato (poi ne arriva uno nuovo). Gli altri utenti si creano SENZA PIN e lo scelgono al primo accesso.
- Clienti modificabili e archiviabili (solo senza punti aperti).
- Backup automatici: copie sull'iPad + Google Drive (docs/BACKUP.md) + avviso rosso. Provati con un finto Drive.
- Pubblicazione: GitHub Pages da questo repository (workflow in .github), indirizzo https://tigrener.github.io/nd-gestionale/ — si aggiorna da solo a ogni push.
- Difetti trovati e corretti dalle prove: azioni senza risultato che non aggiornavano lo schermo; file di backup scelto che andava perso se la pagina si ricaricava.

- Catalogo: importazione di un elenco scritto ("nome; punti; pezzi; categoria") e BOZZA dai video della giostra (37 premi riconosciuti, 32 con foto provvisoria da fotogramma, in data/bozza/). Senza punti né pezzi: premi "da completare" (non consegnabili, non fanno allarme scorte). Punti e quantità vanno inseriti dal proprietario.
- Da confermare dai video (non importati): valigetta con un oggetto nero a forma di pistola, Girmi, macchina del ghiaccio, aspirapolvere Eureka.

- Guida per la famiglia dentro l'app (❓ Guida). "Azzera i dati di prova" (solo admin, parola AZZERA + PIN, scarica prima una copia). "Ho già un backup: ripristina" dalla schermata di benvenuto (cambio iPad).
- Idea da decidere: uso su più telefoni (iPhone/Android) con dati condivisi → richiede un archivio online condiviso (non c'è: oggi ogni dispositivo ha i suoi dati).

## Test
- `node --test tests/core.test.mjs` (45 test) · con server su :8765: `node tests/e2e.mjs` e `node tests/scan.mjs` · `node tests/catalogo.mjs` · `tests/backup-e2e.mjs` · `tests/accessi.mjs` · `tests/azioni.mjs` · `tests/bozza.mjs` · `tests/azzera.mjs`.

## Da fare
- Provare su iPad vero (fotocamera, installazione sulla Home, stampa).
- Grafica del buono stampato come quello giallo cartaceo (serve il file del logo) + stampante termica (da scegliere insieme).
- Caricare i premi veri (dal video della giostra) e i loro punti.
- Pubblicazione (GitHub Pages, serve un nuovo repository; l'app deve stare su HTTPS per usare la fotocamera).


## Modalità autonoma (ramo `autonomo-dev`, NON ancora in produzione)
- Copia di sicurezza della produzione: ramo `backup-pre-modalita-autonoma` (c93f005).
- **Difetto corretto**: con due finestre aperte (Safari + icona Home) un buono si poteva incassare due volte, i punti si potevano perdere e l'ultimo pezzo consegnare due volte. Ora ogni scrittura controlla la revisione dei dati (IndexedDB v3, tabella `meta`) e rilegge se un'altra finestra ha scritto. Provato: 5 prove nel browser, prove di concorrenza, 9.000 operazioni casuali.
- Aggiornamento dei dati: provato partendo dalla versione in produzione (archivio v2 → v3) senza perdere nulla.
- Service worker: chiede sempre al server se i file sono cambiati (gli aggiornamenti si vedono subito).
- Email sul buono: non più scritta nel codice pubblico, si imposta in Impostazioni.
- Accessibilità: etichette collegate ai campi (axe-core: 0 problemi su 14 schermate).
- Strumenti: ESLint, axe-core, WebKit; audit, invarianti, backup-check, release-check; 6 skill. Vedi `docs/STRUMENTI.md`.
- Prove: logica, fuzz, audit, strumenti, skill + 11 prove nel browser su Chrome e su Safari/WebKit.
- Per pubblicare serve la conferma del proprietario (skill `release-sicura`). Prima di pubblicare: nuova copia di sicurezza della produzione e aumento versione cache (già `nd-gest-v13`).


## Fidelizzazione — fase 1 (ramo `fidelizzazione-design`, NON in produzione)
Progetto: `docs/superpowers/specs/2026-12-21-fidelizzazione-design.md` · piano: `docs/superpowers/plans/2026-12-21-fidelizzazione-fase1.md` · guida per attivare il servizio: `docs/FIDELIZZAZIONE.md`.

**Costruito e PROVATO (con un finto servizio online, Chrome e Safari/WebKit del computer):**
- QR del buono = link alla pagina cliente (`c/#b=CODICE`); i vecchi buoni con il solo codice funzionano ancora; invito a iscriversi sul tagliandino.
- Pagina cliente `c/`: buono (punti, stato), iscrizione (nome + email, consenso conto obbligatorio, consenso offerte facoltativo NON preselezionato), accesso con link via email, conto (punti, buoni, catalogo, "ultimo aggiornamento"), uscita, cancellazione del conto. Provata a 360 px con axe-core.
- Schermata iPad "🌐 Clienti online" (solo admin): collegamento, sincronizzazione, elenco iscritti, "Rimuovi". Credenziali solo sul dispositivo (mai nei backup). Con il servizio spento o lento il gestionale lavora normalmente (convalida in pochi ms).
- Regole di sicurezza `firebase/firestore.rules` provate con l'emulatore Firestore: **41 controlli** (il cliente non può scrivere punti/buoni/catalogo, né leggere conti altrui). `node scripts/regole.mjs`.
- Difetto trovato e corretto: il service worker intercettava anche i servizi esterni (Firebase) e ne teneva copie → ora gestisce solo le pagine dell'app.

**NON provato / da fare prima del lancio:**
- Nessun progetto Firebase vero ancora creato (serve Riccardo: `docs/FIDELIZZAZIONE.md`), quindi: invio reale dell'email di accesso, link aperto da un telefono vero, quota gratuita reale NON provati.
- iPad e telefoni veri NON provati. Informativa privacy `c/privacy.html` è una BOZZA da far verificare.
- Fase 2 (coupon) e fase 3 (email di offerte) non iniziate. Foto del catalogo per i clienti: non incluse in fase 1.

## Fidelizzazione — PUBBLICATA e provata dal vivo (21/12/2026)
- In produzione (ramo main). Progetto Firebase `nd-fidelizzazione` creato da Riccardo (piano Spark gratuito, eur3), regole pubblicate e provate dall'esterno (lettura di un buono sì; elenchi, conti, catalogo e scritture no).
- **Prova completa riuscita con servizi veri**: buono emesso sull'iPhone → QR/link → pagina cliente (5.000 punti) → iscrizione → email di accesso → conto → l'iPhone collega il conto → il computer mostra 0 punti + buono Valido da 5.000.
- Non ancora provati: iPad vero, Android, cancellazione del conto dal vivo, quota gratuita reale.
- Da fare: email di accesso in italiano (Firebase > Authentication > Modelli); pulizia dei dati di prova (Rimuovi iscritto "Prova Riccardo", "Azzera i dati di prova" sull'iPhone); informativa privacy da far verificare; fase 2 coupon; fase 3 email di offerte.
- Copie di sicurezza: rami `backup-prima-fidelizzazione`, `backup-prima-iscrizione-facile`.

## Pulizia dopo le prove (21/12/2026)
- iPhone azzerato ("Azzera i dati di prova"); servizio online ripulito: Firestore vuoto, rimosso l'utente cliente di prova. Resta in Firebase solo l'utente operatore `ipad@esempio.test` (UID usato nelle regole).
- Pubblicata anche la correzione "punti da inserire" per le bozze nell'inventario (cache nd-gest-v19).
- Prossimi passi: iPad vero, premi veri, informativa privacy verificata da un consulente, fase 2 (coupon).

## Fase 2 — Coupon (costruita su ramo `coupon-fase2`, NON ancora in produzione)
- Coupon: titolo, testo, date, un uso per cliente. Creati dalla pagina `c/admin.html` (computer e iPad, con le credenziali dell'operatore). Visibili solo agli iscritti con consenso alle offerte (che il cliente può attivare/ritirare dal suo conto; l'iPad lo viene a sapere entro 30 minuti o con "Sincronizza ora").
- iPad: scansione del QR del coupon (valido/non valido con motivo, nome del cliente), uso atomico una sola volta, anche senza Internet; l'uso arriva online da solo.
- Provato: logica (concorrenza tra finestre), sincronizzazione, scansione con fotocamera finta, pagina cliente (QR decodificato, 360 px, axe), pagina gestione, regole con emulatore (56 controlli), tutto su Chrome e Safari/WebKit.
- Prima dell'uso: ripubblicare le regole in Firebase (guida in docs/FIDELIZZAZIONE.md), poi pubblicare l'app (serve conferma). Non provato su iPad/telefoni veri.

## Prova sul campo con iPad vero (21/12/2026) — coupon e fidelizzazione
- **Provato dal vivo su iPad vero** (installato sulla Home): collegamento al servizio, buono emesso, iscrizione di un cliente dal computer con email vera, conto con buono e coupon, **fotocamera dell'iPad che legge il QR del coupon dallo schermo del computer**, "COUPON VALIDO" con nome del cliente, uso del coupon, rifiuto del secondo uso, coupon "Già usato" sul conto del cliente.
- Problemi incontrati e risolti: password dell'operatore diversa da quella scritta (rifatta, nuovo UID nelle regole, regole ripubblicate); accesso vecchio salvato nel browser dopo la cancellazione di un utente → ora la pagina cliente mostra "Esci e riprova" (da pubblicare).
- Ancora NON provato: iPhone/Android del cliente che scansionano il QR del buono con la fotocamera nativa, stampante termica, informativa privacy verificata, dati veri (premi con punti).
- Dati di prova da pulire prima dell'uso vero: cliente "Prova Riccardo", buono e coupon di prova (Rimuovi + Azzera sull'iPad, elimina coupon dalla pagina di gestione, utente cliente di prova in Firebase).

## Audit finale e potenziamento strumenti (21/12/2026, sera)
- Pubblicata la versione v23: Lighthouse, CSP, diagnostica locale. Audit finale in `docs/AUDIT-FINALE.md`; valutazione strumenti in `docs/VALUTAZIONE-STRUMENTI.md`; sicurezza in `docs/SICUREZZA-OWASP.md`.
- Sito vero: Lighthouse 100/100/100, CSP attiva, regole Firebase verificate dall'esterno (`scripts/sito-vero.mjs`).

## Restyling grafico pubblicato (21/12/2026, notte)
- Pubblicata la nuova grafica "Minimal Premium Dark / Red" (versione v24, commit 60b24c4). Dettagli in `docs/RESTYLING.md`; skill `nd-design-system`.
- Novità d'uso: schermata punti con pulsanti rapidi che si sommano, tastierino anche per i buoni gialli, etichetta gialla evidente per i buoni omaggio, icone uniformi.
- Verificato sul sito vero: archivio dati e copie offline con i nomi di sempre (nessuna perdita di dati), nessuna violazione CSP, regole Firebase intatte.
- Sito di anteprima separato: https://tigrener.github.io/nd-anteprima/ (aggiornabile con `bash scripts/pubblica-anteprima.sh`); copia di sicurezza della versione precedente: ramo `backup-prima-restyling`.
