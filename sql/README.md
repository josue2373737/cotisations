# Base de données de coti — installation

Ces scripts installent la base de l'application dans **ton propre projet Supabase**.
On les exécute à la main dans l'éditeur SQL de Supabase, comme pour Mahol.

| Fichier | Contenu |
| --- | --- |
| `0001-schema.sql` | Les tables : membres, séances, demandes, opérations, amendes, tours, rapports, bilans, notifications, journal |
| `0002-droits.sql` | Les droits par rôle (Row Level Security), le journal automatique, les tables qu'on ne peut pas réécrire |
| `0003-fonctions.sql` | Les fonctions de gestion : cotisations, circuit des demandes, remboursements, amendes, tour, bilans |
| `0004-vues.sql` | Les calculs : caisse, soldes des membres, retards, chiffres par mois |
| `0005-stockage.sql` | Les espaces de fichiers (pièces jointes, souvenirs) |
| `0006-search-path.sql` | Correctif de sécurité (chemin de recherche des fonctions) |
| `0007-corrections.sql` | Pas de double cotisation, montant figé par séance, vraie date des paiements, rappels de réunion |
| `setup-complet.sql` | Tous les fichiers réunis, pour tout installer en une fois (généré par `assembler.sh`) |
| `tests/tests-droits-et-calculs.sql` | 99 vérifications des droits et des calculs, qui ne laissent rien dans la base |

## Mettre à jour une base déjà installée

Exécute dans **SQL Editor**, dans l'ordre, seulement les fichiers que tu n'as pas encore passés. Si ta base s'arrête à
`0006`, colle `0007-corrections.sql` et exécute-le **avant** de mettre en ligne la nouvelle version du site.
N'exécute jamais `setup-complet.sql` sur une base déjà installée.

## 1. Créer le projet Supabase

1. Sur supabase.com, crée un **nouveau projet** pour coti, séparé de celui de Mahol (l'offre gratuite permet deux projets actifs).
2. **Authentication → Sign In / Providers** : désactive « Allow new users to sign up ». Seul l'administrateur crée les comptes.
3. **Authentication → Sign In / Providers → Email** : désactive « Confirm email » (aucune vraie boîte mail derrière les comptes).

## 2. Installer la base

Dans **SQL Editor**, colle tout `setup-complet.sql` et exécute-le une seule fois.

## 3. Créer ton compte administrateur

L'administrateur se connecte avec le même écran que les membres, en tapant son **adresse e-mail complète**
à la place de l'identifiant. (Les membres, eux, tapent un identifiant, qui devient l'adresse interne
`identifiant@membres.coti.app`.)

1. **Authentication → Users → Add user → Create new user** : ton adresse e-mail, un mot de passe solide,
   coche « Auto Confirm User ».
2. Dans SQL Editor :

   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = 'ton-adresse@exemple.com';
   ```

Tu te connecteras ensuite avec cette adresse e-mail. L'administrateur crée les fiches et les accès, mais ne voit
aucun chiffre financier.

## 4. Vérifier

Colle `tests/tests-droits-et-calculs.sql` dans SQL Editor et exécute-le. Le script se termine volontairement par
une « erreur » **RAPPORT** qui annule tout ce qu'il a créé. La première ligne doit dire `0 ECHEC sur 99 tests`.

## 5. Régler les paramètres de l'association

Le président se connecte et ouvre **Paramètres** : nom de l'association, cotisation par séance, intérêts, durée et plafond
des prêts, barème des amendes. Le commissaire enregistre ensuite l'argent déjà en caisse : **Finances → Autre entrée
d'argent**, type « Autre recette », commentaire « Solde de départ ».

## 6. Brancher le site

En local, copie `.env.example` en `.env`. En ligne, les valeurs publiques sont déjà dans le dépôt
(`.env.production` pour le navigateur, `wrangler.jsonc` pour le serveur) : sur Cloudflare, il n'y a
qu'**un seul secret** à ajouter, `SUPABASE_SERVICE_ROLE_KEY` (Worker « coti » → Settings → Variables and
Secrets → type Secret). Il n'apparaît jamais dans le code.

## 7. Maintien et sauvegardes (GitHub)

Deux tâches tournent toutes seules depuis GitHub (dossier `.github/workflows`) :

- **Maintien Supabase**, chaque jour à 6 h : empêche la mise en pause de l'offre gratuite et envoie les rappels de
  réunion la veille. Rien à régler.
- **Sauvegarde Supabase**, chaque nuit à 2 h : comptes de connexion et données, chiffrés, gardés 30 jours. Le dimanche,
  photos et pièces jointes, gardées 14 jours.

Pour activer la sauvegarde :

1. Rends le dépôt **privé** : GitHub → **Settings → General → Danger Zone → Change visibility**. Sur un dépôt public,
   n'importe qui pourrait télécharger la sauvegarde ; la tâche refuse donc de tourner.
2. **Settings → Secrets and variables → Actions → New repository secret** :

   | Secret | Valeur |
   | --- | --- |
   | `SUPABASE_DB_URL` | Supabase → **Connect** → « Session pooler », avec le mot de passe de la base |
   | `SAUVEGARDE_PHRASE` | Une longue phrase secrète. Note-la aussi ailleurs : sans elle, la sauvegarde est illisible |
   | `SUPABASE_SERVICE_ROLE_KEY` | Facultatif, pour sauvegarder aussi les photos et pièces jointes |

3. Onglet **Actions → Sauvegarde Supabase → Run workflow**, et vérifie que la tâche passe au vert.

GitHub suspend les tâches planifiées d'un dépôt resté 60 jours sans activité : il prévient par e-mail, et un bouton
les relance.

## 8. Restaurer

Une sauvegarde se remet dans un projet Supabase **neuf** (étape 1 seulement, sans installer la base). Il faut Docker, gpg
et Bun.

1. GitHub → **Actions → Sauvegarde Supabase** : ouvre la bonne nuit et télécharge `coti-AAAA-MM-JJ`, puis dézippe.
2. Remets la base (les membres gardent leurs identifiants et leurs mots de passe) :

   ```sh
   export SUPABASE_DB_URL='postgresql://…'   # Session pooler du NOUVEAU projet
   scripts/restaurer-base.sh coti-AAAA-MM-JJ.sql.gz.gpg
   ```

3. Remets les photos et pièces jointes :

   ```sh
   mkdir fichiers && gpg -d fichiers-AAAA-MM-JJ.tar.gpg | tar -x -C fichiers
   export SUPABASE_URL='https://….supabase.co' SUPABASE_SERVICE_ROLE_KEY='…'
   bun scripts/fichiers.mjs restaurer fichiers
   ```

4. Mets l'adresse et la clé publique du nouveau projet dans `.env.production`, `wrangler.jsonc` et
   `.github/workflows/maintien-supabase.yml`, et la nouvelle clé secrète dans Cloudflare.

## Règles importantes

- Les tables `operations` et `journal` sont en **ajout seul** : personne, même pas toi, ne peut modifier ou supprimer une
  ligne. Une erreur se corrige par une annulation (`annuler_operation`), avec un motif.
- Une sortie d'argent ne s'annule pas : l'argent rendu s'enregistre comme une entrée.
- Personne ne décide sur sa propre demande, et la personne qui valide au titre du commissaire ne peut pas accorder au titre
  du trésorier.
- Pour modifier la base plus tard, ajoute un nouveau fichier `0008-…sql` au lieu de changer les anciens, puis lance
  `sql/assembler.sh`.
