# Valutazione degli strumenti di qualità (21/12/2026)

Regole: **0 € di costo**, nessuna dipendenza inutile, nessuna modifica all'architettura, niente duplicati. Ogni strumento è stato **provato sul progetto vero** prima di decidere.

## Decisioni

| Strumento | Verdetto | Perché |
|---|---|---|
| **Lighthouse** (Google) | ✅ **Integrato, senza dipendenza** | `node scripts/lighthouse.mjs` (usa `npx` al bisogno, non entra in package.json). Misura prestazioni, accessibilità, buone pratiche. Ha trovato 5 problemi veri, corretti: icona mancante (errore 404 in console), assenza del blocco `<main>`, nessuna descrizione, catena di caricamento dei moduli (ora precaricati). Prima → dopo (gestionale): prestazioni 86→90, accessibilità 98→100, buone pratiche 96→100, SEO 90→100. Pagina cliente: 100/100/100. Nota: Lighthouse 13 non ha più la categoria "PWA": l'installabilità è coperta dalle prove sull'iPad vero. |
| **OWASP — controlli** | ✅ **Integrati con strumenti già presenti** | Nuova sezione dell'audit: politica di sicurezza dei contenuti (CSP) obbligatoria, restrittiva e verificata a ogni controllo (A03/A05). Prova reale `tests/csp.mjs` su Chrome e Safari: le pagine funzionano usando solo indirizzi Firebase e Google; uno script iniettato e un sito estraneo vengono **bloccati**. Vedi `docs/SICUREZZA-OWASP.md`. |
| **OWASP ZAP** (scanner dinamico) | ⏭️ Non installato | Richiede Java/Docker (pesante) e su un sito statico di GitHub Pages segnala soprattutto le intestazioni HTTP che GitHub non permette di impostare. Valore basso rispetto al costo. Rivalutare solo se un giorno ci fosse un server nostro. |
| **eslint-plugin-security** | ❌ Provato e scartato | Eseguito sul codice: solo falsi allarmi ("Generic Object Injection" su array e regex numeriche). L'audit del progetto (testi sempre protetti da `esc()`, niente `eval`, CSP, permessi) è più preciso. |
| **npm audit** | ✅ Già a posto | 0 vulnerabilità; l'app non ha **nessuna dipendenza di esecuzione** (solo strumenti di sviluppo). |
| **Vitest** | ❌ Non adottato | Duplicherebbe `node:test` (175 prove di logica) e Playwright (prove nel browser), con in più una dipendenza. Nessun beneficio. |
| **Monitoraggio/diagnostica gratuita** | ✅ Fatto in locale, senza servizi esterni | Scheda **🩺 Diagnostica** in Impostazioni: versione dell'app, Internet, stato dei clienti online, ultimo backup, ultimi errori (restano solo sul dispositivo; provato che non esce nessuna richiesta). Per la quota di Firebase: il pannello gratuito "Utilizzo" della console. |
| Servizi esterni di errori (es. Sentry) o di controllo del sito (es. UptimeRobot) | ⏭️ Non attivati | Richiedono un account personale e mandano dati all'esterno (privacy). Si possono aggiungere più avanti se serve: in quel caso l'unico passaggio per il proprietario è creare l'account gratuito. |

## Come si usano
- `node scripts/run-all.mjs` — tutte le prove, comprese CSP e diagnostica.
- `node scripts/lighthouse.mjs` — qualità (soglie: prestazioni ≥ 80, accessibilità ≥ 95, buone pratiche ≥ 95).
- `node scripts/audit.mjs` — audit statico, con la nuova sezione CSP.
- `node scripts/regole.mjs` — regole di sicurezza con l'emulatore Firestore (56 controlli).
