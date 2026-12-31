#!/usr/bin/env bash
# Réunit les fichiers numérotés dans setup-complet.sql (installation d'une base neuve).
# Avec --verifier : ne change rien, échoue si setup-complet.sql n'est pas à jour.
set -euo pipefail
cd "$(dirname "$0")"
assembler() {
  echo "-- coti · Installation complète (tous les fichiers numérotés réunis). À coller en une fois dans"
  echo "-- l'éditeur SQL de Supabase, sur une base NEUVE. Généré par sql/assembler.sh : ne pas modifier ici."
  for f in 0*.sql; do echo; cat "$f"; done
}
if [ "${1:-}" = "--verifier" ]; then
  assembler | diff -q - setup-complet.sql > /dev/null || { echo "setup-complet.sql n'est pas à jour : lancez sql/assembler.sh"; exit 1; }
else
  assembler > setup-complet.sql
fi
