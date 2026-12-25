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
