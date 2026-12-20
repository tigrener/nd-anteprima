# Strumenti di sviluppo e controllo (modalità autonoma)

Tutto gratuito. **Nessuno di questi strumenti fa parte dell'app pubblicata**: servono solo per sviluppare e controllare.

## Strumenti installati (verificati)
| Strumento | Cosa fa | Provenienza e licenza | Costo |
|---|---|---|---|
| ESLint 10 + @eslint/js + globals | controllo del codice | OpenJS Foundation / sindresorhus, MIT | 0 € |
| axe-core 4.14 | accessibilità (WCAG 2 A/AA) sulle schermate | Deque Systems, MPL-2.0 | 0 € |
| Playwright (già presente) | prove nel browser | Microsoft, Apache-2.0 | 0 € |
| WebKit 26.6 (motore di Safari) | prove "come Safari" | Playwright / Microsoft | 0 € |
Installati con `npm install --save-dev --ignore-scripts` (nessuno script automatico). Librerie dell'app, copiate nel progetto: jsQR (Apache-2.0), qrcode-generator (MIT).

### Installare di nuovo WebKit (sessione nuova)
Serve la rete verso `cdn.playwright.dev` e `playwright.download.prss.microsoft.com` (ambiente "Night and Day (gestionale e social)"), poi:
`npx playwright install webkit` e `npx playwright install-deps webkit`.

## Comandi
| Comando | Scopo |
|---|---|
| `node scripts/run-all.mjs [--veloce]` | tutte le prove (codice, audit, logica, Chrome, Safari) |
| `node scripts/audit.mjs` | audit statico del progetto |
| `node scripts/invariants.mjs backup.json` | coerenza di punti, buoni, magazzino (sola lettura) |
| `node scripts/backup-check.mjs [file]` | prova di backup e ripristino / controllo di un backup vero |
| `node scripts/release-check.mjs [--con-prove]` | pronto per il rilascio? (non pubblica) |
| `node tests/<nome>.mjs` (server su :8765) | prove nel browser · `BROWSER=webkit` = Safari |

## Prove nel browser
e2e (giro completo) · scan (QR con fotocamera simulata, solo Chrome) · catalogo · bozza · azioni · accessi · azzera · backup-e2e (finto Drive) · **schede** (due finestre) · **offline** (server spento davvero) · **migrazione** (aggiornamento dalla produzione senza perdere dati) · accessibilita (axe).

## Skill (`.claude/skills`)
audit-gestionale · test-offline · sicurezza-buoni · backup-check · inventario-check · release-sicura. Ognuna cita solo file e comandi che esistono (`tests/skill.test.mjs`).

## Cosa NON si può provare da qui
iPad vero (fotocamera, installazione sulla Home, memoria che resta), stampante termica, vero Google Drive, Android reale.

## Collegamenti non riusciti (da sistemare dal proprietario se utili)
- **Context7** (documentazione aggiornata delle librerie): collegamento da completare nelle impostazioni dei connettori di claude.ai (accesso personale) e sito non raggiungibile da questo ambiente.
- **GitHub (connettore MCP)**: bloccato dalla rete dell'ambiente; si usa `git` e `gh` normali, che funzionano.
