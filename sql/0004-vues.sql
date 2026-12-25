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
