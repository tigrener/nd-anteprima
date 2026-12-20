// Numero in lettere, italiano (es. 124950 → "centoventiquattromilanovecentocinquanta")
const U = ["zero", "uno", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci", "undici", "dodici", "tredici", "quattordici", "quindici", "sedici", "diciassette", "diciotto", "diciannove"];
const D = ["", "", "venti", "trenta", "quaranta", "cinquanta", "sessanta", "settanta", "ottanta", "novanta"];
function sotto1000(n) {
  let s = "";
  const c = Math.floor(n / 100), r = n % 100;
  if (c) s += (c === 1 ? "cento" : U[c] + "cento");
  if (r === 0) return s;
  if (r < 20) { if (c && r === 8) return s.replace(/o$/, "") + U[r]; return s + U[r]; } // cento+otto → centotto
  const d = Math.floor(r / 10), u = r % 10;
  let dd = D[d]; if (u === 1 || u === 8) dd = dd.slice(0, -1); // ventuno, ventotto
  if (c && !u) return s + dd;
  return s + dd + (u ? (u === 3 ? "tré" : U[u]) : "");
}
export function inLettere(n) {
  n = Math.trunc(Number(n)); if (!Number.isFinite(n) || n < 0) return "";
  if (n === 0) return "zero";
  const parts = [];
  const mil = Math.floor(n / 1e6), migl = Math.floor((n % 1e6) / 1000), resto = n % 1000;
  if (mil) parts.push(mil === 1 ? "unmilione" : sotto1000(mil) + "milioni");
  if (migl) parts.push(migl === 1 ? "mille" : sotto1000(migl).replace(/uno$/, "un").replace(/tré$/, "tre") + "mila");
  if (resto) parts.push(sotto1000(resto));
  return parts.join(mil && !migl && !resto ? "" : "");
}
