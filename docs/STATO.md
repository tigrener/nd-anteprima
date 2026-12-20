# Stato — Night and Day Claudi Gestionale
Ultimo aggiornamento: 20/12/2026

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
