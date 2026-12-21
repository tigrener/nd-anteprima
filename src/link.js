// Il QR del buono è un link alla pagina cliente; il codice sta dopo il "#" (non viene mai inviato a un server).
export const voucherUrl = (codice, base) => `${new URL("c/", base).href}#b=${encodeURIComponent(String(codice))}`;
/** accetta sia il link intero sia il codice nudo (i buoni già stampati con il solo codice continuano a funzionare) */
export function parseVoucherCode(text) {
  const t = String(text || "").trim(); const m = t.match(/#b=([^&\s]+)/);
  if (!m) return t;
  try { return decodeURIComponent(m[1]); } catch { return m[1]; }
}

/** QR del coupon nel conto del cliente: apre la pagina cliente; l'iPad legge `couponId.uid` dopo il "#k=" */
export const couponUrl = (couponId, uid, base) => `${new URL("c/", base).href}#k=${encodeURIComponent(couponId)}.${encodeURIComponent(uid)}`;
export function parseCoupon(text) {
  const m = String(text || "").trim().match(/#k=([^.&\s]+)\.([^&\s]+)/); if (!m) return null;
  try { return { couponId: decodeURIComponent(m[1]), uid: decodeURIComponent(m[2]) }; } catch { return null; }
}
