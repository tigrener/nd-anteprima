# Fidelizzazione – Fase 1 (QR sul buono, iscrizione, conto cliente) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Il cliente scansiona il QR del buono, si iscrive (nome + email, due consensi) e vede sul telefono punti, buoni e catalogo; l'iPad resta l'unica autorità e funziona identico senza Internet.

**Architecture:** L'iPad (`src/core.js`) non cambia le sue regole. Un nuovo motore `src/sync.js` costruisce uno *specchio in sola lettura* (`src/mirror.js`, funzione pura) e lo scrive su Firestore tramite un client REST minimo (`src/cloud.js`, niente SDK, niente CDN). La pagina cliente `c/` è statica, parla con Firestore e Firebase Auth via REST, e può solo leggere lo specchio e scrivere il proprio profilo e la richiesta di aggancio del buono. Le regole di sicurezza (`firebase/firestore.rules`) impongono questi limiti.

**Tech Stack:** JavaScript ES modules senza dipendenze (come il resto dell'app), Firebase Spark gratis (Firestore + Auth link via email, solo REST), node:test, Playwright (Chrome + WebKit) già presenti.

**Spec:** `docs/superpowers/specs/2026-12-21-fidelizzazione-design.md`

## Global Constraints
- Budget 0 €: nessun servizio a pagamento, nessuna Cloud Function, nessuna carta di credito.
- Offline-first: nessuna risorsa da CDN; nessuna operazione dell'iPad (scansione, convalida, consegna premi, punti) può dipendere dalla rete o attenderla.
- Il buono si incassa una sola volta: non toccare `#tx` in `src/core.js` né `commit` in `src/db.js`.
- Mai euro, prezzi, fish, "buoni omaggio", spesa cliente su pagina cliente, specchio online, QR/link del buono.
- I clienti **non scrivono mai** punti, buoni, catalogo, coupon: solo `profili/{uid}` (proprio) e `richieste/{key}` (create-only).
- Repository pubblico: nessuna email personale, password operatore, token, dato di cliente. Unico valore ammesso: l'`apiKey` web di Firebase in `c/config.js` (non è un segreto) e le credenziali operatore restano solo nelle impostazioni locali dell'iPad, escluse da backup ed export.
- Lavoro sempre dal computer: ogni passaggio manuale in console Firebase è descritto in `docs/FIDELIZZAZIONE.md`; regole e config sono file del repository.
- Nessun push su `main` (pubblica subito): lavorare su ramo `fidelizzazione-fase1`; pubblicare solo con conferma esplicita di Riccardo.
- Testi per l'utente in italiano semplice; coupon (non "buoni omaggio") per le offerte.

## Review Focus
- Due persone aggangiano lo stesso buono: vince il primo, il secondo vede "buono già collegato a un altro conto", i punti non si duplicano.
- Buono già utilizzato/annullato/scaduto aperto dal link: la pagina lo dice chiaramente, non mostra "valido".
- iPad offline per giorni, poi ritorno rete: coda ripresa senza duplicati; la pagina cliente mostra "aggiornato alle HH:MM".
- Quota gratuita superata (HTTP 429/`RESOURCE_EXHAUSTED`) o rete che pende senza rispondere: la sincronizzazione si ferma con avviso, il lavoro dell'iPad non rallenta.
- Link email aperto su un telefono diverso da quello usato per iscriversi: la pagina chiede di riscrivere l'email, non fallisce in silenzio.
- Richiesta di cancellazione del cliente: l'iPad rimuove profilo, aggancio e specchio, e conserva solo lo storico punti anonimo.
- Il service worker del gestionale non deve intercettare `/c/` (altrimenti il cliente offline vedrebbe il gestionale).

## File Structure
- Create `src/mirror.js` – funzioni pure: dati iPad → documenti specchio (`buildMirror`, `voucherKey`).
- Create `src/cloud.js` – `CloudClient` (REST Firestore + Auth operatore), `MemCloud` per i test.
- Create `src/sync.js` – `SyncEngine`: invia specchio, legge richieste, stato, mai eccezioni verso la UI.
- Modify `src/core.js` – campi cliente iscritto, `linkMember`, `forgetMember`, impostazioni `cloud`/`testoInvito`, esclusione segreti dall'export.
- Modify `src/app.js` – URL del QR, `parseVoucherCode`, invito sul tagliandino, schermata "Clienti online", impostazioni cloud, guida.
- Modify `sw.js` – ignora `/c/`.
- Create `c/index.html`, `c/cliente.js`, `c/stile.css`, `c/config.js` – pagina cliente.
- Create `firebase/firestore.rules`, `firebase/README.md` – regole e come applicarle.
- Create `docs/FIDELIZZAZIONE.md` – guida passo-passo per console Firebase (per Riccardo).
- Modify `scripts/audit.mjs`, `scripts/run-all.mjs`; Create `tests/mirror.test.mjs`, `tests/cloud.test.mjs`, `tests/sync.test.mjs`, `tests/iscritti.test.mjs`, `tests/regole.test.mjs`, `tests/cliente.mjs` (browser), `tests/qr-link.mjs` (browser).

---

### Task 1: Specchio online (funzione pura)

**Files:** Create `src/mirror.js`; Test `tests/mirror.test.mjs`

**Interfaces:**
- Produces: `voucherKey(codice: string): Promise<string>` → SHA-256 esadecimale (64 caratteri) del codice normalizzato (`normCode` di core); `buildMirror(data: Gestionale["data"], now: number): { buoni: Record<key, BuonoDoc>, membri: Record<uid, MembroDoc>, catalogo: Record<prizeId, PremioDoc> }` (async perché usa `voucherKey`).
- `BuonoDoc = { punti:number, stato:"disponibile"|"utilizzato"|"annullato"|"scaduto", emesso:number, scade:number|null }` · `MembroDoc = { nome:string, punti:number, buoni:Array<{key,punti,stato,emesso}>, aggiornato:number }` (punti = somma residui dei riquadri aperti del cliente iscritto) · `PremioDoc = { nome:string, punti:number, disp:"disponibile"|"ultimi"|"esaurito" }` (esclude bozze con punti 0, archiviati; `ultimi` quando i pezzi ≤ soglia scorta bassa di `lowStock`; mai numeri di pezzi).

- [ ] **Step 1: test** `tests/mirror.test.mjs`: (a) `voucherKey("nd-ab12")` e `voucherKey("ND AB12")` danno la stessa chiave di 64 hex; (b) con un cliente iscritto (`uid:"u1"`) con 2 riquadri aperti (5000 + 3000) e 1 buono utilizzato, `membri.u1.punti === 8000` e il buono compare con `stato:"utilizzato"`; (c) **invariante**: `JSON.stringify(buildMirror(...))` non contiene `fish`, `omaggio`, `euro`, `€`, `spesa`, `telefono`, `note`, `email`; (d) premio bozza (punti 0) e archiviato assenti; premio con pezzi sotto soglia → `disp:"ultimi"`, a zero → `"esaurito"`, nessuna proprietà numerica oltre `punti`.
- [ ] **Step 2:** `node --test tests/mirror.test.mjs` → FAIL (modulo mancante).
- [ ] **Step 3:** Implementare `src/mirror.js` con `crypto.subtle.digest` (disponibile in Node e Safari); usare `normCode` e la logica soglia di `lowStock` da `src/core.js` (esportarli se non lo sono).
- [ ] **Step 4:** stesso comando → PASS.
- [ ] **Step 5:** `git add src/mirror.js src/core.js tests/mirror.test.mjs && git commit -m "specchio online: funzione pura con invariante senza dati interni"`

### Task 2: Client Firestore/Auth via REST

**Files:** Create `src/cloud.js`; Test `tests/cloud.test.mjs`

**Interfaces:**
- Produces: interfaccia `Cloud` = `{ signIn(): Promise<void>, set(path:string, doc:object): Promise<void>, delete(path:string): Promise<void>, list(collection:string): Promise<Array<{id:string, ...fields}>> }`. `new CloudClient({ projectId, apiKey, email, password, fetchFn = fetch, timeoutMs = 10000 })` implementa `Cloud` con `identitytoolkit.googleapis.com/v1/accounts:signInWithPassword` (rinnovo token prima della scadenza) e `firestore.googleapis.com/v1/projects/{projectId}/databases/(default)/documents/...` (conversione JSON ⇄ valori tipizzati Firestore). `new MemCloud()` implementa `Cloud` in memoria per i test, con `MemCloud.failWith(error)` per simulare guasti. Errori tipizzati: `CloudError { code: "rete"|"quota"|"permesso"|"timeout"|"altro" }` (429/`RESOURCE_EXHAUSTED` → `quota`, 403 → `permesso`, `AbortSignal` scaduto → `timeout`).
- [ ] **Step 1: test** con `fetchFn` finto: (a) `set("membri/u1",{nome:"A",punti:5})` invia `PATCH` con corpo `{fields:{nome:{stringValue:"A"},punti:{integerValue:"5"}}}` e header `Authorization: Bearer <token>`; (b) `list` converte i valori tipizzati in oggetto semplice; (c) risposta 429 → `CloudError` con `code:"quota"`; (d) fetch che non risponde mai → `code:"timeout"` entro `timeoutMs` (usare 50 ms); (e) `TypeError` di rete → `code:"rete"`; (f) token scaduto → nuova chiamata a `signInWithPassword` una sola volta.
- [ ] **Step 2–4:** FAIL → implementare → PASS (`node --test tests/cloud.test.mjs`).
- [ ] **Step 5:** commit "client REST firestore e auth operatore".

### Task 3: Motore di sincronizzazione (mai blocca il lavoro)

**Files:** Create `src/sync.js`; Test `tests/sync.test.mjs`

**Interfaces:**
- Consumes: `Cloud`, `buildMirror` (Task 1–2), `Gestionale` (`g.data`, `g.linkMember` dal Task 4).
- Produces: `new SyncEngine({ g, cloud, now = Date.now })` con `run(): Promise<SyncStatus>` (non lancia mai; un solo giro alla volta), `status: SyncStatus`, `SyncStatus = { ultimoOk:number|null, errore:null|{code, msg}, inCorso:boolean, richiesteNuove:number }`. `run()` fa: costruisce lo specchio; scrive solo i documenti cambiati rispetto all'ultimo specchio inviato (hash in memoria, ripartenza = invio completo); cancella dallo specchio i documenti spariti; legge `richieste`, per ognuna chiama `g.linkMember` (idempotente) e poi cancella la richiesta; in caso di `CloudError` registra `errore`, **non** ritenta in ciclo (il chiamante usa un timer ≥ 60 s e l'evento `online`).
- [ ] **Step 1: test** `tests/sync.test.mjs` con `MemCloud` e `Gestionale` su `MemDb`: (a) dopo `run()` i punti del membro nel cloud = punti locali; (b) secondo `run()` senza cambi non fa nessuna scrittura (contare le `set`); (c) con `MemCloud.failWith(new CloudError("rete"))`, `run()` risolve con `errore.code==="rete"` e `g.redeemVoucher` continua a funzionare e **termina entro 100 ms** (la rete che pende non lo rallenta: simulare con cloud che non risolve mai e `timeoutMs` grande); (d) dopo il ritorno della rete lo specchio si allinea senza duplicati; (e) due `run()` simultanei → una sola esecuzione; (f) una `richiesta` per un buono già agganciato non cambia l'aggancio esistente.
- [ ] **Step 2–4:** FAIL → implementare → PASS.
- [ ] **Step 5:** commit "motore di sincronizzazione che non blocca il lavoro".

### Task 4: Clienti iscritti nel gestionale

**Files:** Modify `src/core.js`; Test `tests/iscritti.test.mjs`

**Interfaces:**
- Produces su `Gestionale`: `linkMember({ uid:string, nome:string, email:string, consensoOfferte:boolean, voucherKey:string }): Promise<string>` (permesso `base`; trova il buono con `voucherKey`, usa `customerId` del buono, imposta sul cliente `uid`, `email`, `consensoOfferte`, `iscritto:<ts>`; se il cliente ha già un `uid` diverso → `AppError("Buono già collegato a un altro conto")`; idempotente per lo stesso `uid`; registra nel log `iscritto_collegato`; **non** modifica punti); `forgetMember(customerId): Promise<void>` (permesso `admin`; azzera `uid,email,consensoOfferte,iscritto`, log `iscritto_rimosso`); `memberCloudEntries(): Array<{uid, customerId}>`. Impostazioni predefinite aggiunte: `cloud: { projectId:"", apiKey:"", email:"", password:"" }`, `testoInvito: "Diventa nostro cliente: inquadra il QR e iscriviti, vedrai punti e premi sul telefono."`. `exportBackup`/`snapshotData` rimuovono `settings.cloud.password` (e `cloud.email`).
- [ ] **Step 1: test** `tests/iscritti.test.mjs`: (a) `linkMember` imposta i campi e il saldo non cambia; (b) secondo uid sullo stesso cliente → errore; (c) stesso uid due volte → ok senza duplicare il log; (d) `forgetMember` svuota i campi personali ma `ledger` conserva le righe (anonime: nessuna email); (e) `exportBackup()` serializzato **non contiene** la password cloud impostata; (f) due `linkMember` concorrenti su due istanze (stessi dati, `StaleError`) non producono due uid diversi.
- [ ] **Step 2–4:** FAIL → implementare con `#tx` esistente (nessuna modifica a `#tx`/`commit`) → PASS; poi `node --test tests/*.test.mjs` → tutti PASS (nessuna regressione, schema senza migrazione: i clienti sono documenti liberi).
- [ ] **Step 5:** commit "clienti iscritti: aggancio e cancellazione, segreti fuori dai backup".

### Task 5: QR del buono diventa un link; invito sul tagliandino

**Files:** Modify `src/app.js`, `sw.js`; Test `tests/qr-link.mjs` (browser) e aggiornare `tests/scan.mjs`

**Interfaces:**
- Produces in `src/app.js`: `voucherUrl(codice: string): string` → `https://tigrener.github.io/nd-gestionale/c/#b=<codice>` (base presa da `location.origin + path` se non è localhost, con `c/#b=`); `parseVoucherCode(text: string): string` → estrae il codice sia da un URL con `#b=` sia da un codice nudo (vecchi buoni già stampati continuano a funzionare).
- [ ] **Step 1: test** `tests/qr-link.mjs` (stile di `tests/scan.mjs`): emette un buono, verifica che `qrSvg` contenga il link (decodificare il PNG con jsQR come nel test scan) e che la finta fotocamera → scansione → "24.000 punti" come prima; verifica che inserendo a mano il vecchio codice nudo e il link intero dia lo stesso risultato; verifica sul tagliandino la presenza del `testoInvito` e **assenza** di `fish|omaggio|euro|€`.
- [ ] **Step 2:** `node scripts/server.mjs` in un terminale, `node tests/qr-link.mjs` → FAIL.
- [ ] **Step 3:** Usare `parseVoucherCode` in scansione e in "Scrivi il codice"; `qrSvg(voucherUrl(v.codice))` in `vBuono` e tagliandino; il codice leggibile sotto il QR resta quello nudo. In `sw.js` far passare **senza cache e senza fallback** ogni URL con percorso che inizia per `/nd-gestionale/c/` (o `/c/` in locale).
- [ ] **Step 4:** `tests/qr-link.mjs`, `tests/scan.mjs`, `tests/offline.mjs` in Chrome e con `BROWSER=webkit` → PASS (la prova offline verifica anche che `/c/` offline NON mostri il gestionale).
- [ ] **Step 5:** commit "QR del buono come link, invito sul tagliandino, sw ignora /c/".

### Task 6: Pagina cliente

**Files:** Create `c/index.html`, `c/cliente.js`, `c/stile.css`, `c/config.js`; Test `tests/cliente.mjs` (browser, con `fetch` intercettato da Playwright e un Firestore/Auth finto in processo)

**Interfaces:**
- `c/config.js` esporta `{ projectId, apiKey }` (valori reali inseriti dopo la guida del Task 8; nel repo segnaposto `"DA-COMPILARE"`).
- `c/cliente.js` flussi (viste a stato, un solo file, nessuna dipendenza): **A. buono** (legge `#b=`, calcola `voucherKey`, `GET buoni/{key}` senza login: mostra "Il tuo buono vale X punti" + stato in italiano chiaro); **B. iscrizione** (nome, email, spunta "Accetto di creare il mio conto" obbligatoria, spunta "Voglio ricevere offerte via email" facoltativa non preselezionata, link all'informativa; `accounts:sendOobCode` con `EMAIL_SIGNIN`; ricorda email e buono in `localStorage`); **C. rientro dal link** (`accounts:signInWithEmailLink`; se manca l'email salvata la chiede; poi scrive `profili/{uid}` e `richieste/{key}` con `{uid, ts}`); **D. conto** (legge `membri/{uid}`, `catalogo`; mostra punti, buoni con stato, catalogo con "disponibile/ultimi pezzi/esaurito", "Aggiornato alle HH:MM del GG/MM"; pulsante "Esci" e "Cancella il mio conto" che elimina `profili/{uid}` e invia richiesta di cancellazione).
- [ ] **Step 1: test** `tests/cliente.mjs`: (a) apertura con `#b=ND-XXXX` di buono valido mostra i punti e nessun testo `fish|omaggio|euro|€`; (b) buono utilizzato → "già utilizzato", non "valido"; (c) iscrizione senza spunta del consenso conto non invia nulla; (d) consenso offerte non preselezionato e salvato `false` se non spuntato; (e) rientro dal link su browser senza email salvata → chiede l'email; (f) con Firestore finto che risponde 429 → messaggio "Servizio momentaneamente non disponibile, riprova più tardi" e nessuna schermata vuota; (g) offline (`context.setOffline`) → messaggio chiaro; (h) pagina leggibile a 360 px senza scorrimento orizzontale e con `axe-core` senza errori critici/seri.
- [ ] **Step 2–4:** FAIL → implementare (testi in italiano semplice, pulsanti ≥ 48 px) → PASS in Chrome e WebKit.
- [ ] **Step 5:** commit "pagina cliente: buono, iscrizione, conto".

### Task 7: Schermata "Clienti online" sull'iPad

**Files:** Modify `src/app.js`; Test `tests/online.mjs` (browser)

**Interfaces:**
- Consumes: `SyncEngine`, `CloudClient` (Task 2–3).
- Produces: voce in home "🌐 Clienti online" (permesso `admin`): impostazioni cloud (`projectId`, `apiKey`, `email`, `password`; la password si mostra come punti), pulsante "Collega e prova" (esegue `cloud.signIn()` e mostra esito semplice), "Sincronizza ora", stato ("Aggiornato alle HH:MM" / "Non collegato: il gestionale funziona lo stesso"), elenco iscritti con "Rimuovi iscritto" (usa `forgetMember`, con `ask()` di conferma). Timer di sincronizzazione ogni 120 s e all'evento `online`, avviato solo se il cloud è configurato; nessun avviso rosso fuori dalla schermata, tranne piccola nota in home se l'ultimo invio riuscito è più vecchio di 1 giorno. Aggiornare la guida in-app (sezione "Clienti online").
- [ ] **Step 1: test** `tests/online.mjs` con `fetch` intercettato: (a) senza configurazione la home non mostra errori e scansione/convalida funzionano; (b) configurazione errata → messaggio "Non riesco a collegarmi: controlla i dati" e nessun blocco; (c) con cloud finto raggiungibile, dopo "Sincronizza ora" compare "Aggiornato alle"; (d) la password cloud **non** compare in `exportBackup` né nel file scaricato da "Backup".
- [ ] **Step 2–4:** FAIL → implementare → PASS (Chrome e WebKit).
- [ ] **Step 5:** commit "schermata clienti online e sincronizzazione automatica".

### Task 8: Regole di sicurezza e guida Firebase

**Files:** Create `firebase/firestore.rules`, `firebase/README.md`, `docs/FIDELIZZAZIONE.md`; Test `tests/regole.test.mjs`

**Interfaces:** regole con segnaposto `__OPERATORE_UID__`. Per collezione: `buoni/{key}`: `get` per tutti, **niente `list`**, scrive solo operatore; `membri/{uid}`: legge solo `request.auth.uid == uid`, scrive solo operatore; `catalogo/{id}`: legge chi è autenticato, scrive solo operatore; `profili/{uid}`: legge/scrive/cancella solo `uid` proprietario, solo campi `nome,email,consensoConto,consensoOfferte,ts`, `consensoConto == true` alla creazione; `richieste/{key}`: l'utente autenticato può solo `create` con `uid == request.auth.uid` se il documento non esiste, mai `update`; legge/cancella solo operatore.
- [ ] **Step 1: test** `tests/regole.test.mjs`: provare prima se l'emulatore Firestore è installabile (`npx -y firebase-tools@latest emulators:exec --only firestore` richiede Java e download da `storage.googleapis.com`); **se riesce**, test con `@firebase/rules-unit-testing` (installare solo come devDependency): il cliente non può scrivere `membri`, `buoni`, `catalogo`; non può leggere `membri/altro`; non può fare `list` su `buoni`; non può aggiornare una `richiesta`; può creare il proprio `profilo`; l'operatore può tutto. **Se non riesce** (rete/Java): scrivere un test che legge `firestore.rules` e verifica con espressioni regolari le stesse clausole, e inserire in `docs/FIDELIZZAZIONE.md` una prova manuale da eseguire sul progetto Firebase di prova (con esito atteso per ogni azione). Dichiarare nel risultato quale delle due strade è stata usata.
- [ ] **Step 2–4:** FAIL → scrivere le regole → PASS.
- [ ] **Step 5:** `docs/FIDELIZZAZIONE.md` in italiano semplicissimo, un passo per volta, con cosa premere nella console Firebase: creare il progetto "nd-fidelizzazione" (Spark), attivare Authentication → accesso con link via email, creare Firestore (modalità produzione, regione `eur3`), creare l'utente operatore (email/password) e copiarne l'UID nelle regole, incollare le regole, aggiungere il dominio `tigrener.github.io` ai domini autorizzati, copiare `projectId` e `apiKey` in `c/config.js`, inserire email/password operatore solo sull'iPad. Elencare cosa ripetere se Riccardo cambia computer.
- [ ] **Step 6:** commit "regole firestore e guida passo-passo".

### Task 9: Controlli di progetto e chiusura

**Files:** Modify `scripts/audit.mjs`, `scripts/run-all.mjs`, `docs/STATO.md`, `CLAUDE.md`

- [ ] **Step 1:** estendere `scripts/audit.mjs`: (a) la cartella `c/` e `src/mirror.js` non contengono `fish|omaggio|euro|€|spesaCliente|euroPerFish`; (b) `apiKey` ammessa solo in `c/config.js`; (c) nessuna `password` valorizzata né indirizzo email personale nel repository; (d) `firebase/firestore.rules` non contiene scritture aperte (`allow write: if true`). Test in `tests/audit.test.mjs` che dimostri che ciascun controllo **fallisce** con un file di prova contaminato.
- [ ] **Step 2:** aggiungere i nuovi test browser a `scripts/run-all.mjs`; aggiornare `docs/STATO.md` (cosa è fatto/provato, cosa NO: prova con progetto Firebase vero, telefono vero, iPad vero) e `CLAUDE.md` (regole su `c/` e cloud).
- [ ] **Step 3:** `node scripts/run-all.mjs` → tutto verde (ESLint, audit, unit, browser Chrome + WebKit, migrazione storica). Se qualcosa fallisce: correggere, non saltare.
- [ ] **Step 4:** `node scripts/release-check.mjs` → pronto. **Non pubblicare**: chiedere conferma a Riccardo.
- [ ] **Step 5:** commit "fidelizzazione fase 1: controlli e documentazione".

---

## Self-review
- **Copertura spec:** QR+invito (T5), iscrizione/consensi (T6), conto punti/buoni/catalogo (T1,T6), solo-lettura per clienti (T8), iPad autorità e offline (T3,T7), sincronizzazione (T3), niente euro/fish (T1,T6,T9), cancellazione dati (T4,T6,T7), lavoro dal computer (T8 guida, Global Constraints). Fasi 2 (coupon) e 3 (email) escluse di proposito: piani separati.
- **Da confermare con Riccardo prima di T6:** foto del catalogo nello specchio rinviate (fase 1 mostra nome, punti, disponibilità); informativa privacy da scrivere/verificare da un consulente prima del lancio reale.
- **Tipi coerenti:** `voucherKey`, `Cloud`, `CloudError.code`, `SyncStatus`, `linkMember` usati con gli stessi nomi in tutti i task.
