# Règles du projet coti

coti gère l'argent d'une vraie association : la justesse des comptes et la confidentialité passent avant tout.
Les textes de l'application, les commentaires et les documents sont en français simple.

## Architecture

- TanStack Start (routes par fichiers) avec un `CotiShell` commun autour de l'`Outlet` racine, pour garder la même
  navigation partout. Le site est un Worker Cloudflare construit par Vite et Nitro (`vite.config.ts`, `wrangler.jsonc`).
- L'application exige une connexion (identifiant → `identifiant@<COTI_DOMAINE_COMPTES>`) et lit les rôles avec la
  fonction SQL `mes_droits()`. Sans `VITE_SUPABASE_URL`, elle affiche seulement un écran « à configurer ».
- Aucun chiffre inventé à l'écran : tout vient de la base. Une liste vide se dit, elle ne se remplit pas d'exemples.
- Les lectures et écritures passent par `src/lib/coti-donnees.ts`. Les droits d'affichage sont dans
  `src/lib/coti-acces.ts` ; ils doivent suivre ceux de la base (`sql/0002-droits.sql`), qui sont les seuls à protéger.
- La clé `SUPABASE_SERVICE_ROLE_KEY` ne sert que dans `src/lib/comptes.functions.ts`, côté serveur.

## Base de données

- C'est le projet Supabase du propriétaire. Le schéma est dans `sql/`, en fichiers numérotés exécutés à la main dans
  l'éditeur SQL. Ne jamais modifier un fichier déjà appliqué : en ajouter un nouveau, puis lancer `sql/assembler.sh`.
- L'argent ne s'écrit que par les fonctions SQL (`saisir_operation`, `decision_tresorier`…). `operations` et `journal`
  sont en ajout seul.
- Tout changement de droits ou de calcul s'accompagne d'un test dans `sql/tests/tests-droits-et-calculs.sql`.
  Ce script tourne aussi sur la vraie base : il ne doit rien supposer de son contenu et ne rien y laisser.

## Git et secrets

- Aucune valeur secrète dans le dépôt. Ne pas réécrire l'historique déjà publié de `main`.
- Avant de publier : `bunx tsc --noEmit`, `bun run lint`, `bun run test`, `bun run build`.
