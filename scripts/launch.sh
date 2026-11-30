#!/usr/bin/env bash
# Uruchamia CraftForge (wersja produkcyjna). Przebudowuje, jeśli kod jest nowszy niż ostatni build.
set -e
cd "$(dirname "$0")/.."
if [ ! -f dist/index.html ] || [ -n "$(find src public index.html -newer dist/index.html -print -quit)" ]; then
  npx vite build > /tmp/craftforge-build.log 2>&1 || { notify-send "CraftForge" "Błąd budowania – zobacz /tmp/craftforge-build.log" 2>/dev/null; exit 1; }
fi
exec npx electron . "$@"
