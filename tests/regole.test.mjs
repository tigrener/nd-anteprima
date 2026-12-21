// Controllo veloce (senza emulatore) che le regole mantengano le promesse: il cliente non scrive punti/buoni/catalogo.
// La prova vera con l'emulatore è `node scripts/regole.mjs` (41 controlli).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const R = fs.readFileSync(new URL("../firebase/firestore.rules", import.meta.url), "utf8");
const blocco = (nome) => R.match(new RegExp(`match /${nome}/\\{[^}]+\\} \\{([\\s\\S]*?)\\n    \\}`))?.[1] || "";

test("nessuna scrittura aperta a tutti", () => { assert.doesNotMatch(R, /allow (write|create|update|delete)[^;]*:\s*if true/); assert.match(R, /match \/\{document=\*\*\} \{ allow read, write: if false; \}/); });
test("buoni, membri, catalogo: scrive solo l'operatore", () => { for (const c of ["buoni", "membri", "catalogo"]) { const b = blocco(c); assert.match(b, /allow write: if operatore\(\)/, c); assert.doesNotMatch(b, /allow (create|update|delete)/, c); } });
test("buoni: lettura singola per tutti, elenco solo operatore", () => { const b = blocco("buoni"); assert.match(b, /allow get: if true/); assert.match(b, /allow list: if operatore\(\)/); });
test("richieste: il cliente può solo creare, con profilo e consenso", () => { const b = blocco("richieste"); assert.match(b, /allow create:/); assert.doesNotMatch(b, /allow (update|write)/); assert.match(b, /exists\(\/databases\/\$\(database\)\/documents\/profili/); });
test("profilo: consenso al conto obbligatorio e solo i campi previsti", () => { assert.match(R, /consensoConto == true/); assert.match(R, /hasOnly\(\['nome', 'email', 'consensoConto', 'consensoOfferte', 'ts'\]\)/); });
test("l'UID dell'operatore è un segnaposto (nessun valore reale nel repository pubblico)", () => { assert.match(R, /__OPERATORE_UID__/); });

test("coupon e usi: scrive solo l'operatore; i coupon si leggono solo con il consenso alle offerte", () => {
  for (const c of ["coupon", "usi"]) { const b = blocco(c); assert.match(b, /allow write: if operatore\(\)/, c); assert.doesNotMatch(b, /allow (create|update|delete)/, c); }
  assert.match(blocco("coupon"), /consensoOfferte == true/); assert.match(blocco("usi"), /id\.matches\('\.\*_' \+ request\.auth\.uid\)/);
});
