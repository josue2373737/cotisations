#!/usr/bin/env bash
# Remet une sauvegarde dans un projet Supabase NEUF (jamais par-dessus une base qui contient déjà coti).
# Usage : SUPABASE_DB_URL="postgresql://…" scripts/restaurer-base.sh coti-AAAA-MM-JJ.sql.gz.gpg
# La phrase secrète est demandée au clavier (ou lue dans SAUVEGARDE_PHRASE). Il faut Docker et gpg.
set -euo pipefail
fichier=${1:?Indiquez la sauvegarde à remettre}
: "${SUPABASE_DB_URL:?SUPABASE_DB_URL est vide}"
ici=$(cd "$(dirname "$0")" && pwd)
base() {
  docker run --rm -i --network host -e SUPABASE_DB_URL postgres:17 \
    sh -c 'exec psql "$SUPABASE_DB_URL" -X -q -v ON_ERROR_STOP=1 "$@"' psql "$@"
}
lire() {
  if [ -n "${SAUVEGARDE_PHRASE:-}" ]; then
    gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 -d "$fichier" 3<<< "$SAUVEGARDE_PHRASE"
  else
    gpg --quiet -d "$fichier"
  fi | gunzip
}
if [ "$(base -At -c "select to_regclass('public.membres') is not null")" != "f" ]; then
  echo "Cette base contient déjà coti : rien n'a été touché. Créez un projet Supabase neuf." >&2
  exit 1
fi
# On déchiffre tout d'abord : une mauvaise phrase ou un fichier abîmé s'arrête ici, avant de toucher la base.
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
lire > "$tmp/coti.sql" || { echo "Sauvegarde illisible : phrase secrète fausse ou fichier abîmé. Rien n'a été touché." >&2; exit 1; }
{
  # Un projet neuf ouvre d'office chaque nouvelle table et fonction à tous : on ferme avant de remettre
  # les droits exacts de la sauvegarde.
  for objets in tables sequences functions; do
    echo "alter default privileges in schema public revoke all on $objets from anon, authenticated, service_role;"
  done
  sed -e '/^CREATE SCHEMA public;$/d' -e '/^COMMENT ON SCHEMA public /d' \
    -e '/^ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin /d' "$tmp/coti.sql"
  # psql garde le chemin de recherche vidé par la sauvegarde : on le remet pour le dernier fichier.
  echo "select set_config('search_path', 'public', false);"
  cat "$ici/../sql/0005-stockage.sql"
} | base --single-transaction > /dev/null
echo "Base remise : $(base -At -c "select count(*) || ' membres, ' || (select count(*) from public.operations) || ' opérations, ' || (select count(*) from auth.users) || ' comptes de connexion' from public.membres")."
