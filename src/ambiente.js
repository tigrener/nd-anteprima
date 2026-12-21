// Ambiente: produzione oppure ANTEPRIMA (la nuova grafica provata su un altro indirizzo dello stesso sito, senza toccare i dati veri).
// Su GitHub Pages l'indirizzo di produzione e quello di anteprima hanno lo STESSO "dominio" (tigrener.github.io): senza questa separazione
// condividerebbero archivio dati, copie e memoria del browser. In anteprima tutto riceve un prefisso e quindi resta separato.
export const ANTEPRIMA = (() => {
  const p = location.pathname;
  return p.startsWith("/anteprima/") || (location.hostname === "tigrener.github.io" && !p.startsWith("/nd-gestionale/"));
})();
export const NS = ANTEPRIMA ? "anteprima-" : "";
if (ANTEPRIMA) { // la memoria del browser (impostazioni, codici, credenziali) usa chiavi con il prefisso
  const P = Storage.prototype, get = P.getItem, set = P.setItem, del = P.removeItem;
  P.getItem = function (k) { return get.call(this, NS + k); }; P.setItem = function (k, v) { return set.call(this, NS + k, v); }; P.removeItem = function (k) { return del.call(this, NS + k); };
}
