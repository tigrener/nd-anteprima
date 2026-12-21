// Rete di sicurezza all'avvio: se l'app non parte entro 6 secondi, mostra un messaggio chiaro (file a parte per poter vietare gli script scritti dentro la pagina).
setTimeout(function () { if (!window.__ndAvviata && !document.querySelector("#app h1")) document.getElementById("app").innerHTML = "<h1 style='padding:16px'>L'app non è partita</h1><p style='padding:0 16px;font-size:18px'>Chiudi le altre schede di Safari con questa app e ricarica la pagina. I dati non sono stati toccati.</p>"; }, 6000);
// Diagnostica locale: gli ultimi errori restano SOLO su questo dispositivo (nessun invio a servizi esterni); si vedono in Impostazioni → Diagnostica.
(function () {
  function nota(msg) { try { var l = JSON.parse(localStorage.getItem("nd_errori") || "[]"); l.push({ ts: Date.now(), msg: String(msg).slice(0, 200) }); localStorage.setItem("nd_errori", JSON.stringify(l.slice(-20))); } catch (e) { /* memoria piena o bloccata: pazienza */ } }
  window.addEventListener("error", function (e) { nota(e.message || "errore"); });
  window.addEventListener("unhandledrejection", function (e) { nota((e.reason && e.reason.message) || e.reason || "promessa rifiutata"); });
})();
