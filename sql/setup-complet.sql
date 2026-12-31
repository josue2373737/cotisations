-- coti · Installation complète (tous les fichiers numérotés réunis). À coller en une fois dans
-- l'éditeur SQL de Supabase, sur une base NEUVE. Généré par sql/assembler.sh : ne pas modifier ici.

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

-- coti · 0002 · Droits d'accès, journal et protections
-- Les droits sont appliqués par la base elle-même (Row Level Security).
-- Aucune écriture directe n'est permise sur les tables financières : tout passe par les
-- fonctions de 0003, qui contrôlent le rôle et les règles de gestion.

-- ---------------------------------------------------------------- Fonctions d'aide
create or replace function public.moi() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.membres where user_id = auth.uid() and actif
$$;

create or replace function public.est_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

-- Rôles effectifs : ceux du membre + les délégations en cours (assurées par le président).
create or replace function public.mes_roles() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct r), '{}') from (
    select unnest(m.roles) r from public.membres m where m.user_id = auth.uid() and m.actif
    union
    select d.role from public.delegations d
      join public.membres m on m.id = d.titulaire_id
     where m.user_id = auth.uid() and m.actif and current_date between d.debut and d.fin
  ) t
$$;

-- Le président dispose de tous les droits du bureau (la séparation des tâches s'applique quand même).
create or replace function public.a_role(r text) returns boolean
language sql stable security definer set search_path = public as $$
  select r = any (public.mes_roles()) or 'president' = any (public.mes_roles())
$$;

create or replace function public.est_bureau() returns boolean
language sql stable security definer set search_path = public as $$
  select public.mes_roles() && array['president','secretaire','censeur','commissaire','tresorier']
$$;

create or replace function public.voit_finances() returns boolean
language sql stable security definer set search_path = public as $$
  select public.mes_roles() && array['president','commissaire','tresorier','conseiller']
$$;

-- ---------------------------------------------------------------- Tables en ajout seul
create or replace function public.interdire_modification() returns trigger
language plpgsql as $$
begin
  raise exception 'Les lignes de % ne peuvent être ni modifiées ni supprimées. Corrigez par une nouvelle ligne.', tg_table_name
    using errcode = 'P0001';
end $$;

create trigger operations_ajout_seul before update or delete on public.operations
  for each row execute function public.interdire_modification();
create trigger journal_ajout_seul before update or delete on public.journal
  for each row execute function public.interdire_modification();

create or replace function public.bilan_fige() returns trigger
language plpgsql as $$
begin
  if old.statut = 'valide' then
    raise exception 'Ce bilan est validé : il ne peut plus être modifié.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger bilans_figes before update or delete on public.bilans
  for each row execute function public.bilan_fige();

-- ---------------------------------------------------------------- Journal automatique
create or replace function public.journaliser() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  ligne jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  avant jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else null end;
  diff  jsonb;
begin
  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(k, ligne -> k), '{}') into diff
      from jsonb_object_keys(ligne) k where ligne -> k is distinct from avant -> k;
  else
    diff := ligne;
  end if;
  insert into public.journal (acteur_id, action, table_cible, cible_id, details)
  values (auth.uid(), lower(tg_op), tg_table_name, ligne ->> 'id', diff);
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['membres','admins','parametres','delegations','seances','demandes','amendes',
                           'operations','tours','rapports','annonces','bilans'] loop
    execute format('create trigger %I after insert or update or delete on public.%I
                    for each row execute function public.journaliser()', t || '_journal', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- Accès de base
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
grant select on all tables in schema public to authenticated;
revoke insert, update, delete on all tables in schema public from authenticated;

-- Écritures directes autorisées (toujours filtrées par les règles ci-dessous)
grant insert, update, delete on public.seances, public.presences, public.rapports, public.pieces_jointes,
  public.annonces, public.souvenirs, public.abonnements_push to authenticated;
grant update (lu) on public.notifications to authenticated;
grant update (nom_association, cotisation_seance, mode_interet, taux_interet_pct, duree_max_mois,
  plafond_pret, bareme_amendes) on public.parametres to authenticated;
revoke select on public.heartbeat from authenticated;

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- Règles de lecture et d'écriture
-- Les membres se connaissent : chacun voit la liste (nom, téléphone, rôle), jamais les finances des autres.
create policy membres_lecture on public.membres for select to authenticated
  using (user_id = auth.uid() or public.moi() is not null or public.est_admin());

create policy admins_lecture on public.admins for select to authenticated
  using (user_id = auth.uid());

create policy parametres_lecture on public.parametres for select to authenticated
  using (public.moi() is not null or public.est_admin());
create policy parametres_president on public.parametres for update to authenticated
  using (public.a_role('president')) with check (public.a_role('president'));

create policy delegations_lecture on public.delegations for select to authenticated
  using (public.est_bureau());

create policy seances_lecture on public.seances for select to authenticated
  using (public.moi() is not null);
create policy seances_ecriture on public.seances for all to authenticated
  using (public.a_role('secretaire')) with check (public.a_role('secretaire'));

create policy presences_lecture on public.presences for select to authenticated
  using (public.moi() is not null);
create policy presences_ecriture on public.presences for all to authenticated
  using (public.a_role('secretaire') or public.a_role('censeur'))
  with check (public.a_role('secretaire') or public.a_role('censeur'));

create policy demandes_lecture on public.demandes for select to authenticated
  using (membre_id = public.moi() or depose_par = public.moi() or public.voit_finances());

create policy echeances_lecture on public.echeances for select to authenticated
  using (exists (select 1 from public.demandes d where d.id = demande_id));

create policy amendes_lecture on public.amendes for select to authenticated
  using (membre_id = public.moi() or public.a_role('censeur') or public.voit_finances());

create policy operations_lecture on public.operations for select to authenticated
  using (membre_id = public.moi() or public.voit_finances());

create policy tours_lecture on public.tours for select to authenticated
  using (public.moi() is not null);

create policy rapports_lecture on public.rapports for select to authenticated
  using ((type = 'reunion' and public.moi() is not null) or (type = 'bureau' and public.est_bureau()));
create policy rapports_ecriture on public.rapports for all to authenticated
  using (public.a_role('secretaire'))
  with check (public.a_role('secretaire') and auteur_id = public.moi());

create policy pieces_lecture on public.pieces_jointes for select to authenticated
  using (exists (select 1 from public.rapports r where r.id = rapport_id));
create policy pieces_ecriture on public.pieces_jointes for all to authenticated
  using (public.a_role('secretaire')) with check (public.a_role('secretaire'));

create policy annonces_lecture on public.annonces for select to authenticated
  using (public.moi() is not null);
create policy annonces_ecriture on public.annonces for all to authenticated
  using (public.a_role('secretaire'))
  with check (public.a_role('secretaire') and auteur_id = public.moi());

create policy souvenirs_lecture on public.souvenirs for select to authenticated
  using (public.moi() is not null);
create policy souvenirs_ecriture on public.souvenirs for all to authenticated
  using (public.a_role('secretaire'))
  with check (public.a_role('secretaire') and ajoute_par = public.moi());

create policy bilans_lecture on public.bilans for select to authenticated
  using (public.est_bureau());

create policy notifications_lecture on public.notifications for select to authenticated
  using (destinataire_id = public.moi());
create policy notifications_lu on public.notifications for update to authenticated
  using (destinataire_id = public.moi()) with check (destinataire_id = public.moi());

create policy push_proprietaire on public.abonnements_push for all to authenticated
  using (membre_id = public.moi()) with check (membre_id = public.moi());

create policy journal_lecture on public.journal for select to authenticated
  using ('president' = any (public.mes_roles()));

-- coti · 0003 · Fonctions de gestion
-- Chaque fonction vérifie le rôle de la personne connectée, applique les règles de gestion
-- et s'exécute en une seule transaction. Le journal est rempli par les déclencheurs de 0002.

-- ---------------------------------------------------------------- Outils internes
create or replace function public.exiger(condition boolean, message text) returns void
language plpgsql immutable as $$
begin
  if not coalesce(condition, false) then
    raise exception '%', message using errcode = 'P0001';
  end if;
end $$;

-- Opérations « effectives » : ni annulées, ni lignes d'annulation.
-- Sans « security definer » : lue depuis une vue, elle respecte les droits de la personne connectée.
create or replace function public.operations_effectives() returns setof public.operations
language sql stable set search_path = public as $$
  select o.* from public.operations o
   where o.type <> 'annulation'
     and not exists (select 1 from public.operations a where a.annule_id = o.id)
$$;

create or replace function public.solde_caisse() returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(sens * montant), 0)::bigint from public.operations
$$;

create or replace function public.rembourse_sur(p_demande uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(montant), 0)::bigint from public.operations_effectives()
   where demande_id = p_demande and type = 'remboursement'
$$;

-- Envoie une notification à une liste de membres actifs.
create or replace function public.notifier(p_membres uuid[], p_evenement text, p_titre text,
                                           p_cible_type text default null, p_cible_id text default null)
returns void language sql security definer set search_path = public as $$
  insert into public.notifications (destinataire_id, evenement, titre, cible_type, cible_id)
  select m.id, p_evenement, p_titre, p_cible_type, p_cible_id
    from public.membres m where m.id = any (p_membres) and m.actif
$$;

-- Les titulaires d'un rôle ; à défaut, le président.
create or replace function public.titulaires(p_role text) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(
    nullif(array(select m.id from public.membres m where m.actif and p_role = any (m.roles)
                 union
                 select d.titulaire_id from public.delegations d
                  where d.role = p_role and current_date between d.debut and d.fin), '{}'),
    array(select m.id from public.membres m where m.actif and 'president' = any (m.roles)))
$$;

create or replace function public.bureau() returns uuid[]
language sql stable security definer set search_path = public as $$
  select array(select id from public.membres where actif
               and roles && array['president','secretaire','censeur','commissaire','tresorier'])
$$;

-- Met le statut d'un prêt à jour (soldée quand tout est remboursé, intérêts compris).
create or replace function public.maj_statut_pret(p_demande uuid) returns void
language plpgsql security definer set search_path = public as $$
declare d public.demandes;
begin
  select * into d from public.demandes where id = p_demande;
  if d.type <> 'pret' or d.statut not in ('accordee','soldee') then return; end if;
  update public.demandes
     set statut = case when public.rembourse_sur(d.id) >= d.montant + d.interet_du then 'soldee' else 'accordee' end
   where id = d.id;
end $$;

-- ---------------------------------------------------------------- Compte de la personne connectée
create or replace function public.mes_droits() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'type', case when public.est_admin() then 'admin' when m.id is not null then 'membre' else 'aucun' end,
    'admin', public.est_admin(),
    'roles', to_jsonb(public.mes_roles()),
    'membre', case when m.id is null then null else jsonb_build_object(
      'id', m.id, 'identifiant', m.identifiant, 'nom_complet', m.nom_complet,
      'roles', to_jsonb(m.roles), 'doit_changer_mdp', m.doit_changer_mdp) end)
  from (select 1) x left join public.membres m on m.user_id = auth.uid() and m.actif
$$;

create or replace function public.mot_de_passe_change() returns void
language sql security definer set search_path = public as $$
  update public.membres set doit_changer_mdp = false where user_id = auth.uid()
$$;

-- ---------------------------------------------------------------- Administration des fiches membres
create or replace function public.admin_enregistrer_membre(p_id uuid, p_identifiant text, p_nom text,
  p_telephone text default null, p_roles text[] default '{}', p_actif boolean default true,
  p_adhesion date default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public.exiger(public.est_admin(), 'Réservé à l''administrateur.');
  if p_id is null then
    insert into public.membres (identifiant, nom_complet, telephone, roles, actif, adhesion)
    values (lower(btrim(p_identifiant)), btrim(p_nom), nullif(btrim(p_telephone), ''), coalesce(p_roles, '{}'),
            p_actif, coalesce(p_adhesion, current_date))
    returning id into v_id;
  else
    update public.membres
       set identifiant = lower(btrim(p_identifiant)), nom_complet = btrim(p_nom),
           telephone = nullif(btrim(p_telephone), ''), roles = coalesce(p_roles, '{}'),
           actif = p_actif, adhesion = coalesce(p_adhesion, adhesion)
     where id = p_id returning id into v_id;
    perform public.exiger(v_id is not null, 'Membre introuvable.');
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------- Entrées d'argent
create or replace function public.saisir_operation(p_membre uuid, p_type text, p_montant bigint,
  p_seance uuid default null, p_motif text default null, p_demande uuid default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint; d public.demandes;
begin
  perform public.exiger(public.a_role('commissaire'), 'Seul le commissaire aux comptes enregistre les entrées d''argent.');
  perform public.exiger(p_type in ('cotisation','remboursement','recette'), 'Type d''entrée inconnu.');
  perform public.exiger(p_montant > 0, 'Le montant doit être positif.');
  perform public.exiger(p_type = 'recette' or exists (select 1 from public.membres where id = p_membre and actif),
                        'Membre introuvable ou inactif.');
  if p_type = 'remboursement' then
    select * into d from public.demandes where id = p_demande;
    perform public.exiger(d.type = 'pret' and d.statut = 'accordee' and d.membre_id = p_membre,
                          'Ce remboursement doit porter sur un prêt en cours de ce membre.');
    perform public.exiger(public.rembourse_sur(d.id) + p_montant <= d.montant + d.interet_du,
                          'Ce remboursement dépasse ce qui reste dû sur le prêt.');
  else
    perform public.exiger(p_demande is null, 'Seul un remboursement se rattache à une demande.');
  end if;

  insert into public.operations (membre_id, type, sens, montant, seance_id, demande_id, motif, saisi_par)
  values (p_membre, p_type, 1, p_montant, p_seance,
          p_demande, nullif(btrim(p_motif), ''), public.moi())
  returning id into v_id;

  if p_type = 'remboursement' then perform public.maj_statut_pret(p_demande); end if;
  if p_membre is not null then
    perform public.notifier(array[p_membre], 'operation_enregistree',
      initcap(p_type) || ' de ' || p_montant || ' FCFA enregistré', 'operation', v_id::text);
  end if;
  return v_id;
end $$;

create or replace function public.saisir_cotisations_seance(p_seance uuid, p_membres uuid[], p_montant bigint default null)
returns int language plpgsql security definer set search_path = public as $$
declare v_montant bigint := coalesce(p_montant, (select cotisation_seance from public.parametres)); n int;
begin
  perform public.exiger(public.a_role('commissaire'), 'Seul le commissaire aux comptes enregistre les cotisations.');
  perform public.exiger(exists (select 1 from public.seances where id = p_seance and statut <> 'annulee'),
                        'Séance introuvable ou annulée.');
  perform public.exiger(v_montant > 0, 'Fixez d''abord le montant de la cotisation dans les paramètres.');
  perform public.exiger(coalesce(array_length(p_membres, 1), 0) > 0, 'Cochez au moins un membre.');
  insert into public.operations (membre_id, type, sens, montant, seance_id, saisi_par)
  select m.id, 'cotisation', 1, v_montant, p_seance, public.moi()
    from public.membres m where m.id = any (p_membres) and m.actif;
  get diagnostics n = row_count;
  perform public.exiger(n = array_length(p_membres, 1), 'Un des membres cochés est introuvable ou inactif.');
  perform public.notifier(p_membres, 'cotisation_enregistree', 'Cotisation de ' || v_montant || ' FCFA enregistrée',
                          'seance', p_seance::text);
  return n;
end $$;

-- Une erreur se corrige par une opération inverse. Les sorties d'argent ne s'annulent pas :
-- l'argent rendu s'enregistre comme une entrée (remboursement ou recette).
create or replace function public.annuler_operation(p_operation bigint, p_motif text)
returns bigint language plpgsql security definer set search_path = public as $$
declare o public.operations; v_id bigint;
begin
  perform public.exiger(public.a_role('commissaire'), 'Seul le commissaire aux comptes annule une opération.');
  perform public.exiger(length(btrim(coalesce(p_motif, ''))) > 0, 'Indiquez la raison de l''annulation.');
  select * into o from public.operations where id = p_operation for update;
  perform public.exiger(o.id is not null, 'Opération introuvable.');
  perform public.exiger(o.type <> 'annulation', 'Une annulation ne s''annule pas.');
  perform public.exiger(o.sens = 1, 'Une sortie d''argent ne s''annule pas : enregistrez l''argent rendu comme une entrée.');
  perform public.exiger(not exists (select 1 from public.operations where annule_id = o.id), 'Cette opération est déjà annulée.');
  perform public.exiger(public.solde_caisse() - o.montant >= 0, 'Annulation impossible : la caisse deviendrait négative.');

  insert into public.operations (membre_id, type, sens, montant, seance_id, demande_id, amende_id, annule_id, motif, saisi_par)
  values (o.membre_id, 'annulation', -1, o.montant, o.seance_id, o.demande_id, o.amende_id, o.id, btrim(p_motif), public.moi())
  returning id into v_id;

  if o.type = 'amende' then
    update public.amendes set statut = 'validee', operation_id = null where id = o.amende_id;
  end if;
  if o.demande_id is not null then perform public.maj_statut_pret(o.demande_id); end if;
  if o.membre_id is not null then
    perform public.notifier(array[o.membre_id], 'operation_annulee', 'Une opération de ' || o.montant || ' FCFA a été annulée : ' || btrim(p_motif),
                            'operation', o.id::text);
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------- Demandes
create or replace function public.soumettre_demande(p_type text, p_montant bigint, p_motif text, p_duree int default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare p public.parametres; v_id uuid; v_moi uuid := public.moi();
begin
  select * into p from public.parametres;
  perform public.exiger(v_moi is not null, 'Connectez-vous avec un compte membre actif.');
  perform public.exiger(p_type in ('pret','aide','secours','depense'), 'Type de demande inconnu.');
  perform public.exiger(p_montant > 0, 'Le montant doit être positif.');
  perform public.exiger(length(btrim(coalesce(p_motif, ''))) > 0, 'Expliquez la raison de la demande.');
  if p_type = 'depense' then
    perform public.exiger(public.est_bureau(), 'Seul un membre du bureau propose une dépense de l''association.');
  end if;
  if p_type = 'pret' then
    perform public.exiger(p_duree between 1 and p.duree_max_mois,
                          'La durée doit être comprise entre 1 et ' || p.duree_max_mois || ' mois.');
    perform public.exiger(p.plafond_pret = 0 or p_montant <= p.plafond_pret,
                          'Le montant dépasse le plafond de ' || p.plafond_pret || ' FCFA.');
  end if;

  insert into public.demandes (membre_id, type, montant, motif, duree_mois, depose_par)
  values (case when p_type = 'depense' then null else v_moi end, p_type, p_montant, btrim(p_motif),
          case when p_type = 'pret' then p_duree end, v_moi)
  returning id into v_id;

  perform public.notifier(public.titulaires('commissaire'), 'demande_soumise',
    'Nouvelle demande (' || p_type || ') de ' || p_montant || ' FCFA à examiner', 'demande', v_id::text);
  return v_id;
end $$;

create or replace function public.annuler_demande(p_demande uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.demandes set statut = 'annulee'
   where id = p_demande and depose_par = public.moi() and statut = 'soumise';
  perform public.exiger(found, 'Seule une demande que vous avez déposée et pas encore examinée peut être retirée.');
end $$;

create or replace function public.decision_commissaire(p_demande uuid, p_accord boolean, p_motif text default null)
returns void language plpgsql security definer set search_path = public as $$
declare d public.demandes; v_moi uuid := public.moi();
begin
  perform public.exiger(public.a_role('commissaire'), 'Seul le commissaire aux comptes examine les demandes.');
  select * into d from public.demandes where id = p_demande for update;
  perform public.exiger(d.statut = 'soumise', 'Cette demande n''attend pas l''avis du commissaire.');
  perform public.exiger(v_moi is distinct from d.membre_id and v_moi <> d.depose_par,
                        'Vous ne pouvez pas décider sur votre propre demande.');
  perform public.exiger(p_accord or length(btrim(coalesce(p_motif, ''))) > 0, 'Indiquez la raison du refus.');

  update public.demandes set statut = case when p_accord then 'validee' else 'rejetee' end,
         comm_par = v_moi, comm_le = now(), comm_motif = nullif(btrim(p_motif), '')
   where id = d.id;

  perform public.notifier(array[d.depose_par],
    case when p_accord then 'demande_validee' else 'demande_rejetee' end,
    case when p_accord then 'Votre demande a été validée par le commissaire. Elle passe au trésorier.'
         else 'Votre demande a été refusée par le commissaire : ' || btrim(p_motif) end,
    'demande', d.id::text);
  if p_accord then
    perform public.notifier(public.titulaires('tresorier'), 'demande_a_accorder',
      'Demande (' || d.type || ') de ' || d.montant || ' FCFA en attente de votre accord', 'demande', d.id::text);
  end if;
end $$;

create or replace function public.decision_tresorier(p_demande uuid, p_accord boolean, p_motif text default null)
returns void language plpgsql security definer set search_path = public as $$
declare d public.demandes; p public.parametres; v_moi uuid := public.moi(); v_op bigint; v_interet bigint := 0;
        v_total bigint; v_part bigint; i int;
begin
  perform public.exiger(public.a_role('tresorier'), 'Seul le trésorier accorde une sortie d''argent.');
  -- Un seul accord à la fois : la caisse ne peut pas être dépensée deux fois.
  perform pg_advisory_xact_lock(hashtext('coti-caisse'));
  select * into d from public.demandes where id = p_demande for update;
  perform public.exiger(d.statut = 'validee', 'Cette demande n''attend pas l''accord du trésorier.');
  perform public.exiger(v_moi is distinct from d.membre_id and v_moi <> d.depose_par,
                        'Vous ne pouvez pas décider sur votre propre demande.');
  perform public.exiger(v_moi <> d.comm_par,
                        'La personne qui a validé la demande au titre du commissaire ne peut pas l''accorder.');
  perform public.exiger(p_accord or length(btrim(coalesce(p_motif, ''))) > 0, 'Indiquez la raison du refus.');

  if not p_accord then
    update public.demandes set statut = 'refusee', tres_par = v_moi, tres_le = now(), tres_motif = btrim(p_motif)
     where id = d.id;
    perform public.notifier(array[d.depose_par], 'demande_refusee',
      'Votre demande a été refusée par le trésorier : ' || btrim(p_motif), 'demande', d.id::text);
    return;
  end if;

  perform public.exiger(public.solde_caisse() >= d.montant,
    'Caisse insuffisante : ' || public.solde_caisse() || ' FCFA disponibles pour ' || d.montant || ' FCFA demandés.');

  select * into p from public.parametres;
  if d.type = 'pret' then
    v_interet := case p.mode_interet
                   when 'unique'  then round(d.montant * p.taux_interet_pct / 100)
                   when 'mensuel' then round(d.montant * p.taux_interet_pct / 100 * d.duree_mois)
                   else 0 end;
  end if;

  insert into public.operations (membre_id, type, sens, montant, demande_id, motif, saisi_par)
  values (d.membre_id, d.type, -1, d.montant, d.id, d.motif, v_moi)
  returning id into v_op;

  update public.demandes
     set statut = 'accordee', tres_par = v_moi, tres_le = now(), tres_motif = nullif(btrim(p_motif), ''),
         operation_id = v_op, interet_du = v_interet,
         mode_interet = case when d.type = 'pret' then p.mode_interet end,
         taux_applique = case when d.type = 'pret' then p.taux_interet_pct end
   where id = d.id;

  if d.type = 'pret' then
    v_total := d.montant + v_interet;
    v_part  := v_total / d.duree_mois;
    for i in 1 .. d.duree_mois loop
      insert into public.echeances (demande_id, numero, date_echeance, montant_du)
      values (d.id, i, (current_date + make_interval(months => i))::date,
              case when i = d.duree_mois then v_total - v_part * (d.duree_mois - 1) else v_part end);
    end loop;
  end if;

  perform public.notifier(array[d.depose_par], 'demande_accordee',
    'Votre demande de ' || d.montant || ' FCFA est accordée.'
      || case when d.type = 'pret' then ' Total à rembourser : ' || (d.montant + v_interet) || ' FCFA.' else '' end,
    'demande', d.id::text);
  perform public.notifier(array[d.comm_par], 'demande_accordee', 'Demande de ' || d.montant || ' FCFA accordée par le trésorier',
                          'demande', d.id::text);
end $$;

-- ---------------------------------------------------------------- Amendes
create or replace function public.signaler_amende(p_membre uuid, p_motif text, p_montant bigint default null,
  p_seance uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_montant bigint := p_montant; v_id uuid;
begin
  perform public.exiger(public.a_role('censeur'), 'Seul le censeur signale une amende.');
  perform public.exiger(exists (select 1 from public.membres where id = p_membre and actif), 'Membre introuvable ou inactif.');
  perform public.exiger(length(btrim(coalesce(p_motif, ''))) > 0, 'Indiquez le motif de l''amende.');
  if v_montant is null then
    select (e ->> 'montant')::bigint into v_montant
      from public.parametres, jsonb_array_elements(bareme_amendes) e
     where lower(e ->> 'motif') = lower(btrim(p_motif)) limit 1;
  end if;
  perform public.exiger(v_montant > 0, 'Indiquez le montant : ce motif n''est pas dans le barème.');
  insert into public.amendes (membre_id, seance_id, motif, montant, signale_par)
  values (p_membre, p_seance, btrim(p_motif), v_montant, public.moi()) returning id into v_id;
  perform public.notifier(public.titulaires('commissaire'), 'amende_signalee',
    'Amende de ' || v_montant || ' FCFA signalée : ' || btrim(p_motif), 'amende', v_id::text);
  return v_id;
end $$;

create or replace function public.decision_amende(p_amende uuid, p_accord boolean) returns void
language plpgsql security definer set search_path = public as $$
declare a public.amendes; v_moi uuid := public.moi();
begin
  perform public.exiger(public.a_role('commissaire'), 'Seul le commissaire aux comptes valide une amende.');
  select * into a from public.amendes where id = p_amende for update;
  perform public.exiger(a.statut = 'signalee', 'Cette amende n''attend pas de validation.');
  perform public.exiger(v_moi <> a.signale_par and v_moi <> a.membre_id,
                        'Vous ne pouvez pas valider une amende que vous avez signalée ou qui vous concerne.');
  update public.amendes set statut = case when p_accord then 'validee' else 'rejetee' end,
         valide_par = v_moi, valide_le = now() where id = a.id;
  if p_accord then
    perform public.notifier(array[a.membre_id], 'amende_validee',
      'Une amende de ' || a.montant || ' FCFA vous a été appliquée : ' || a.motif, 'amende', a.id::text);
  end if;
end $$;

create or replace function public.payer_amende(p_amende uuid) returns bigint
language plpgsql security definer set search_path = public as $$
declare a public.amendes; v_op bigint;
begin
  perform public.exiger(public.a_role('commissaire'), 'Seul le commissaire aux comptes enregistre un paiement.');
  select * into a from public.amendes where id = p_amende for update;
  perform public.exiger(a.statut = 'validee', 'Seule une amende validée et non payée peut être réglée.');
  insert into public.operations (membre_id, type, sens, montant, seance_id, amende_id, motif, saisi_par)
  values (a.membre_id, 'amende', 1, a.montant, a.seance_id, a.id, a.motif, public.moi()) returning id into v_op;
  update public.amendes set statut = 'payee', operation_id = v_op where id = a.id;
  return v_op;
end $$;

-- ---------------------------------------------------------------- Tour de tontine
create or replace function public.definir_ordre_tour(p_cycle int, p_membres uuid[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.exiger(public.a_role('commissaire'), 'Seuls le commissaire ou le président fixent l''ordre du tour.');
  perform public.exiger(not exists (select 1 from public.tours where cycle = p_cycle and operation_id is not null),
                        'Ce cycle a déjà commencé : son ordre ne peut plus changer.');
  delete from public.tours where cycle = p_cycle;
  insert into public.tours (cycle, ordre, membre_id)
  select p_cycle, o, m from unnest(p_membres) with ordinality as t(m, o);
end $$;

create or replace function public.verser_cagnotte(p_tour uuid, p_seance uuid, p_montant bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare t public.tours; v_op bigint;
begin
  perform public.exiger(public.a_role('tresorier'), 'Seul le trésorier remet la cagnotte.');
  perform pg_advisory_xact_lock(hashtext('coti-caisse'));
  select * into t from public.tours where id = p_tour for update;
  perform public.exiger(t.id is not null and t.operation_id is null, 'Ce tour est introuvable ou déjà versé.');
  perform public.exiger(t.membre_id <> public.moi(), 'Vous ne pouvez pas vous verser la cagnotte vous-même.');
  perform public.exiger(p_montant > 0 and public.solde_caisse() >= p_montant, 'Caisse insuffisante pour cette cagnotte.');
  insert into public.operations (membre_id, type, sens, montant, seance_id, motif, saisi_par)
  values (t.membre_id, 'cagnotte', -1, p_montant, p_seance, 'Tour n°' || t.ordre || ' du cycle ' || t.cycle, public.moi())
  returning id into v_op;
  update public.tours set operation_id = v_op, seance_id = p_seance, montant_cagnotte = p_montant where id = t.id;
  perform public.notifier(array[t.membre_id], 'cagnotte_versee', 'Vous avez reçu la cagnotte : ' || p_montant || ' FCFA',
                          'tour', t.id::text);
  return v_op;
end $$;

-- ---------------------------------------------------------------- Bilans mensuels
create or replace function public.chiffres_du_mois(p_mois date) returns jsonb
language sql stable security definer set search_path = public as $$
  with m as (select date_trunc('month', p_mois)::date d),
  e as (select o.* from public.operations_effectives() o, m
         where o.cree_le >= m.d and o.cree_le < (m.d + interval '1 month')),
  par_type as (select type, sum(montant) total from e group by type)
  select jsonb_build_object(
    'mois', (select d from m),
    'entrees', coalesce((select sum(montant) from e where sens = 1), 0),
    'sorties', coalesce((select sum(montant) from e where sens = -1), 0),
    'par_type', coalesce((select jsonb_object_agg(type, total) from par_type), '{}'::jsonb),
    'caisse_fin_de_mois', (select coalesce(sum(o.sens * o.montant), 0) from public.operations o, m
                             where o.cree_le < (m.d + interval '1 month')),
    'prets_en_cours', (select count(*) from public.demandes where type = 'pret' and statut = 'accordee'),
    'amendes_impayees', coalesce((select sum(montant) from public.amendes where statut = 'validee'), 0))
$$;

create or replace function public.preparer_bilan(p_mois date, p_commentaire text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_mois date := date_trunc('month', p_mois)::date; v_id uuid;
begin
  perform public.exiger(public.a_role('commissaire'), 'Seul le commissaire aux comptes prépare le bilan.');
  perform public.exiger(not exists (select 1 from public.bilans where mois = v_mois and statut = 'valide'),
                        'Le bilan de ce mois est déjà validé.');
  insert into public.bilans (mois, chiffres, commentaire, prepare_par)
  values (v_mois, public.chiffres_du_mois(v_mois), p_commentaire, public.moi())
  on conflict (mois) do update set chiffres = excluded.chiffres,
    commentaire = coalesce(excluded.commentaire, public.bilans.commentaire), prepare_par = excluded.prepare_par
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.valider_bilan(p_bilan uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b public.bilans;
begin
  perform public.exiger(public.a_role('commissaire'), 'Seuls le commissaire ou le président valident le bilan.');
  select * into b from public.bilans where id = p_bilan for update;
  perform public.exiger(b.statut = 'brouillon', 'Ce bilan est introuvable ou déjà validé.');
  update public.bilans set chiffres = public.chiffres_du_mois(b.mois), statut = 'valide',
         valide_par = public.moi(), valide_le = now() where id = b.id;
  perform public.notifier(public.bureau(), 'bilan_valide', 'Bilan de ' || to_char(b.mois, 'MM/YYYY') || ' validé',
                          'bilan', b.id::text);
end $$;

-- ---------------------------------------------------------------- Délégations
create or replace function public.prendre_role(p_role text, p_debut date, p_fin date, p_motif text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public.exiger('president' = any (public.mes_roles()), 'Seul le président assure le rôle d''un membre du bureau.');
  insert into public.delegations (role, titulaire_id, debut, fin, motif, cree_par)
  values (p_role, public.moi(), p_debut, p_fin, btrim(p_motif), public.moi()) returning id into v_id;
  perform public.notifier(public.bureau(), 'delegation', 'Le président assure le rôle de ' || p_role
    || ' du ' || to_char(p_debut, 'DD/MM/YYYY') || ' au ' || to_char(p_fin, 'DD/MM/YYYY'), 'delegation', v_id::text);
  return v_id;
end $$;

-- ---------------------------------------------------------------- Notifications et maintien
create or replace function public.marquer_lues(p_ids bigint[] default null) returns int
language sql security definer set search_path = public as $$
  with u as (update public.notifications set lu = true
              where destinataire_id = public.moi() and not lu and (p_ids is null or id = any (p_ids)) returning 1)
  select count(*)::int from u
$$;

-- Appelée chaque jour par la tâche planifiée pour garder le projet Supabase actif.
create or replace function public.ping() returns timestamptz
language sql security definer set search_path = public as $$
  update public.heartbeat set derniere_activite = now() where id = 1 returning derniere_activite
$$;

-- Notifications d'événements de la vie de l'association (séance, rapport, annonce).
create or replace function public.notifier_vie_association() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'seances' then
    perform public.notifier(array(select id from public.membres where actif), 'seance',
      'Réunion le ' || to_char(new.date_seance, 'DD/MM/YYYY') || coalesce(' · ' || new.lieu, ''), 'seance', new.id::text);
  elsif tg_table_name = 'annonces' then
    perform public.notifier(array(select id from public.membres where actif), 'annonce', new.titre, 'annonce', new.id::text);
  elsif tg_table_name = 'rapports' then
    perform public.notifier(case when new.type = 'bureau' then public.bureau() else array(select id from public.membres where actif) end,
      'rapport', 'Nouveau rapport : ' || new.titre, 'rapport', new.id::text);
  end if;
  return null;
end $$;
create trigger seances_notifier after insert on public.seances for each row execute function public.notifier_vie_association();
create trigger annonces_notifier after insert on public.annonces for each row execute function public.notifier_vie_association();
create trigger rapports_notifier after insert on public.rapports for each row execute function public.notifier_vie_association();

-- ---------------------------------------------------------------- Qui peut appeler quoi
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
-- Fonctions internes : jamais appelées directement depuis l'application.
revoke execute on function public.notifier(uuid[], text, text, text, text), public.maj_statut_pret(uuid),
  public.journaliser(), public.interdire_modification(), public.bilan_fige(), public.notifier_vie_association(),
  public.ping(), public.solde_caisse(), public.rembourse_sur(uuid), public.chiffres_du_mois(date),
  public.titulaires(text), public.bureau() from authenticated;
grant execute on function public.ping() to anon, authenticated;

-- coti · 0004 · Vues de calcul
-- Toutes les vues appliquent les droits de la personne qui les lit (security_invoker) :
-- un membre n'y voit que ses propres chiffres, le bureau y voit ceux de tous.

-- Caisse : somme de tout le journal. Seuls les rôles qui voient toutes les opérations
-- obtiennent le vrai solde ; pour les autres, la vue est vide.
create or replace view public.v_caisse with (security_invoker = true) as
  select coalesce(sum(o.sens * o.montant), 0)::bigint as solde,
         count(*) as nb_operations,
         max(o.cree_le) as derniere_operation
    from public.operations o
   where public.voit_finances();

create or replace view public.v_soldes_membres with (security_invoker = true) as
  with e as (select * from public.operations_effectives()),
  p as (select cotisation_seance from public.parametres)
  select m.id as membre_id, m.nom_complet, m.identifiant, m.roles, m.actif,
    coalesce((select sum(montant) from e where e.membre_id = m.id and e.type = 'cotisation'), 0)::bigint as total_cotise,
    ((select count(*) from public.seances s where s.statut = 'tenue' and s.date_seance >= m.adhesion)
       * (select cotisation_seance from p))::bigint as cotisation_attendue,
    greatest(((select count(*) from public.seances s where s.statut = 'tenue' and s.date_seance >= m.adhesion)
       * (select cotisation_seance from p))
       - coalesce((select sum(montant) from e where e.membre_id = m.id and e.type = 'cotisation'), 0), 0)::bigint as reste_a_cotiser,
    coalesce((select sum(d.montant + d.interet_du) from public.demandes d
               where d.membre_id = m.id and d.type = 'pret' and d.statut in ('accordee','soldee')), 0)
      - coalesce((select sum(montant) from e where e.membre_id = m.id and e.type = 'remboursement'), 0) as dette_prets,
    coalesce((select sum(a.montant) from public.amendes a where a.membre_id = m.id and a.statut = 'validee'), 0)::bigint as amendes_impayees,
    coalesce((select sum(montant) from e where e.membre_id = m.id and e.type in ('aide','secours')), 0)::bigint as aides_recues,
    coalesce((select sum(montant) from e where e.membre_id = m.id and e.type = 'cagnotte'), 0)::bigint as cagnottes_recues
  from public.membres m
 where m.id = public.moi() or public.voit_finances();

create or replace view public.v_demandes with (security_invoker = true) as
  select d.*, m.nom_complet as demandeur, dp.nom_complet as depose_par_nom,
         c.nom_complet as commissaire_nom, t.nom_complet as tresorier_nom,
         case when d.type = 'pret' and d.statut in ('accordee','soldee')
              then d.montant + d.interet_du
                   - coalesce((select sum(o.montant) from public.operations_effectives() o
                                where o.demande_id = d.id and o.type = 'remboursement'), 0) end as reste_du
    from public.demandes d
    left join public.membres m  on m.id = d.membre_id
    left join public.membres dp on dp.id = d.depose_par
    left join public.membres c  on c.id = d.comm_par
    left join public.membres t  on t.id = d.tres_par;

-- Prêts en retard : ce qui était dû à aujourd'hui dépasse ce qui a été remboursé.
create or replace view public.v_retards with (security_invoker = true) as
  select d.id as demande_id, d.membre_id, m.nom_complet,
         (select sum(x.montant_du) from public.echeances x where x.demande_id = d.id and x.date_echeance <= current_date) as du_a_ce_jour,
         coalesce((select sum(o.montant) from public.operations_effectives() o
                    where o.demande_id = d.id and o.type = 'remboursement'), 0) as rembourse,
         (select min(x.date_echeance) from public.echeances x where x.demande_id = d.id and x.date_echeance <= current_date) as premiere_echeance
    from public.demandes d join public.membres m on m.id = d.membre_id
   where d.type = 'pret' and d.statut = 'accordee'
     and (select coalesce(sum(x.montant_du), 0) from public.echeances x where x.demande_id = d.id and x.date_echeance <= current_date)
       > coalesce((select sum(o.montant) from public.operations_effectives() o
                    where o.demande_id = d.id and o.type = 'remboursement'), 0);

create or replace view public.v_mois with (security_invoker = true) as
  select date_trunc('month', o.cree_le)::date as mois, o.type,
         sum(case when o.sens = 1 then o.montant else 0 end)::bigint as entrees,
         sum(case when o.sens = -1 then o.montant else 0 end)::bigint as sorties
    from public.operations_effectives() o
   group by 1, 2;

create or replace view public.v_operations with (security_invoker = true) as
  select o.*, m.nom_complet as membre_nom, s.nom_complet as saisi_par_nom,
         exists (select 1 from public.operations a where a.annule_id = o.id) as annulee
    from public.operations o
    left join public.membres m on m.id = o.membre_id
    left join public.membres s on s.id = o.saisi_par;

revoke all on public.v_caisse, public.v_soldes_membres, public.v_demandes, public.v_retards, public.v_mois,
  public.v_operations from anon;
grant select on public.v_caisse, public.v_soldes_membres, public.v_demandes, public.v_retards, public.v_mois,
  public.v_operations to authenticated;

-- coti · 0005 · Stockage des fichiers (pièces jointes des rapports, souvenirs)
-- Deux espaces privés. Les fichiers portent un nom aléatoire : <uuid>.<extension>.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pieces-jointes', 'pieces-jointes', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf']),
       ('souvenirs', 'souvenirs', false, 52428800, array['image/jpeg','image/png','image/webp','video/mp4'])
on conflict (id) do nothing;

-- Pièce jointe : lisible si le rapport auquel elle est rattachée est lisible.
create policy coti_pj_lecture on storage.objects for select to authenticated
  using (bucket_id = 'pieces-jointes'
         and exists (select 1 from public.pieces_jointes p where p.chemin = name));
create policy coti_pj_envoi on storage.objects for insert to authenticated
  with check (bucket_id = 'pieces-jointes' and public.a_role('secretaire')
              and name ~ '^[0-9a-f-]{36}\.(jpg|jpeg|png|webp|pdf)$');
create policy coti_pj_suppression on storage.objects for delete to authenticated
  using (bucket_id = 'pieces-jointes' and public.a_role('secretaire'));

-- Souvenirs : visibles par tous les membres, ajoutés par le secrétariat.
create policy coti_souvenirs_lecture on storage.objects for select to authenticated
  using (bucket_id = 'souvenirs' and public.moi() is not null);
create policy coti_souvenirs_envoi on storage.objects for insert to authenticated
  with check (bucket_id = 'souvenirs' and public.a_role('secretaire')
              and name ~ '^[0-9a-f-]{36}\.(jpg|jpeg|png|webp|mp4)$');
create policy coti_souvenirs_suppression on storage.objects for delete to authenticated
  using (bucket_id = 'souvenirs' and public.a_role('secretaire'));

-- coti · 0006 : chemin de recherche fixe pour les 3 fonctions qui n'en avaient pas
-- (signalé par l'outil de sécurité de Supabase).
alter function public.exiger(boolean, text) set search_path = public;
alter function public.interdire_modification() set search_path = public;
alter function public.bilan_fige() set search_path = public;

-- coti · 0007 · Corrections et compléments
-- 1. Une cotisation ne peut plus être comptée deux fois pour la même séance.
-- 2. Le montant de la cotisation est figé quand une séance est tenue : changer le montant dans les
--    paramètres ne modifie plus ce que les membres devaient pour les séances passées.
-- 3. Une entrée d'argent peut porter sa vraie date (saisie en retard, reprise de l'historique).
-- 4. Deux saisies simultanées ne peuvent plus dépasser la caisse ou le reste dû d'un prêt.
-- 5. L'identifiant d'un membre qui a déjà un accès ne change qu'avec son compte de connexion.
-- 6. Rappel automatique la veille d'une séance, et avis quand une séance change ou est annulée.
-- 7. Un bilan compte les prêts en cours et les amendes impayées à la fin de son mois, pas au jour de sa préparation.

-- ---------------------------------------------------------------- Montant figé par séance
alter table public.seances add column if not exists montant_cotisation bigint
  check (montant_cotisation is null or montant_cotisation >= 0);
comment on column public.seances.montant_cotisation is
  'Cotisation due pour cette séance, figée au moment où elle est marquée « tenue ».';

update public.seances set montant_cotisation = (select cotisation_seance from public.parametres)
 where statut = 'tenue' and montant_cotisation is null;

create or replace function public.figer_cotisation_seance() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.statut <> 'tenue' then
    new.montant_cotisation := null;
  elsif tg_op = 'UPDATE' and old.statut = 'tenue' then
    new.montant_cotisation := old.montant_cotisation;
  else
    new.montant_cotisation := (select cotisation_seance from public.parametres);
  end if;
  return new;
end $$;
drop trigger if exists seances_figer_cotisation on public.seances;
create trigger seances_figer_cotisation before insert or update on public.seances
  for each row execute function public.figer_cotisation_seance();

create or replace view public.v_soldes_membres with (security_invoker = true) as
  with e as (select * from public.operations_effectives()),
  s as (select date_seance, coalesce(montant_cotisation, (select cotisation_seance from public.parametres)) as du
          from public.seances where statut = 'tenue')
  select m.id as membre_id, m.nom_complet, m.identifiant, m.roles, m.actif,
    coalesce((select sum(montant) from e where e.membre_id = m.id and e.type = 'cotisation'), 0)::bigint as total_cotise,
    coalesce((select sum(s.du) from s where s.date_seance >= m.adhesion), 0)::bigint as cotisation_attendue,
    greatest(coalesce((select sum(s.du) from s where s.date_seance >= m.adhesion), 0)
       - coalesce((select sum(montant) from e where e.membre_id = m.id and e.type = 'cotisation'), 0), 0)::bigint as reste_a_cotiser,
    coalesce((select sum(d.montant + d.interet_du) from public.demandes d
               where d.membre_id = m.id and d.type = 'pret' and d.statut in ('accordee','soldee')), 0)
      - coalesce((select sum(montant) from e where e.membre_id = m.id and e.type = 'remboursement'), 0) as dette_prets,
    coalesce((select sum(a.montant) from public.amendes a where a.membre_id = m.id and a.statut = 'validee'), 0)::bigint as amendes_impayees,
    coalesce((select sum(montant) from e where e.membre_id = m.id and e.type in ('aide','secours')), 0)::bigint as aides_recues,
    coalesce((select sum(montant) from e where e.membre_id = m.id and e.type = 'cagnotte'), 0)::bigint as cagnottes_recues
  from public.membres m
 where m.id = public.moi() or public.voit_finances();

-- ---------------------------------------------------------------- Date réelle d'une entrée d'argent
-- Vide ou aujourd'hui : l'heure exacte. Sinon midi du jour indiqué. Le journal garde, lui, la vraie date de saisie.
create or replace function public.date_operation(p_date date) returns timestamptz
language plpgsql stable security definer set search_path = public as $$
begin
  if p_date is null or p_date = current_date then return now(); end if;
  perform public.exiger(p_date < current_date, 'La date ne peut pas être dans le futur.');
  perform public.exiger(p_date >= (current_date - interval '24 months')::date, 'La date est trop ancienne (24 mois au maximum).');
  perform public.exiger(not exists (select 1 from public.bilans
                                     where mois = date_trunc('month', p_date)::date and statut = 'valide'),
                        'Le bilan de ce mois est validé : enregistrez l''opération à la date d''aujourd''hui.');
  return (p_date + time '12:00') at time zone 'UTC';
end $$;

-- Ce qu'un membre a déjà versé pour une séance (cotisations non annulées).
create or replace function public.cotise_sur_seance(p_membre uuid, p_seance uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(montant), 0)::bigint from public.operations_effectives()
   where membre_id = p_membre and seance_id = p_seance and type = 'cotisation'
$$;

drop function if exists public.saisir_operation(uuid, text, bigint, uuid, text, uuid);
create or replace function public.saisir_operation(p_membre uuid, p_type text, p_montant bigint,
  p_seance uuid default null, p_motif text default null, p_demande uuid default null, p_date date default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint; d public.demandes; v_du bigint;
begin
  perform public.exiger(public.a_role('commissaire'), 'Seul le commissaire aux comptes enregistre les entrées d''argent.');
  perform public.exiger(p_type in ('cotisation','remboursement','recette'), 'Type d''entrée inconnu.');
  perform public.exiger(p_montant > 0, 'Le montant doit être positif.');
  perform public.exiger(exists (select 1 from public.membres where id = p_membre and actif)
                        or (p_type = 'recette' and p_membre is null), 'Membre introuvable ou inactif.');
  perform pg_advisory_xact_lock(hashtext('coti-caisse'));

  if p_type = 'remboursement' then
    select * into d from public.demandes where id = p_demande for update;
    perform public.exiger(d.type = 'pret' and d.statut = 'accordee' and d.membre_id = p_membre,
                          'Ce remboursement doit porter sur un prêt en cours de ce membre.');
    perform public.exiger(public.rembourse_sur(d.id) + p_montant <= d.montant + d.interet_du,
                          'Ce remboursement dépasse ce qui reste dû sur le prêt.');
  else
    perform public.exiger(p_demande is null, 'Seul un remboursement se rattache à une demande.');
  end if;
  if p_type = 'cotisation' and p_seance is not null then
    select coalesce(s.montant_cotisation, p.cotisation_seance) into v_du
      from public.seances s, public.parametres p where s.id = p_seance and s.statut <> 'annulee';
    perform public.exiger(v_du is not null, 'Séance introuvable ou annulée.');
    perform public.exiger(v_du = 0 or public.cotise_sur_seance(p_membre, p_seance) < v_du,
      'Ce membre a déjà réglé sa cotisation pour cette séance. Pour une avance, ne choisissez pas de séance.');
  end if;

  insert into public.operations (membre_id, type, sens, montant, seance_id, demande_id, motif, saisi_par, cree_le)
  values (p_membre, p_type, 1, p_montant, p_seance, p_demande, nullif(btrim(p_motif), ''), public.moi(),
          public.date_operation(p_date))
  returning id into v_id;

  if p_type = 'remboursement' then perform public.maj_statut_pret(p_demande); end if;
  if p_membre is not null then
    perform public.notifier(array[p_membre], 'operation_enregistree',
      initcap(p_type) || ' de ' || p_montant || ' FCFA enregistré' || case when p_type = 'remboursement' then '' else 'e' end,
      'operation', v_id::text);
  end if;
  return v_id;
end $$;

drop function if exists public.saisir_cotisations_seance(uuid, uuid[], bigint);
create or replace function public.saisir_cotisations_seance(p_seance uuid, p_membres uuid[], p_montant bigint default null,
  p_date date default null)
returns int language plpgsql security definer set search_path = public as $$
declare v_montant bigint; v_deja text; n int;
begin
  perform public.exiger(public.a_role('commissaire'), 'Seul le commissaire aux comptes enregistre les cotisations.');
  perform pg_advisory_xact_lock(hashtext('coti-caisse'));
  select coalesce(p_montant, s.montant_cotisation, p.cotisation_seance) into v_montant
    from public.seances s, public.parametres p where s.id = p_seance and s.statut <> 'annulee';
  perform public.exiger(v_montant is not null, 'Séance introuvable ou annulée.');
  perform public.exiger(v_montant > 0, 'Fixez d''abord le montant de la cotisation dans les paramètres.');
  perform public.exiger(coalesce(array_length(p_membres, 1), 0) > 0, 'Cochez au moins un membre.');
  select string_agg(m.nom_complet, ', ' order by m.nom_complet) into v_deja
    from public.membres m where m.id = any (p_membres) and public.cotise_sur_seance(m.id, p_seance) > 0;
  perform public.exiger(v_deja is null, 'Cotisation déjà enregistrée pour cette séance : ' || v_deja || '.');

  insert into public.operations (membre_id, type, sens, montant, seance_id, saisi_par, cree_le)
  select m.id, 'cotisation', 1, v_montant, p_seance, public.moi(), public.date_operation(p_date)
    from public.membres m where m.id = any (p_membres) and m.actif;
  get diagnostics n = row_count;
  perform public.exiger(n = array_length(p_membres, 1), 'Un des membres cochés est introuvable ou inactif.');
  perform public.notifier(p_membres, 'cotisation_enregistree', 'Cotisation de ' || v_montant || ' FCFA enregistrée',
                          'seance', p_seance::text);
  return n;
end $$;

create or replace function public.annuler_operation(p_operation bigint, p_motif text)
returns bigint language plpgsql security definer set search_path = public as $$
declare o public.operations; v_id bigint;
begin
  perform public.exiger(public.a_role('commissaire'), 'Seul le commissaire aux comptes annule une opération.');
  perform public.exiger(length(btrim(coalesce(p_motif, ''))) > 0, 'Indiquez la raison de l''annulation.');
  perform pg_advisory_xact_lock(hashtext('coti-caisse'));
  select * into o from public.operations where id = p_operation for update;
  perform public.exiger(o.id is not null, 'Opération introuvable.');
  perform public.exiger(o.type <> 'annulation', 'Une annulation ne s''annule pas.');
  perform public.exiger(o.sens = 1, 'Une sortie d''argent ne s''annule pas : enregistrez l''argent rendu comme une entrée.');
  perform public.exiger(not exists (select 1 from public.operations where annule_id = o.id), 'Cette opération est déjà annulée.');
  perform public.exiger(public.solde_caisse() - o.montant >= 0, 'Annulation impossible : la caisse deviendrait négative.');

  insert into public.operations (membre_id, type, sens, montant, seance_id, demande_id, amende_id, annule_id, motif, saisi_par)
  values (o.membre_id, 'annulation', -1, o.montant, o.seance_id, o.demande_id, o.amende_id, o.id, btrim(p_motif), public.moi())
  returning id into v_id;

  if o.type = 'amende' then
    update public.amendes set statut = 'validee', operation_id = null where id = o.amende_id;
  end if;
  if o.demande_id is not null then perform public.maj_statut_pret(o.demande_id); end if;
  if o.membre_id is not null then
    perform public.notifier(array[o.membre_id], 'operation_annulee', 'Une opération de ' || o.montant || ' FCFA a été annulée : ' || btrim(p_motif),
                            'operation', o.id::text);
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------- Identifiant et compte de connexion
-- L'identifiant sert d'adresse de connexion : le site change d'abord le compte (clé de service), puis la fiche.
create or replace function public.admin_enregistrer_membre(p_id uuid, p_identifiant text, p_nom text,
  p_telephone text default null, p_roles text[] default '{}', p_actif boolean default true,
  p_adhesion date default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public.exiger(public.est_admin(), 'Réservé à l''administrateur.');
  if p_id is null then
    insert into public.membres (identifiant, nom_complet, telephone, roles, actif, adhesion)
    values (lower(btrim(p_identifiant)), btrim(p_nom), nullif(btrim(p_telephone), ''), coalesce(p_roles, '{}'),
            p_actif, coalesce(p_adhesion, current_date))
    returning id into v_id;
  else
    perform public.exiger(not exists (select 1 from public.membres
                                       where id = p_id and user_id is not null and identifiant <> lower(btrim(p_identifiant))),
      'Ce membre a déjà un accès : son identifiant se change depuis l''écran des comptes.');
    update public.membres
       set identifiant = lower(btrim(p_identifiant)), nom_complet = btrim(p_nom),
           telephone = nullif(btrim(p_telephone), ''), roles = coalesce(p_roles, '{}'),
           actif = p_actif, adhesion = coalesce(p_adhesion, adhesion)
     where id = p_id returning id into v_id;
    perform public.exiger(v_id is not null, 'Membre introuvable.');
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------- Séances : avis et rappels
create or replace function public.notifier_vie_association() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_tous uuid[] := array(select id from public.membres where actif);
begin
  if tg_table_name = 'seances' then
    -- Une séance passée (reprise de l'historique) ne prévient personne.
    if new.date_seance < current_date then return null; end if;
    if tg_op = 'INSERT' then
      if new.statut <> 'annulee' then
        perform public.notifier(v_tous, 'seance',
          'Réunion le ' || to_char(new.date_seance, 'DD/MM/YYYY') || coalesce(' · ' || new.lieu, ''), 'seance', new.id::text);
      end if;
    elsif new.statut = 'annulee' and old.statut <> 'annulee' then
      perform public.notifier(v_tous, 'seance_annulee',
        'La réunion du ' || to_char(new.date_seance, 'DD/MM/YYYY') || ' est annulée', 'seance', new.id::text);
    elsif new.statut = 'prevue' and (new.date_seance, new.heure, new.lieu) is distinct from (old.date_seance, old.heure, old.lieu) then
      perform public.notifier(v_tous, 'seance_modifiee',
        'Réunion modifiée : ' || to_char(new.date_seance, 'DD/MM/YYYY') || coalesce(' à ' || to_char(new.heure, 'HH24"h"MI'), '')
        || coalesce(' · ' || new.lieu, ''), 'seance', new.id::text);
    end if;
  elsif tg_table_name = 'annonces' then
    perform public.notifier(v_tous, 'annonce', new.titre, 'annonce', new.id::text);
  elsif tg_table_name = 'rapports' then
    perform public.notifier(case when new.type = 'bureau' then public.bureau() else v_tous end,
      'rapport', 'Nouveau rapport : ' || new.titre, 'rapport', new.id::text);
  end if;
  return null;
end $$;
drop trigger if exists seances_notifier_modif on public.seances;
create trigger seances_notifier_modif after update on public.seances
  for each row execute function public.notifier_vie_association();

-- Rappel la veille d'une séance, une seule fois par séance même si la tâche est relancée.
create or replace function public.envoyer_rappels() returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (destinataire_id, evenement, titre, cible_type, cible_id)
  select m.id, 'rappel_seance',
         'Rappel : réunion demain' || coalesce(' à ' || to_char(s.heure, 'HH24"h"MI'), '') || coalesce(' · ' || s.lieu, ''),
         'seance', s.id::text
    from public.seances s cross join public.membres m
   where s.statut = 'prevue' and s.date_seance = current_date + 1 and m.actif
     and not exists (select 1 from public.notifications n
                      where n.destinataire_id = m.id and n.evenement = 'rappel_seance' and n.cible_id = s.id::text)
$$;

-- La tâche quotidienne garde le projet Supabase actif et envoie les rappels.
create or replace function public.ping() returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v timestamptz;
begin
  update public.heartbeat set derniere_activite = now() where id = 1 returning derniere_activite into v;
  perform public.envoyer_rappels();
  return v;
end $$;

-- ---------------------------------------------------------------- Bilan : la situation à la fin du mois
-- Les prêts en cours et les amendes impayées se comptent à la fin du mois du bilan, pas le jour où on le prépare.
create or replace function public.chiffres_du_mois(p_mois date) returns jsonb
language sql stable security definer set search_path = public as $$
  with m as (select date_trunc('month', p_mois)::date d,
                    date_trunc('month', p_mois)::date + interval '1 month' fin),
  e as (select o.* from public.operations_effectives() o, m where o.cree_le >= m.d and o.cree_le < m.fin),
  par_type as (select type, sum(montant) total from e group by type)
  select jsonb_build_object(
    'mois', (select d from m),
    'entrees', coalesce((select sum(montant) from e where sens = 1), 0),
    'sorties', coalesce((select sum(montant) from e where sens = -1), 0),
    'par_type', coalesce((select jsonb_object_agg(type, total) from par_type), '{}'::jsonb),
    'caisse_fin_de_mois', (select coalesce(sum(o.sens * o.montant), 0) from public.operations o, m
                             where o.cree_le < m.fin),
    'prets_en_cours', (select count(*) from public.demandes d, m
                        where d.type = 'pret' and d.statut in ('accordee', 'soldee') and d.tres_le < m.fin
                          and d.montant + d.interet_du > (select coalesce(sum(o.montant), 0)
                                from public.operations_effectives() o
                               where o.demande_id = d.id and o.type = 'remboursement' and o.cree_le < m.fin)),
    'amendes_impayees', coalesce((select sum(a.montant) from public.amendes a, m
                        where a.statut in ('validee', 'payee') and a.valide_le < m.fin
                          and not exists (select 1 from public.operations_effectives() o
                                           where o.amende_id = a.id and o.type = 'amende' and o.cree_le < m.fin)), 0))
$$;

-- ---------------------------------------------------------------- Qui peut appeler quoi
revoke execute on function public.saisir_operation(uuid, text, bigint, uuid, text, uuid, date),
  public.saisir_cotisations_seance(uuid, uuid[], bigint, date) from public, anon;
grant execute on function public.saisir_operation(uuid, text, bigint, uuid, text, uuid, date),
  public.saisir_cotisations_seance(uuid, uuid[], bigint, date) to authenticated;
revoke execute on function public.figer_cotisation_seance(), public.date_operation(date),
  public.cotise_sur_seance(uuid, uuid), public.envoyer_rappels() from public, anon, authenticated;

-- L'API de Supabase relit la liste des fonctions.
notify pgrst, 'reload schema';
