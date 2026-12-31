#!/usr/bin/env bash
# Vérifie que la base a tous les fichiers sql/ dont le site a besoin. Ne lit et n'écrit aucune donnée :
# on demande une opération impossible, sans être connecté, et on regarde seulement si la base connaît la fonction.
# À adapter quand un nouveau fichier sql/ devient nécessaire au site.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . "${1:-.env.production}"; set +a
reponse=$(curl -sS --retry 3 --max-time 30 -X POST "$VITE_SUPABASE_URL/rest/v1/rpc/saisir_operation" \
  -H "apikey: $VITE_SUPABASE_PUBLISHABLE_KEY" -H "Content-Type: application/json" \
  -d '{"p_membre":null,"p_type":"","p_montant":0,"p_date":"2000-01-01"}')
case "$reponse" in
  *'"42501"'*) echo "La base est à jour (0007 installé)." ;;
  *'"PGRST202"'*) echo "La base n'est pas à jour : exécutez sql/0007-corrections.sql dans l'éditeur SQL de Supabase." >&2; exit 1 ;;
  *) echo "Réponse inattendue de la base : $reponse" >&2; exit 1 ;;
esac
