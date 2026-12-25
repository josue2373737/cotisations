-- coti · 0001 · Tables
-- À exécuter en premier dans l'éditeur SQL de Supabase.
-- Tous les montants sont des entiers en FCFA. Les dates sont stockées en UTC.

-- ---------------------------------------------------------------- Membres et comptes
create table public.membres (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid unique references auth.users (id) on delete set null,
  identifiant      text not null unique check (identifiant ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  nom_complet      text not null check (length(btrim(nom_complet)) between 2 and 120),
  telephone        text check (telephone is null or telephone ~ '^[0-9 +().-]{6,20}$'),
  roles            text[] not null default '{}'
                   check (roles <@ array['president','secretaire','censeur','commissaire','tresorier','conseiller']),
  actif            boolean not null default true,
  doit_changer_mdp boolean not null default true,
  adhesion         date not null default current_date,
  cree_le          timestamptz not null default now()
);
comment on table public.membres is 'Un membre de l''association. user_id = son compte de connexion.';

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
comment on table public.admins is 'Administrateurs techniques : gèrent les comptes, aucun droit financier.';

create table public.parametres (
  id                smallint primary key default 1 check (id = 1),
  nom_association   text not null default 'Association',
  cotisation_seance bigint not null default 0 check (cotisation_seance >= 0),
  mode_interet      text not null default 'unique' check (mode_interet in ('unique','mensuel','aucun')),
  taux_interet_pct  numeric(5,2) not null default 0 check (taux_interet_pct between 0 and 100),
  duree_max_mois    int not null default 12 check (duree_max_mois between 1 and 60),
  plafond_pret      bigint not null default 0 check (plafond_pret >= 0),  -- 0 = pas de plafond
  bareme_amendes    jsonb not null default '[]'::jsonb check (jsonb_typeof(bareme_amendes) = 'array'),
  modifie_le        timestamptz not null default now()
);
insert into public.parametres default values;

create table public.delegations (
  id           uuid primary key default gen_random_uuid(),
  role         text not null check (role in ('secretaire','censeur','commissaire','tresorier','conseiller')),
  titulaire_id uuid not null references public.membres (id),
  debut        date not null,
  fin          date not null,
  motif        text not null check (length(btrim(motif)) > 0),
  cree_par     uuid not null references public.membres (id),
  cree_le      timestamptz not null default now(),
  check (fin >= debut)
);

-- ---------------------------------------------------------------- Séances
create table public.seances (
  id          uuid primary key default gen_random_uuid(),
  date_seance date not null,
  heure       time,
  lieu        text,
  hote_id     uuid references public.membres (id),
  titre       text,
  statut      text not null default 'prevue' check (statut in ('prevue','tenue','annulee')),
  cree_le     timestamptz not null default now()
);
create index seances_date_idx on public.seances (date_seance desc);

create table public.presences (
  seance_id uuid not null references public.seances (id) on delete cascade,
  membre_id uuid not null references public.membres (id),
  statut    text not null check (statut in ('present','retard','absent','excuse')),
  primary key (seance_id, membre_id)
);

-- ---------------------------------------------------------------- Demandes (prêts, aides, secours, dépenses)
create table public.demandes (
  id            uuid primary key default gen_random_uuid(),
  membre_id     uuid references public.membres (id),           -- null pour une dépense de l'association
  type          text not null check (type in ('pret','aide','secours','depense')),
  montant       bigint not null check (montant > 0),
  motif         text not null check (length(btrim(motif)) > 0),
  duree_mois    int check (duree_mois is null or duree_mois between 1 and 60),
  statut        text not null default 'soumise'
                check (statut in ('soumise','validee','rejetee','refusee','annulee','accordee','soldee')),
  mode_interet  text,
  taux_applique numeric(5,2),
  interet_du    bigint not null default 0 check (interet_du >= 0),
  depose_par    uuid not null references public.membres (id),
  comm_par      uuid references public.membres (id),
  comm_le       timestamptz,
  comm_motif    text,
  tres_par      uuid references public.membres (id),
  tres_le       timestamptz,
  tres_motif    text,
  operation_id  bigint,
  cree_le       timestamptz not null default now(),
  check ((type = 'depense') = (membre_id is null)),
  check (type <> 'pret' or duree_mois is not null)
);
create index demandes_statut_idx on public.demandes (statut);
create index demandes_membre_idx on public.demandes (membre_id);

create table public.echeances (
  id            uuid primary key default gen_random_uuid(),
  demande_id    uuid not null references public.demandes (id) on delete cascade,
  numero        int not null check (numero >= 1),
  date_echeance date not null,
  montant_du    bigint not null check (montant_du > 0),
  unique (demande_id, numero)
);

-- ---------------------------------------------------------------- Amendes
create table public.amendes (
  id           uuid primary key default gen_random_uuid(),
  membre_id    uuid not null references public.membres (id),
  seance_id    uuid references public.seances (id),
  motif        text not null check (length(btrim(motif)) > 0),
  montant      bigint not null check (montant > 0),
  statut       text not null default 'signalee' check (statut in ('signalee','validee','rejetee','payee')),
  signale_par  uuid not null references public.membres (id),
  valide_par   uuid references public.membres (id),
  valide_le    timestamptz,
  operation_id bigint,
  cree_le      timestamptz not null default now()
);

-- ---------------------------------------------------------------- Journal des opérations (ajout seul)
create table public.operations (
  id         bigint generated always as identity primary key,
  membre_id  uuid references public.membres (id),
  type       text not null check (type in ('cotisation','remboursement','amende','recette',
                                           'pret','aide','secours','depense','cagnotte','annulation')),
  sens       smallint not null check (sens in (1, -1)),
  montant    bigint not null check (montant > 0),
  seance_id  uuid references public.seances (id),
  demande_id uuid references public.demandes (id),
  amende_id  uuid references public.amendes (id),
  annule_id  bigint unique references public.operations (id),
  motif      text,
  saisi_par  uuid not null references public.membres (id),
  cree_le    timestamptz not null default now(),
  check (type <> 'annulation' or (annule_id is not null and length(btrim(coalesce(motif,''))) > 0)),
  check (type = 'annulation' or annule_id is null)
);
create index operations_membre_idx on public.operations (membre_id);
create index operations_demande_idx on public.operations (demande_id);
create index operations_date_idx on public.operations (cree_le desc);

alter table public.demandes add constraint demandes_operation_fk foreign key (operation_id) references public.operations (id);
alter table public.amendes  add constraint amendes_operation_fk  foreign key (operation_id) references public.operations (id);

-- ---------------------------------------------------------------- Tour de tontine
create table public.tours (
  id               uuid primary key default gen_random_uuid(),
  cycle            int not null default 1 check (cycle >= 1),
  ordre            int not null check (ordre >= 1),
  membre_id        uuid not null references public.membres (id),
  seance_id        uuid references public.seances (id),
  montant_cagnotte bigint check (montant_cagnotte is null or montant_cagnotte > 0),
  operation_id     bigint references public.operations (id),
  cree_le          timestamptz not null default now(),
  unique (cycle, ordre),
  unique (cycle, membre_id)
);

-- ---------------------------------------------------------------- Vie de l'association
create table public.rapports (
  id        uuid primary key default gen_random_uuid(),
  type      text not null check (type in ('reunion','bureau')),
  seance_id uuid references public.seances (id),
  titre     text not null check (length(btrim(titre)) > 0),
  contenu   text not null default '',
  auteur_id uuid not null references public.membres (id),
  publie_le timestamptz not null default now()
);

create table public.pieces_jointes (
  id         uuid primary key default gen_random_uuid(),
  rapport_id uuid not null references public.rapports (id) on delete cascade,
  chemin     text not null unique,
  type_mime  text not null check (type_mime in ('image/jpeg','image/png','image/webp','application/pdf')),
  taille     int not null check (taille between 1 and 10485760)
);

create table public.annonces (
  id        uuid primary key default gen_random_uuid(),
  titre     text not null check (length(btrim(titre)) > 0),
  contenu   text not null default '',
  auteur_id uuid not null references public.membres (id),
  publie_le timestamptz not null default now()
);

create table public.souvenirs (
  id         uuid primary key default gen_random_uuid(),
  seance_id  uuid references public.seances (id) on delete set null,
  chemin     text not null unique,
  type_mime  text not null check (type_mime in ('image/jpeg','image/png','image/webp','video/mp4')),
  legende    text,
  ajoute_par uuid not null references public.membres (id),
  cree_le    timestamptz not null default now()
);

create table public.bilans (
  id          uuid primary key default gen_random_uuid(),
  mois        date not null unique check (extract(day from mois) = 1),
  chiffres    jsonb not null default '{}'::jsonb,
  commentaire text,
  statut      text not null default 'brouillon' check (statut in ('brouillon','valide')),
  prepare_par uuid references public.membres (id),
  valide_par  uuid references public.membres (id),
  valide_le   timestamptz
);

-- ---------------------------------------------------------------- Notifications
create table public.notifications (
  id              bigint generated always as identity primary key,
  destinataire_id uuid not null references public.membres (id) on delete cascade,
  evenement       text not null,
  titre           text not null,
  cible_type      text,
  cible_id        text,
  lu              boolean not null default false,
  cree_le         timestamptz not null default now()
);
create index notifications_dest_idx on public.notifications (destinataire_id, lu, cree_le desc);

create table public.abonnements_push (
  id        uuid primary key default gen_random_uuid(),
  membre_id uuid not null references public.membres (id) on delete cascade,
  endpoint  text not null unique,
  p256dh    text not null,
  auth      text not null,
  cree_le   timestamptz not null default now()
);

-- ---------------------------------------------------------------- Traçabilité et maintien
create table public.journal (
  id          bigint generated always as identity primary key,
  acteur_id   uuid,
  action      text not null,
  table_cible text not null,
  cible_id    text,
  details     jsonb,
  cree_le     timestamptz not null default now()
);
create index journal_date_idx on public.journal (cree_le desc);

create table public.heartbeat (
  id                smallint primary key default 1 check (id = 1),
  derniere_activite timestamptz not null default now()
);
insert into public.heartbeat default values;
