---
name: release-sicura
description: Procedura per pubblicare una nuova versione del gestionale in produzione (GitHub Pages) senza rischi per i dati reali. Usala ogni volta che si parla di pubblicare, rilasciare, mettere online, fare il deploy, unire al ramo main o aggiornare l'app sull'iPad.
---
# Rilascio sicuro

**Pubblicare in produzione richiede SEMPRE la conferma esplicita del proprietario.** Un invio sul ramo `main` pubblica subito (GitHub Pages), gli altri rami no. Non fare mai `git push origin main` senza il via libera.

## Passi
1. Lavora su un ramo (`autonomo-dev` o simile), mai su `main`. Tutto salvato in commit.
2. **Copia di sicurezza della produzione**: un ramo `backup-…` che punta a `origin/main` (`git push origin <commit>:refs/heads/backup-<data>`). I tag non si caricano (il collegamento si interrompe): usa un ramo. Non cancellare mai un backup esistente.
3. **Aumenta la versione** della cache in `sw.js` (`const VERSIONE = "nd-gest-vNN"`).
4. `node scripts/run-all.mjs` (completo, con Safari) → **TUTTO A POSTO**. Se cambi `src/core.js` o `src/db.js`: `node tests/migrazione.mjs` è obbligatoria (aggiorna dalla versione in produzione senza perdere dati).
5. `node scripts/release-check.mjs --con-prove` → deve dire **PRONTO PER LA CONFERMA**. Non pubblica niente.
6. **Chiedi conferma al proprietario**, in italiano semplice: cosa cambia per lui, cosa è stato provato, cosa NO (iPad e stampante veri), come si torna indietro.
7. Solo dopo il via libera: `git checkout main && git merge --ff-only <ramo> && git push origin main`.
8. Verifica: `gh run list -R tigrener/nd-gestionale --limit 1` → success; se fallisce con "riprova più tardi", riprova una volta con un commit vuoto. L'indirizzo dell'app non è raggiungibile da questa sessione: la prova finale sull'iPad la fa il proprietario.

## Se qualcosa va storto (tornare indietro)
`git push --force-with-lease origin origin/backup-…:main` — anche questo richiede conferma del proprietario. I dati sull'iPad restano (stanno sul dispositivo): l'aggiornamento non li cancella, e il backup su Drive/file li protegge.

## Regole
- Mai includere segreti, backup o dati dei clienti nel repository (è pubblico).
- Mai modificare o cancellare dati reali durante i test.
- Il valore in euro e gli omaggi non compaiono nelle schermate rivolte ai clienti (l'audit lo verifica).
