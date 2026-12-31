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
