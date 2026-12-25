# Base de données de coti — installation

Ces scripts installent la base de l'application dans **ton propre projet Supabase** (pas Lovable Cloud).
On les exécute à la main dans l'éditeur SQL de Supabase, comme pour Mahol.

| Fichier | Contenu |
| --- | --- |
| `0001-schema.sql` | Les tables : membres, séances, demandes, opérations, amendes, tours, rapports, bilans, notifications, journal |
| `0002-droits.sql` | Les droits par rôle (Row Level Security), le journal automatique, les tables qu'on ne peut pas réécrire |
| `0003-fonctions.sql` | Les fonctions de gestion : cotisations, circuit des demandes, remboursements, amendes, tour, bilans |
| `0004-vues.sql` | Les calculs : caisse, soldes des membres, retards, chiffres par mois |
| `0005-stockage.sql` | Les espaces de fichiers (pièces jointes, souvenirs) |
| `0006-search-path.sql` | Correctif de sécurité (chemin de recherche des fonctions) |
| `setup-complet.sql` | Les six fichiers réunis, pour tout installer en une fois |
| `tests/tests-droits-et-calculs.sql` | 81 vérifications des droits et des calculs, qui ne laissent rien dans la base |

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
une « erreur » **RAPPORT** qui annule tout ce qu'il a créé. La première ligne doit dire `0 ECHEC sur 81 tests`.

## 5. Régler les paramètres de l'association

En attendant l'écran des paramètres, depuis SQL Editor (montants en FCFA) :

```sql
update public.parametres set
  nom_association   = 'Nom de l''association',
  cotisation_seance = 10000,      -- cotisation par séance
  mode_interet      = 'unique',   -- 'unique' (% du montant), 'mensuel' (% par mois) ou 'aucun'
  taux_interet_pct  = 10,
  duree_max_mois    = 12,
  plafond_pret      = 200000,     -- 0 = pas de plafond
  bareme_amendes    = '[{"motif":"Retard","montant":1000},{"motif":"Absence","montant":2000}]';
```

## 6. Brancher le site

En local, copie `.env.example` en `.env`. En ligne, les valeurs publiques sont déjà dans le dépôt
(`.env.production` pour le navigateur, `wrangler.jsonc` pour le serveur) : sur Cloudflare, il n'y a
qu'**un seul secret** à ajouter, `SUPABASE_SERVICE_ROLE_KEY` (Worker « coti » → Settings → Variables and
Secrets → type Secret). Il n'apparaît jamais dans le code.

## 7. Maintien et sauvegardes (GitHub)

Deux tâches tournent toutes seules depuis GitHub (dossier `.github/workflows`) :

- **Maintien Supabase**, chaque jour à 6 h : empêche la mise en pause de l'offre gratuite.
  Secrets : `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`.
- **Sauvegarde Supabase**, chaque nuit à 2 h : export complet chiffré, gardé 30 jours.
  Secrets : `SUPABASE_DB_URL` (chaîne « Session pooler » de Supabase → Connect) et `SAUVEGARDE_PHRASE`.

Après avoir ajouté les secrets, lance chaque tâche une fois à la main (onglet **Actions → Run workflow**) pour vérifier.
GitHub suspend les tâches planifiées d'un dépôt resté 60 jours sans commit : pense à faire un petit commit de temps en temps.

## Règles importantes

- Les tables `operations` et `journal` sont en **ajout seul** : personne, même pas toi, ne peut modifier ou supprimer une
  ligne. Une erreur se corrige par une annulation (`annuler_operation`), avec un motif.
- Une sortie d'argent ne s'annule pas : l'argent rendu s'enregistre comme une entrée.
- Personne ne décide sur sa propre demande, et la personne qui valide au titre du commissaire ne peut pas accorder au titre
  du trésorier.
- Pour modifier la base plus tard, ajoute un nouveau fichier `0006-…sql` au lieu de changer les anciens.
