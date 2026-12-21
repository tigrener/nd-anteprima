# Night and Day Claudi — Scheda privacy per il consulente (bozza al 21/12/2026)

**Scopo.** Questo documento descrive, in modo tecnico ma semplice, **quali dati personali tratta il servizio "conto cliente"**, dove stanno, chi li vede e cosa fa il sistema oggi. Serve al consulente per verificare/firmare l'informativa e dire cosa manca. Non è una consulenza legale. Dove una cosa **non è ancora fatta** è scritto chiaramente (sezione 8).

## 1. Il servizio in 8 righe
- Attività: attrazione itinerante di giochi a premi ("Night and Day Claudi"), zona di riferimento **Novara**, nessuna sede fissa. Il personale lavora con un **iPad** (gestionale offline) in giostra.
- Il cliente riceve un **buono stampato** con un **QR**. Se vuole, lo inquadra con il telefono e **si iscrive da solo** (nome + email, nessuna password: riceve un link via email).
- L'iscritto vede sul telefono **i suoi punti, i suoi buoni, il catalogo premi e (se ha acconsentito alle offerte) i coupon**. Non può modificare punti o buoni: li scrive solo l'iPad.
- I premi si ritirano **sempre di persona**. Nessun pagamento online, nessun importo in euro mostrato al cliente.
- L'iscrizione è **facoltativa**: si può giocare e ritirare premi senza iscriversi.

## 2. Titolare e contatti
| Voce | Valore |
|---|---|
| Titolare del trattamento | **Night and Day Claudi** (nome commerciale dell'attività) |
| Zona di riferimento | Novara (attività itinerante, senza sede fissa) |
| Contatto privacy | l'indirizzo email stampato sui buoni (non riportato qui: il documento è nel repository pubblico) |
| DPO | non nominato (da confermare: probabilmente non obbligatorio) |

**Scelta del titolare:** non si pubblicano ragione sociale, partita IVA o sede. L'informativa deve rendere il titolare *identificabile e contattabile* (art. 13 GDPR): si ritiene sufficienti il nome dell'attività e l'email di contatto. **Da confermare dal consulente** (domanda 8).

## 3. Mappa dei dati personali
| Dato | Dove sta | Chi lo scrive | Finalità | Base giuridica proposta | Conservazione oggi |
|---|---|---|---|---|---|
| Email | Firebase Authentication; profilo; richiesta di aggancio; iPad | il cliente | accesso senza password, contatto per il conto | esecuzione della richiesta di iscrizione (art. 6.1.b) | fino alla cancellazione del conto |
| Nome (scritto dal cliente) | profilo; richiesta | il cliente | personalizzare il conto | 6.1.b | idem |
| Nome (scritto dal personale al banco) | iPad; copia online "membri" | il personale | riconoscere il cliente | interesse legittimo / 6.1.b | idem |
| Consenso al conto e alle offerte (sì/no + data) | profilo; iPad | il cliente | prova del consenso | obbligo di dimostrare il consenso (art. 7.1) | finché esiste il conto |
| Punti, buoni (stato, data), coupon usati | iPad; copia online (sola lettura) | l'iPad | servizio richiesto | 6.1.b | finché esiste il conto; storico anonimo dopo |
| Identificativo tecnico (uid) | Authentication; coupon usati; richieste | sistema | collegare il conto ai dati | 6.1.b | uid dei coupon usati resta pseudonimo dopo la cancellazione |
| Telefono e note (facoltativi) | **solo iPad** (mai online) | il personale | gestione al banco | interesse legittimo | finché il cliente è in archivio |
| Dati di accesso (data/ora) | Firebase Authentication, registri tecnici del fornitore | sistema | sicurezza | interesse legittimo | secondo il fornitore |
| Indirizzo IP dei visitatori della pagina | registri tecnici di GitHub Pages e Google | sistema | erogazione tecnica | interesse legittimo | secondo i fornitori |
Nessun dato di pagamento, posizione, minori identificati, categorie particolari. **Nessuna profilazione, nessuna decisione automatizzata, nessuna pubblicità.**

## 4. Soggetti e luoghi
| Soggetto | Ruolo | Cosa fa | Note per il consulente |
|---|---|---|---|
| **Google (Firebase: Authentication + Firestore)** | responsabile del trattamento | archivia conto, profili, email di accesso | database in **Europa (eur3)**; Authentication è un servizio globale di Google: verificare garanzie/trasferimenti (DPF, clausole contrattuali standard); accettazione dei termini del trattamento dati di Google/Firebase da parte del titolare |
| **GitHub (Pages)** | fornitore di hosting | serve le pagine (codice pubblico, nessun dato dei clienti) | il codice è un repository pubblico: **non contiene dati dei clienti** (controllato automaticamente a ogni verifica) |
| **Google Drive (backup dell'attività)** | responsabile | copia di sicurezza dell'archivio dell'iPad (include nome, telefono, note, email e consensi) nel Drive del titolare | cartella privata del titolare; valutare cifratura/accessi |
| Servizio email per le offerte (futuro, es. Brevo) | responsabile | invio delle email promozionali | **non ancora attivo**: servirà contratto di trattamento, doppio consenso, link di disiscrizione |
Nessuna vendita o cessione a terzi.

## 5. Consensi — testo esatto oggi
Nella pagina di iscrizione, prima del pulsante "Invia il link di conferma":
1. ☐ *"Accetto di creare il mio conto e che i miei dati (nome ed email) siano trattati come spiegato nell'informativa. (Obbligatorio)"* — link all'informativa.
2. ☐ *"Voglio ricevere via email offerte e coupon. (Facoltativo: puoi dire no e usare lo stesso il conto)"* — **non preselezionata**, separata dalla prima.
Il cliente può **cambiare idea in ogni momento** dal suo conto ("Non voglio più ricevere offerte" / "Attiva le offerte"); l'iPad lo viene a sapere entro 30 minuti. I coupon si vedono **solo con il consenso alle offerte attivo**.

## 6. Diritti degli interessati — come si esercitano oggi
- **Cancellazione:** dal conto ("Cancella il mio conto") in autonomia: si cancellano profilo, nome, email, consensi, **e ora anche l'utente dall'elenco di accesso** (correzione del 21/12/2026); l'iPad rimuove poi i dati del cliente; resta solo lo storico dei punti **senza dati personali**.
- **Cancellazione dall'iPad:** il titolare può rimuovere un iscritto (Clienti online → Rimuovi).
- **Accesso, rettifica, portabilità:** oggi **a richiesta via email**, in modo manuale (il titolare ha i dati sull'iPad e nella console).
- **Opposizione/ritiro del consenso:** dal conto o via email. **Reclamo** al Garante per la protezione dei dati personali.

## 7. Misure di sicurezza (fatte e provate)
Accesso con link via email (prova che l'email è del cliente, nessuna password da rubare); regole di sicurezza del database provate con emulatore (56 controlli: il cliente legge solo i propri dati e non può scrivere punti/buoni/coupon); PIN del personale con PBKDF2, blocco dopo 5 tentativi, ruoli; credenziali del servizio solo sul dispositivo e mai nei backup; politica di sicurezza dei contenuti (CSP) sulle pagine; nessun cookie di tracciamento (solo memoria tecnica del browser per tenere l'accesso); verifiche automatiche a ogni rilascio; copie di sicurezza. Dettagli: `docs/SICUREZZA-OWASP.md`, `docs/AUDIT-FINALE.md`.

## 8. Lacune e decisioni da prendere (onestà)
| # | Tema | Stato oggi | Proposta | Chi |
|---|---|---|---|---|
| 1 | **Periodo di conservazione** per conti inattivi | si conserva finché il cliente non cancella | decidere (es. cancellazione dopo 24 mesi senza uso) e farlo implementare (elenco "iscritti inattivi" sull'iPad) | consulente + sviluppo |
| 2 | **Minori**: nessuna verifica dell'età | l'iscrizione è libera | soglia 14 anni (consenso digitale in Italia): aggiungere dichiarazione "ho almeno 14 anni" e frase nell'informativa | consulente + sviluppo |
| 3 | **Prova del consenso**: si salva sì/no e la data dell'ultimo aggiornamento, non la versione del testo | parziale | salvare anche la versione dell'informativa accettata | sviluppo |
| 4 | **Accesso/portabilità** self-service | manuale | opzionale: pulsante "Scarica i miei dati" | sviluppo |
| 5 | **Rettifica** del nome dal conto | non c'è (si chiede via email) | opzionale | sviluppo |
| 6 | **Registro dei trattamenti** (art. 30) | non presente | compilare (bozza nella sezione 10) | consulente |
| 7 | **Contratti/termini** con Google (trattamento dati) e, in futuro, con il servizio email | da verificare che siano accettati | verificare | consulente/titolare |
| 8 | **Trasferimenti extra-UE** (servizi globali di Google) | da valutare | valutare garanzie e testo informativa | consulente |
| 9 | **Violazione dei dati (data breach)**: procedura | non scritta | procedura di 1 pagina (chi avvisa il Garante entro 72 ore) | consulente |
| 10 | **Email di offerte (fase 3)** | non attiva | prima di attivarla: doppio consenso, link di disiscrizione in ogni email, gestione dei ritiri | consulente + sviluppo |
| 11 | Backup su Drive contiene dati personali | collegamento non ancora fatto sull'iPad | cartella privata, accesso protetto da verifica in due passaggi | titolare |

## 9. Testo dell'informativa proposto
È in `c/privacy.html` (bozza). Riassunto dei punti coperti: titolare; dati trattati; finalità e base giuridica; consenso facoltativo per le offerte (separato, revocabile); destinatari (Google/Firebase come responsabile; nessuna vendita); archiviazione in Europa e servizi globali di Google; conservazione; diritti e come esercitarli (compresa la cancellazione autonoma); natura facoltativa del conferimento; età minima 14 anni; nessuna profilazione; memoria tecnica del browser (nessun tracciamento); reclamo al Garante.

## 10. Bozza del registro dei trattamenti (art. 30)
| Trattamento | Finalità | Interessati | Dati | Destinatari | Conservazione | Misure |
|---|---|---|---|---|---|---|
| Conto cliente e fidelizzazione | erogare punti, buoni, coupon sul telefono | clienti iscritti | nome, email, consensi, punti, buoni | Google (Firebase) | fino a cancellazione (da definire: inattività) | vedi sezione 7 |
| Offerte via email (futuro) | comunicazioni promozionali con consenso | iscritti consenzienti | email, nome | servizio di invio email | fino a ritiro del consenso | doppio consenso, disiscrizione |
| Gestione al banco | riconoscere il cliente, accumulare punti | clienti | nome, telefono (facoltativo), note, punti | nessuno (iPad; backup su Drive del titolare) | finché in archivio | PIN, backup protetto |

## 11. Domande per il consulente
1. L'informativa in `c/privacy.html` è sufficiente o va riscritta? Servono altre voci?
2. Quale periodo di conservazione per i conti inattivi?
3. Basta la dichiarazione dei 14 anni o serve altro per i minori?
4. Il registro dei trattamenti è dovuto? Può bastare la bozza della sezione 10?
5. Quali garanzie citare per i servizi globali di Google (trasferimenti)?
6. Per le email di offerte (fase 3), basta il consenso attuale o serve la conferma via email (doppio consenso)?
7. Serve una procedura scritta per le violazioni dei dati?
8. Per identificare il titolare bastano il nome commerciale "Night and Day Claudi" e l'email di contatto (senza ragione sociale, partita IVA o sede)? Un'attività itinerante deve indicare comunque un indirizzo?

## 12. Cosa serve prima di dare i QR ai clienti veri
☐ informativa verificata dal consulente (compresa l'identificazione del titolare) · ☐ decisioni sulla conservazione, sui minori e sulla prova del consenso (sezione 8) prese e implementate · ☐ registro compilato · ☐ procedura per le violazioni · ☐ backup del Drive in cartella privata con verifica in due passaggi.
