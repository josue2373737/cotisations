# coti

Application de gestion d'une association ou d'une tontine : cotisations, prêts et aides, amendes, tour de tontine,
réunions, bilans. Les montants sont en FCFA. Elle s'utilise sur téléphone et sur ordinateur.

## Ce que fait l'application

| Rôle | Ce qu'il peut faire |
| --- | --- |
| Membre | Voir sa situation, demander un prêt, une aide ou un secours, lire les annonces, rapports et souvenirs |
| Secrétaire | Réunions, présences, rapports, annonces, souvenirs |
| Censeur | Présences, signaler les amendes |
| Commissaire aux comptes | Enregistrer et annuler les entrées d'argent, donner le premier avis sur les demandes, valider les amendes, préparer les bilans |
| Trésorier | Accorder les demandes déjà validées, remettre la cagnotte |
| Conseiller | Consulter les finances et les amendes |
| Président | Tout ce qui précède, plus les règles, la traçabilité et le remplacement d'un membre du bureau absent |
| Administrateur | Créer les fiches et les accès. Il ne voit aucun chiffre |

Personne ne décide de sa propre demande, et la même personne ne peut pas valider puis accorder. Ces règles sont
appliquées par la base de données, pas seulement par l'écran. Une opération enregistrée ne se modifie pas et ne s'efface
pas : une erreur se corrige par une annulation avec un motif.

## Travailler sur le code

Il faut [Bun](https://bun.sh).

```sh
bun install
cp .env.example .env   # y mettre SUPABASE_SERVICE_ROLE_KEY pour créer des accès
bun run dev            # http://localhost:8080
```

`.env.example` vise la vraie base de l'association. Pour essayer sans risque, mets-y l'adresse et les clés d'un autre
projet Supabase, installé avec `sql/setup-complet.sql`.

Avant de publier :

```sh
bunx tsc --noEmit && bun run lint && bun run test && bun run build
```

GitHub refait ces vérifications tout seul, avec en plus les tests de la base (`.github/workflows/verifications.yml`).

| Dossier | Contenu |
| --- | --- |
| `src/routes/` | Les adresses du site |
| `src/components/` | Les écrans (`sections/` : un fichier par rubrique) |
| `src/lib/` | Accès aux données, droits, calculs d'affichage, export Excel, comptes |
| `sql/` | La base : tables, droits, fonctions, tests. Installation dans [`sql/README.md`](sql/README.md) |
| `scripts/` | Sauvegarder et restaurer |

## Mettre en ligne sur Cloudflare

Le site est un Worker Cloudflare nommé `coti`.

**Automatique, à chaque changement sur `main`**

GitHub vérifie le code, puis la base, puis publie le site. Il suffit de deux secrets, à créer une seule fois dans GitHub →
**Settings → Secrets and variables → Actions → New repository secret** :

| Secret | Où le trouver |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare → **My Profile → API Tokens → Create Token**, modèle « Edit Cloudflare Workers » |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → **Project Settings → API Keys**, clé secrète |

Puis **Actions → Vérifications → Run workflow**. L'adresse du site s'affiche à la fin de la tâche. Le site n'est pas publié
si la base n'a pas encore le fichier `sql/` dont il a besoin.

**À la main, depuis ton ordinateur**

```sh
bunx wrangler login
bun run deploy
bunx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
```

L'adresse et la clé publique de Supabase sont déjà dans `.env.production` et `wrangler.jsonc` : elles ne sont pas secrètes.

**Ordre à respecter** quand un changement touche la base : d'abord le nouveau fichier `sql/` dans Supabase, ensuite le site.

## Sauvegardes

Chaque nuit, GitHub exporte la base et la chiffre. Il faut deux secrets et un dépôt **privé** :
voir [`sql/README.md`](sql/README.md#7-maintien-et-sauvegardes-github).
