// Piccolo server statico per le prove: si comporta come GitHub Pages (ETag, "controlla sempre"). Uso: node scripts/server.mjs [porta]
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const mime = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg" };
export function avvia(port = 8765, dir = ROOT) {
  return new Promise((res, rej) => {
    const s = http.createServer((q, r) => { let f = path.join(dir, decodeURIComponent(q.url.split("?")[0]).replace(/^\/anteprima\//, "/")); /* /anteprima/ = stessi file, per provare la separazione */ if (f.endsWith("/")) f += "index.html";
      if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
      const b = fs.readFileSync(f), et = '"' + crypto.createHash("sha1").update(b).digest("hex") + '"';
      if (q.headers["if-none-match"] === et) { r.writeHead(304, { ETag: et, "Cache-Control": "no-cache" }); return r.end(); }
      r.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream", ETag: et, "Cache-Control": "no-cache" }); r.end(b); });
    s.on("error", rej); s.listen(port, () => res(s));
  });
}
if (process.argv[1] && process.argv[1].endsWith("server.mjs")) { const p = Number(process.argv[2] || 8765); await avvia(p); console.log("Server di prova su http://localhost:" + p); }
