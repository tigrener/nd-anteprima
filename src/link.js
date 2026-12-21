// Il QR del buono è un link alla pagina cliente; il codice sta dopo il "#" (non viene mai inviato a un server).
export const voucherUrl = (codice, base) => `${new URL("c/", base).href}#b=${encodeURIComponent(String(codice))}`;
/** accetta sia il link intero sia il codice nudo (i buoni già stampati con il solo codice continuano a funzionare) */
export function parseVoucherCode(text) {
  const t = String(text || "").trim(); const m = t.match(/#b=([^&\s]+)/);
  if (!m) return t;
  try { return decodeURIComponent(m[1]); } catch { return m[1]; }
}
