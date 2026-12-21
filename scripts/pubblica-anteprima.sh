#!/usr/bin/env bash
# Aggiorna il SITO DI ANTEPRIMA (https://tigrener.github.io/nd-anteprima/) con la versione del ramo attuale.
# NON tocca la produzione (tigrener/nd-gestionale). Nell'anteprima cambia solo il nome dell'icona/titolo ("ANTEPRIMA").
# Uso: bash scripts/pubblica-anteprima.sh      (serve il remoto "anteprima": git remote add anteprima https://github.com/tigrener/nd-anteprima)
set -euo pipefail
cd "$(dirname "$0")/.."
git remote get-url anteprima >/dev/null 2>&1 || { echo "Manca il remoto 'anteprima' (vedi l'intestazione dello script)."; exit 2; }
[ -z "$(git status --porcelain)" ] || { echo "Ci sono modifiche non salvate: fai prima il commit."; exit 2; }
RAMO=$(git branch --show-current); TMP="solo-anteprima-$$"
git checkout -q -b "$TMP"
python3 - <<'PY'
import json
m = json.load(open("manifest.json")); m["name"] = "ANTEPRIMA — Night and Day Claudi"; m["short_name"] = "ANTEPRIMA N&D"; json.dump(m, open("manifest.json", "w"), ensure_ascii=False)
h = open("index.html").read().replace("<title>Night and Day Claudi — Gestionale</title>", "<title>ANTEPRIMA — Night and Day Claudi</title>"); open("index.html", "w").write(h)
PY
git commit -qam "Solo anteprima: nome dell'icona ANTEPRIMA"
git push --force anteprima "$TMP":main
git checkout -q "$RAMO"; git branch -D "$TMP" -q
echo "Anteprima aggiornata: https://tigrener.github.io/nd-anteprima/ (la pubblicazione richiede circa 1 minuto)"
