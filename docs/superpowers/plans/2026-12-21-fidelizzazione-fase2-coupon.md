# Fidelizzazione – Fase 2 (Coupon) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (inline). Steps use checkbox syntax.

**Goal:** Riccardo crea coupon (titolo, testo, date); gli iscritti con consenso li vedono nel conto con un QR; l'iPad li scansiona, li valida anche offline, li segna usati una sola volta per cliente.

**Architecture:** Definizioni online (`coupon/`), copia locale sull'iPad, uso registrato localmente (atomico) e poi mandato online (`usi/`). Gestione dei coupon in `c/admin.html` (computer o iPad) con le credenziali dell'operatore.

**Tech Stack:** come la fase 1 (JS senza dipendenze, Firestore REST, node:test, Playwright, emulatore Firestore).

**Spec:** `docs/superpowers/specs/2026-12-21-fidelizzazione-design.md` (sezione 9)

## Global Constraints
- Offline-first: validare e usare un coupon non richiede rete. Non toccare `#tx`/`commit`.
- Mai euro/prezzi/fish/omaggi sulla pagina cliente e nei coupon; i clienti vedono "coupon".
- I clienti non scrivono mai coupon né usi. Repository pubblico: nessun segreto/email.
- Nessun push su `main` senza conferma; lavorare su `coupon-fase2`.

## Review Focus
- Stesso coupon, due scansioni in due finestre: un solo uso.
- Coupon scaduto/non ancora valido/disattivato/sconosciuto: messaggi chiari, nessun uso.
- Cliente senza consenso offerte o non iscritto: rifiutato con spiegazione.
- iPad offline: validazione e uso funzionano, l'invio online riparte dopo.
- Cliente cancellato (forgetMember): i suoi usi restano senza dati personali.
- QR copiato (screenshot): l'iPad mostra il nome del cliente.

## Tasks
### Task 1: Logica coupon nel gestionale (`src/core.js`)
**Interfaces — Produces** su `Gestionale`: `setCoupons(list: Coupon[]): Promise<void>` (base; salva la copia locale in `settings` id `coupons`); `get coupons(): Coupon[]`; `checkCoupon(couponId: string, uid: string): {ok:boolean, motivo?:string, coupon?:Coupon, cliente?:string}`; `redeemCoupon(couponId, uid): Promise<{coupon, cliente}>` (base; atomico, AppError se non valido o già usato; log `coupon_usato`); `pendingCouponUses(): Array<{couponId,uid,ts}>`; `ackCouponUse(couponId, uid): Promise<void>`. `Coupon = {id, titolo, testo, da:number, a:number, attivo:boolean}`.
- [ ] Test in `tests/coupon.test.mjs`: valido; non iscritto; senza consenso offerte; scaduto (`a` passato); non ancora (`da` futuro); disattivato; sconosciuto; secondo uso → "già usato"; due istanze concorrenti → un solo uso; `forgetMember` non cancella l'uso; `pendingCouponUses`/`ack`.
- [ ] Implementare, eseguire, commit.

### Task 2: Link del QR coupon (`src/link.js`)
**Produces:** `couponUrl(couponId, uid, base): string` → `<base>c/#k=<couponId>.<uid>`; `parseCoupon(text): {couponId, uid}|null`. Test: round-trip, testo non coupon → null, vecchio voucher URL → null.

### Task 3: Sincronizzazione coupon (`src/sync.js`)
**Consumes:** Task 1. Il giro scarica `coupon` (`cloud.list`) e chiama `g.setCoupons` solo se cambiato; invia gli usi in sospeso a `usi/{couponId}_{uid}` `{uid, couponId, ts, nome}` e poi `ackCouponUse` (solo con utente entrato). Errori di rete non bloccano. Test con `MemCloud`.

### Task 4: Scansione e uso sull'iPad (`src/app.js`)
`onScan` riconosce `parseCoupon`; schermata risultato: valido (titolo, testo, nome cliente, pulsante "Segna come usato") o rifiuto con motivo. Test browser `tests/coupon-ipad.mjs` con QR finto/fotocamera finta (stile `scan.mjs`), Chrome e WebKit; verifica che il lavoro funzioni con servizio spento.

### Task 5: Pagina del cliente (`c/cliente.js`)
Sezione "I tuoi coupon": elenco attivi nelle date, QR (usa `src/vendor/qrcode.mjs`), "Usato" se `usi/{id}_{uid}` esiste; messaggio se non ha dato il consenso offerte; nessun euro. Test in `tests/cliente.mjs` (fake backend esteso), 360 px + axe.

### Task 6: Pagina di gestione (`c/admin.html`, `c/admin.js`)
Login operatore (email + password, sessione solo in memoria), elenco coupon con usi, crea/modifica/disattiva; rifiuta titolo/testo con `€`, `euro`, `prezzo`. Test browser con fake backend. Collegamento dall'iPad: pulsante "Gestisci coupon" in 🌐 Clienti online.

### Task 7: Regole e prove (`firebase/firestore.rules`, `firebase/prova-regole.mjs`)
Aggiungere `coupon` e `usi` come da spec; estendere l'emulatore (cliente con/senza consenso, usi altrui, scritture vietate). `node scripts/regole.mjs`.

### Task 8: Controlli e chiusura
Audit (coupon senza euro/omaggi nella pagina cliente e admin), `scripts/run-all.mjs` con le nuove prove, `docs/FIDELIZZAZIONE.md` (come ripubblicare le regole), `docs/STATO.md`. Nessuna pubblicazione senza conferma.
