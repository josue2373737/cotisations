#!/usr/bin/env bash
# Exporte la base de coti dans un seul fichier SQL : les comptes de connexion, puis toutes les données.
# Usage : SUPABASE_DB_URL="postgresql://…" scripts/sauvegarder-base.sh coti.sql
# Il faut Docker. Les photos et pièces jointes se sauvegardent avec scripts/fichiers.mjs.
set -euo pipefail
sortie=${1:?Indiquez le fichier à écrire, par exemple coti.sql}
: "${SUPABASE_DB_URL:?SUPABASE_DB_URL est vide}"
exporter() {
  docker run --rm --network host -e SUPABASE_DB_URL postgres:17 \
    sh -c 'exec pg_dump "$SUPABASE_DB_URL" --no-owner "$@"' pg_dump "$@"
}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
# Les données d'abord, les comptes ensuite : un accès créé entre les deux ne manquera jamais.
exporter --schema=public > "$tmp/public.sql"
exporter --data-only --table=auth.users --table=auth.identities > "$tmp/comptes.sql"
grep -q 'COPY public.operations' "$tmp/public.sql" || { echo "Export incomplet : table des opérations absente." >&2; exit 1; }
grep -q 'COPY auth.users' "$tmp/comptes.sql" || { echo "Export incomplet : comptes absents." >&2; exit 1; }
cat "$tmp/comptes.sql" "$tmp/public.sql" > "$sortie"
