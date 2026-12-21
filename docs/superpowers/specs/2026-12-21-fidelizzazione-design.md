# Fidelizzazione clienti – progetto (bozza per approvazione)

Stato: **APPROVATO da Riccardo il 2026-12-21** (pubblicazione in produzione sempre da confermare a parte).
Data: 2026-12-21

## 1. Obiettivo
Il cliente che ha un buono stampato può, da casa, scansionare il QR sul buono, iscriversi (nome + email) e avere un **conto sul telefono**: punti, storico buoni, catalogo premi, **coupon** (offerte). Il gestionale sull'iPad resta l'unica autorità: **i clienti non possono mai modificare punti, buoni o coupon**.

## 2. Principi non negoziabili
1. **Il lavoro in giostra non si ferma mai.** Scansione, punti, premi e coupon funzionano senza Internet, come oggi. La parte online è solo uno *specchio in sola lettura* + iscrizioni.
2. **Solo l'iPad scrive** punti/buoni/coupon-usati. Il cliente ha accesso in sola lettura ai propri dati (regole di sicurezza del database).
3. **Nessun euro, nessun prezzo, nessuna "fish/buono omaggio"** mai visibili al cliente. I coupon per il cliente si chiamano "coupon".
4. **Costo 0 €**: solo piani gratuiti, nessuna carta di credito. Se una quota finisce, il servizio online si ferma, il gestionale no.
5. **Privacy**: dati minimi (nome, email), due consensi separati (conto; offerte via email), link di disiscrizione in ogni email.
6. **Nessuna pubblicazione in produzione senza conferma esplicita di Riccardo.**

6b. **Si lavora sempre dal computer.** Ogni parte del progetto (codice, regole del database, pagine, impostazioni, procedure) deve poter essere letta, modificata, provata e pubblicata dal computer di Riccardo insieme a Claude Code, anche tra anni. Niente configurazioni nascoste solo su un telefono o solo a mano in una console: tutto ciò che si può va scritto nel repository e documentato (`docs/`), e ciò che richiede la console (es. Firebase) va descritto passo per passo in un file.
6c. **Punti e buoni si modificano solo dall'iPad.** Dai telefoni (iPhone di Riccardo o della sorella) NON ora: semplicità e sicurezza prima. Eventuale uso da telefono = estensione futura, opzionale, da valutare dopo la fase 3.

## 3. Scelte tecniche (da approvare)
- **Database online**: Firebase (piano Spark, gratis) – Firestore + Authentication con link via email (senza password; prova anche che l'email è del cliente).
- **Niente Cloud Functions** (richiedono piano a pagamento).
- **Scritture dall'iPad**: tramite un account "operatore" il cui segreto resta solo sul dispositivo; le regole Firestore permettono scrittura solo a quell'account e al cliente solo la propria iscrizione/consensi.
- **Pagina cliente**: pagina statica su GitHub Pages (stesso sito, percorso separato), leggera, senza dati sensibili nel codice.
- **Email di offerte**: Brevo (gratis, 300/giorno). Elenco iscritti consenzienti esportato dall'iPad; disiscrizioni riportate nel gestionale. Con pochi iscritti il limite non è un problema; se serve si inviano a gruppi.
- **QR sul buono** = link alla pagina cliente con codice buono (non contiene punti; i punti si leggono dal database dopo l'accesso).

## 4. Flussi
**Iscrizione (cliente, da casa):** scansiona QR del buono → pagina "Il tuo buono" → inserisce nome + email, spunta consenso conto (obbligatorio) e consenso offerte (facoltativo) → riceve email di conferma con link → conto attivo; il buono scansionato viene agganciato al suo conto.
**Conto (cliente):** punti, storico/stato buoni, catalogo (foto, nome, punti, "disponibile / ultimi pezzi / esaurito", senza numeri esatti né euro), coupon attivi con QR. Indicato "aggiornato alle ore …".
**Riscatto (solo iPad):** invariato, mai online.
**Coupon:** titolo, testo, date di validità, un uso per cliente. Cliente mostra QR → iPad scansiona → "coupon valido" → l'operatore dà il vantaggio a mano → iPad lo segna usato. L'iPad scarica i coupon attivi quando ha rete e li valida anche offline. Nessun calcolo di prezzi.
**Sincronizzazione:** l'iPad, quando online, aggiorna lo specchio (punti, buoni, catalogo, coupon usati) ed esegue la coda di aggiornamenti arretrati. Se offline, accumula e riprova.

## 5. Fasi
1. Pagina QR + iscrizione + conto (punti, buoni, catalogo) + sync iPad→online.
2. Coupon (creazione sull'iPad/admin, QR cliente, validazione e uso sull'iPad).
3. Email offerte (export per Brevo, gestione disiscrizioni).

## 6. Rischi e mitigazioni
- *Quota gratuita superata* → servizio online si ferma, gestionale no; pagina mostra messaggio; monitoraggio utilizzo.
- *Segreto operatore sull'iPad* → mai nel codice pubblico (repo è pubblico); inserito a mano, incluso nei backup solo se cifrato/escluso (da decidere in fase 1).
- *Cliente vede punti vecchi se iPad offline* → orario di aggiornamento visibile.
- *Dati personali* → informativa privacy e titolare del trattamento da compilare con i dati dell'attività; consigliata revisione di un consulente prima del lancio.
- *Cambio condizioni piano gratuito Firebase* → da riverificare prima di iniziare.

## 7. Decisioni prese da Riccardo e punti ancora aperti
- **Titolare del trattamento:** Night and Day Claudi, attività itinerante senza sede fissa. Nell'informativa si indica come zona/indirizzo di riferimento **Novara**. L'email è quella dei buoni (non scritta qui: repository pubblico).
- **Dati legali dell'informativa:** testo preparato da Claude nelle fasi di costruzione; resta da verificare con un consulente (nome o ragione sociale esatti, eventuale partita IVA). Da fare prima del lancio, non blocca lo sviluppo.
- **Coupon: si creano sia dall'iPad sia dal computer.** Riccardo vuole poter lavorare sempre dal computer (con Claude Code) e modificare tutto da lì. Conseguenza di progetto: i coupon vivono nello specchio online (non solo sull'iPad); un accesso "amministratore" (login con link via email, solo per Riccardo) permette di crearli/modificarli da qualunque dispositivo. L'iPad li scarica e li valida anche offline. **I punti restano scrivibili solo dall'iPad.**
- Verifica condizioni attuali Firebase Spark prima di iniziare.

## 8. Test previsti
Regole Firestore (il cliente non può scrivere punti/buoni), test iPad offline→online (coda), invarianti esistenti, nessun euro/fish nelle pagine cliente, audit segreti nel repo pubblico.

## 9. Fase 2 — Coupon (decisioni di progetto, 21/12/2026)
Approvato da Riccardo il modello: il cliente mostra un QR dal suo conto, l'iPad lo scansiona, "coupon valido", l'operatore dà il vantaggio a mano, l'iPad lo segna usato. Nessun prezzo, nessun calcolo.
- **Coupon** = `titolo`, `testo`, validità `da`/`a`, `attivo`. **Un uso per cliente.** Titolo e testo non possono contenere euro/prezzi (la pagina di gestione li rifiuta). I clienti li vedono con il nome "coupon", mai "buoni omaggio".
- **Chi li vede:** solo gli iscritti che hanno dato il consenso alle offerte (regola di sicurezza lo impone).
- **Dove stanno:** raccolta online `coupon/{id}` (definizioni). L'iPad le scarica quando ha rete e le tiene in una copia locale (store `settings`, record `coupons`): la validazione funziona **anche offline**.
- **Uso:** registrato prima sull'iPad (store `settings`, record `couponUsati`, controllo atomico "un uso per cliente", voce nello storico), poi inviato online in `usi/{couponId}_{uid}` così il cliente vede "Usato". Mai online al posto dell'iPad.
- **QR del cliente:** `…/c/#k=<couponId>.<uid>`. L'iPad controlla: coupon noto, attivo, nelle date, cliente iscritto con consenso offerte, non già usato. Se due persone hanno lo stesso QR (screenshot) l'iPad mostra il nome del cliente per verifica a vista.
- **Creazione/modifica:** pagina `c/admin.html`, apribile **dal computer e dall'iPad**, con email e password dell'operatore (le stesse dell'iPad). Niente nuovo sistema di accesso; i dati restano online e arrivano all'iPad da soli.
- **Regole**: `coupon` letto da iscritti con consenso offerte, scritto solo dall'operatore; `usi` letto dal cliente solo per sé (id con il suo uid), scritto solo dall'operatore.
- Fuori da fase 2: invio email di offerte (fase 3), foto sui coupon, coupon a tempo con ora.
