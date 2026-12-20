# Backup automatico su Google Drive (gratis)

Serve **una volta sola**, da un computer o dall'iPad con Safari. Ci vogliono circa 10 minuti.
Dopo, ogni volta che l'iPad ha internet, i dati vengono copiati da soli in una cartella del tuo Drive
chiamata **"ND Gestionale - Backup"** (ne tiene le ultime 60).

> I nomi dei pulsanti di Google possono cambiare un po': se non trovi una voce, cerca quella più simile.

## 1. Crea lo script
1. Apri https://script.google.com con l'account Google dove vuoi i backup.
2. Premi **Nuovo progetto**.
3. Cancella tutto quello che c'è nel file e **incolla** il contenuto di `backend/backup.gs`.
4. In alto dai un nome al progetto, per esempio `ND Backup`, e premi **Salva**.

## 2. Scegli il codice segreto
1. Nell'app, vai in **Impostazioni → Backup automatico su Google Drive** e premi **🎲 Genera un codice**.
   Copia il codice che compare (24 caratteri). **Non mandarlo a nessuno e non scriverlo in chat.**
2. Nello script: **Impostazioni progetto** (ingranaggio a sinistra) → in fondo **Proprietà script** → **Aggiungi proprietà**.
   - Proprietà: `BACKUP_TOKEN`
   - Valore: il codice che hai copiato
   - **Salva proprietà script**.

## 3. Pubblica lo script
1. In alto a destra: **Distribuisci → Nuova distribuzione**.
2. Tipo: **App web**.
3. *Esegui come*: **Me**. *Chi ha accesso*: **Chiunque**.
   (Va bene: senza il codice segreto non si può scrivere nulla. Il codice sta solo nello script e sull'iPad.)
4. **Distribuisci** → Google chiede i permessi: **Autorizza** (se compare "app non verificata": *Avanzate → Vai a ND Backup*).
5. Copia l'**URL dell'app web** (finisce con `/exec`).

## 4. Collega l'app
1. Nell'app: **Impostazioni → Backup automatico su Google Drive**.
2. Incolla l'URL e il codice → **Salva e prova il collegamento**.
3. Deve comparire **"Collegamento riuscito ✅"** e subito dopo il primo backup. Controlla che nel Drive ci sia la cartella e il file.

## Come funziona dopo
- Ogni modifica → dopo qualche secondo (se c'è internet) parte il backup. Senza internet resta "in attesa" e parte quando torna.
- In home vedi **"Ultimo backup al sicuro"** (verde). Se passa più di un giorno senza backup, compare un avviso **rosso**.
- Le copie dentro l'iPad (ultime 30) servono per tornare indietro dopo un errore, ma **non** proteggono se l'iPad si rompe.

## Ripristinare
- **Da file**: Impostazioni → *Ripristina da file* → scegli il file `backup-nd-….json` (scaricalo dal Drive).
- **Da una copia sull'iPad**: Impostazioni → *Copie automatiche* → *Ripristina*.
- Prima di ripristinare, l'app scarica una copia di sicurezza dei dati di adesso.

## Se cambi iPad
Installa l'app sul nuovo iPad e, nella schermata di benvenuto, tocca **♻️ Ho già un backup: ripristina** e scegli l'ultimo file del Drive. Poi entri con il PIN di prima (non serve creare un nuovo amministratore).

## Cose da sapere (onestà)
- Il backup contiene nomi e telefoni dei clienti: sta nel **tuo** Drive privato. Non condividere la cartella.
- I PIN non sono nel backup in chiaro (solo una versione cifrata irreversibile).
- Se dimentichi il codice segreto basta rifare i passi 2 e 4 con un codice nuovo.
- Questa procedura è stata provata con un finto servizio locale che si comporta come lo script; **la prova con il vero Google Drive va fatta da te** al primo collegamento.
