# Fidelizzazione: guida passo-passo (per Riccardo)

Questa guida serve per attivare il **conto cliente sul telefono**. Si fa **una volta sola**, dal computer, con un account Google. Costo: **0 €** (piano gratuito "Spark", **non** chiede carta di credito).

> Regola d'oro: **non incollare mai la password dell'operatore in chat.** Il nome del progetto e la "chiave pubblica" (apiKey) invece si possono mandare: non sono segreti.

## Come funziona (in breve)
- Sul buono c'è un QR: il cliente lo inquadra, si iscrive (nome + email) e vede punti, buoni e premi.
- **Solo l'iPad modifica i punti.** Il cliente può soltanto guardare. Lo garantiscono le regole in `firebase/firestore.rules` (provate con l'emulatore: `node scripts/regole.mjs`).
- Se manca Internet in giostra, **il gestionale funziona uguale**. Ai clienti restano i dati dell'ultimo aggiornamento.

## Passo 1 — Crea il progetto
1. Vai su <https://console.firebase.google.com> e accedi con il tuo account Google.
2. **Aggiungi progetto** → nome: `nd-fidelizzazione` → **Continua**.
3. Google Analytics: **disattivalo** → **Crea progetto**.

## Passo 2 — Accesso con link via email
1. Menu a sinistra: **Build → Authentication → Inizia**.
2. **Metodo di accesso → Email/password → Abilita**, e attiva anche **"Link via email (accesso senza password)"** → **Salva**.
3. **Impostazioni → Domini autorizzati → Aggiungi dominio:** `tigrener.github.io`.
4. (Facoltativo) **Modelli → Accesso con link via email:** scegli la lingua **Italiano** e il nome del mittente "Night and Day Claudi".

## Passo 3 — L'utente "operatore" (serve all'iPad)
1. **Authentication → Utenti → Aggiungi utente.**
2. Email: una qualsiasi di tua scelta (può essere un indirizzo inventato, es. `ipad@esempio.test`). Password: lunga e **solo tua**: scrivila in un posto sicuro.
3. Nella lista, copia il valore della colonna **UID utente** (lettere e numeri lunghi). Ti serve al Passo 5.

## Passo 4 — Il database
1. **Build → Firestore Database → Crea database.**
2. Posizione: **eur3 (Europa)**. Modalità: **produzione**.

## Passo 5 — Le regole di sicurezza
1. In Firestore, scheda **Regole**.
2. Apri il file `firebase/firestore.rules`, copialo tutto, incollalo, e **sostituisci `__OPERATORE_UID__`** (compare più volte; sostituiscilo ovunque) con l'UID del Passo 3.
3. **Pubblica.**

## Passo 6 — I due dati pubblici
1. Icona **ingranaggio → Impostazioni progetto → Generale.**
2. Copia **ID progetto** (es. `nd-fidelizzazione-ab12c`).
3. In fondo, **Le tue app → Web (`</>`)** → nome `cliente` → **Registra app**. Compare un blocco di codice: copia il valore di **`apiKey`**.
4. Manda a Claude (qui in chat) **ID progetto** e **apiKey**: li scrive in `src/pubblico.js` (usato dalla pagina clienti e dall'iPad).

## Passo 7 — Collega l'iPad
1. Sull'iPad: **⚙️/🌐 Clienti online** (solo amministratore).
2. Nome del progetto e chiave pubblica sono **già scritti**. Inserisci solo **email e password dell'operatore** → **Salva e prova il collegamento**.
3. Deve comparire "Collegamento riuscito ✅" e poi "Aggiornato alle …".
Questi dati restano **solo sull'iPad** (non vanno nei backup).

## Prova finale (prima di avvisare i clienti)
1. Emetti un buono di prova, stampalo (o apri la pagina del buono).
2. Con il tuo telefono inquadra il QR → deve aprirsi la pagina con i punti.
3. Iscriviti con la tua email → apri il link ricevuto → sull'iPad tocca **Sincronizza ora** → sul telefono tocca **Aggiorna**: vedi punti e catalogo.
4. Prova **Cancella il mio conto** e controlla che sull'iPad l'iscritto sparisca dopo la sincronizzazione (serve l'accesso da amministratore).
5. Poi **Azzera i dati di prova** sull'iPad.

## Se cambi computer
Tutto il codice è nel repository GitHub: basta riscaricarlo e lavorare con Claude Code come ora. I passi 1-7 sono già fatti e **non vanno ripetuti**. Se devi cambiare le regole: apri la scheda Regole (Passo 5) e incolla la nuova versione (sempre con il tuo UID).

## Limiti del piano gratuito e cosa succede
Letture 50.000/giorno e scritture 20.000/giorno. Con qualche centinaio di clienti si resta molto sotto. Se si superassero, il servizio online **si ferma fino al giorno dopo** (nessun addebito) e l'iPad mostra "Limite gratuito raggiunto": il gestionale continua a funzionare.

## Informativa privacy (da far verificare)
Scheda completa per il consulente: `docs/PRIVACY-PER-CONSULENTE.md`.
La pagina `c/privacy.html` è una **bozza**: titolare Night and Day Claudi, zona Novara. Prima del lancio reale falla leggere a un consulente (nome o ragione sociale esatti, eventuale partita IVA). Per cancellare un cliente su sua richiesta: iPad → **Clienti online → Rimuovi**.

## Per chi sviluppa (Claude)
- `node scripts/regole.mjs` prova le regole con l'emulatore (serve Java e `firebase/node_modules`, già pronti dopo la prima esecuzione).
- L'account di accesso dell'iPad non può essere cancellato dall'iPad: se un cliente chiede la cancellazione totale, l'utente resta in Authentication ma senza dati; si può eliminare dalla console (Authentication → Utenti).

## Fase 2: coupon
- **Creare i coupon:** apri `https://tigrener.github.io/nd-gestionale/c/admin.html` dal **computer** (o dall'iPad: 🌐 Clienti online → 🎟️ Gestisci coupon). Entra con email e password dell'operatore. Titolo, testo, date di validità. **Niente prezzi o euro.**
- **Chi li vede:** solo gli iscritti che hanno dato il consenso alle offerte; ognuno li può attivare o ritirare dal proprio conto.
- **In giostra:** il cliente mostra il QR del coupon dal suo telefono; tu lo scansioni con **📷 Scansiona QR**: compare "COUPON VALIDO", il nome del cliente, cosa dare. Dai il vantaggio e tocca **Dato: segna come usato**. Un coupon si usa **una sola volta per cliente**, anche senza Internet.
- **Regole:** con i coupon le regole di sicurezza cambiano (raccolte `coupon` e `usi`). Dopo ogni aggiornamento del file `firebase/firestore.rules` vanno ripubblicate in Firebase (Firestore → Regole), sempre con il tuo UID al posto di `__OPERATORE_UID__`.
