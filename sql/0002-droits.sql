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
