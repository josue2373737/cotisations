-- coti · Tests des droits et des calculs, sans rien laisser dans la base.
-- À exécuter APRÈS tous les fichiers numérotés, dans l'éditeur SQL de Supabase (ou en local).
-- Le script crée des comptes de test, joue chaque rôle, puis finit volontairement par une
-- « erreur » RAPPORT : c'est elle qui annule tout ce qui a été créé.
-- Chaque ligne doit commencer par OK. Une ligne ECHEC signale un problème.

create or replace function pg_temp.qui(u uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create or replace function pg_temp.personne() returns void language plpgsql as $$
begin
  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
end $$;

do $test$
declare
  u_adm uuid := gen_random_uuid(); u_pre uuid := gen_random_uuid(); u_sec uuid := gen_random_uuid();
  u_cen uuid := gen_random_uuid(); u_com uuid := gen_random_uuid(); u_tre uuid := gen_random_uuid();
  u_con uuid := gen_random_uuid(); u_ami uuid := gen_random_uuid(); u_awa uuid := gen_random_uuid();
  u_ina uuid := gen_random_uuid();
  m_pre uuid; m_sec uuid; m_cen uuid; m_com uuid; m_tre uuid; m_con uuid; m_ami uuid; m_awa uuid;
  v_seance uuid; v_pret uuid; v_aide uuid; v_secours uuid; v_amende uuid; v_tour uuid; v_bilan uuid;
  v_op bigint; v_op2 bigint; c0 bigint; v_rapport uuid; n bigint; j jsonb; t text;
  r text := E'\n'; v_cycle int; v_ancien date; p0 int; p1 int;
  -- Préfixe unique : ne gêne pas les vrais membres déjà présents.
  px text := 'zt' || substr(md5(random()::text), 1, 6);
begin
  -- ============================================================ Préparation (super-utilisateur)
  perform pg_temp.personne();
  if exists (select 1 from public.bilans where statut = 'valide' and mois = date_trunc('month', current_date)) then
    raise exception 'Le bilan du mois en cours est déjà validé : relancez ce test le mois prochain.';
  end if;
  -- Un cycle de tontine et un mois que l'association n'a pas encore utilisés.
  select coalesce(max(cycle), 0) + 1 into v_cycle from public.tours;
  select (least(min(mois), date_trunc('month', current_date)::date) - interval '3 months')::date into v_ancien from public.bilans;
  -- Les vraies réunions du mois fausseraient les dettes des membres de test (annulé à la fin, comme le reste).
  update public.seances set statut = 'annulee' where statut = 'tenue' and date_seance >= current_date - 30;
  p0 := (public.chiffres_du_mois(current_date) ->> 'prets_en_cours')::int;
  p1 := (public.chiffres_du_mois(v_ancien) ->> 'prets_en_cours')::int;
  insert into auth.users (id, email) values
    (u_adm, px||'adm@test.coti'), (u_pre, px||'pre@test.coti'), (u_sec, px||'sec@test.coti'),
    (u_cen, px||'cen@test.coti'), (u_com, px||'com@test.coti'), (u_tre, px||'tre@test.coti'),
    (u_con, px||'con@test.coti'), (u_ami, px||'ami@test.coti'), (u_awa, px||'awa@test.coti'),
    (u_ina, px||'ina@test.coti');
  insert into public.admins values (u_adm);
  insert into public.membres (user_id, identifiant, nom_complet, roles, adhesion) values
    (u_pre, px||'.pre', 'Test Président',  '{president}',   current_date - 30) returning id into m_pre;
  insert into public.membres (user_id, identifiant, nom_complet, roles, adhesion) values
    (u_sec, px||'.sec', 'Test Secrétaire', '{secretaire}',  current_date - 30) returning id into m_sec;
  insert into public.membres (user_id, identifiant, nom_complet, roles, adhesion) values
    (u_cen, px||'.cen', 'Test Censeur',    '{censeur}',     current_date - 30) returning id into m_cen;
  insert into public.membres (user_id, identifiant, nom_complet, roles, adhesion) values
    (u_com, px||'.com', 'Test Commissaire','{commissaire}', current_date - 30) returning id into m_com;
  insert into public.membres (user_id, identifiant, nom_complet, roles, adhesion) values
    (u_tre, px||'.tre', 'Test Trésorier',  '{tresorier}',   current_date - 30) returning id into m_tre;
  insert into public.membres (user_id, identifiant, nom_complet, roles, adhesion) values
    (u_con, px||'.con', 'Test Conseiller', '{conseiller}',  current_date - 30) returning id into m_con;
  insert into public.membres (user_id, identifiant, nom_complet, roles, adhesion) values
    (u_ami, px||'.ami', 'Test Aminou',     '{}',            current_date - 30) returning id into m_ami;
  insert into public.membres (user_id, identifiant, nom_complet, roles, adhesion) values
    (u_awa, px||'.awa', 'Test Awa',        '{}',            current_date - 30) returning id into m_awa;
  insert into public.membres (user_id, identifiant, nom_complet, roles, actif) values
    (u_ina, px||'.ina', 'Test Inactif',    '{}', false);
  update public.parametres set cotisation_seance = 10000, mode_interet = 'unique', taux_interet_pct = 10,
         duree_max_mois = 12, plafond_pret = 200000, bareme_amendes = '[{"motif":"Retard","montant":1000}]';
  -- Caisse de départ : les calculs ci-dessous en tiennent compte
  c0 := public.solde_caisse();

  -- ============================================================ Comptes
  perform pg_temp.qui(u_ami); j := public.mes_droits();
  r := r || case when j->>'type' = 'membre' and j->'membre'->>'nom_complet' = 'Test Aminou' then 'OK ' else 'ECHEC ' end
         || ' 1 mes_droits d''un membre' || E'\n';
  perform pg_temp.qui(u_adm); j := public.mes_droits();
  r := r || case when j->>'type' = 'admin' then 'OK ' else 'ECHEC ' end || ' 2 mes_droits de l''administrateur' || E'\n';
  perform pg_temp.qui(u_ina); j := public.mes_droits();
  r := r || case when j->>'type' = 'aucun' then 'OK ' else 'ECHEC ' end || ' 3 un membre inactif n''a aucun droit' || E'\n';
  begin perform public.soumettre_demande('aide', 1000, 'test'); r := r || 'ECHEC 4 inactif dépose une demande' || E'\n';
  exception when others then r := r || 'OK  4 inactif ne peut rien déposer' || E'\n'; end;

  perform pg_temp.qui(u_adm);
  begin perform public.admin_enregistrer_membre(null, px||'.nouv', 'Test Nouveau', null, '{}');
    r := r || 'OK  5 l''administrateur crée une fiche membre' || E'\n';
  exception when others then r := r || 'ECHEC 5 création de fiche : ' || sqlerrm || E'\n'; end;
  select count(*) into n from public.operations;
  r := r || case when n = 0 then 'OK ' else 'ECHEC ' end || ' 6 l''administrateur ne voit aucune opération' || E'\n';
  perform pg_temp.qui(u_ami);
  begin perform public.admin_enregistrer_membre(null, px||'.pir', 'Pirate', null, '{president}');
    r := r || 'ECHEC 7 un membre crée une fiche' || E'\n';
  exception when others then r := r || 'OK  7 un membre ne peut pas créer de fiche' || E'\n'; end;
  begin update public.membres set roles = '{president}' where id = m_ami;
    get diagnostics n = row_count;
    r := r || case when n = 0 then 'OK ' else 'ECHEC ' end || ' 8 un membre ne peut pas se donner un rôle' || E'\n';
  exception when others then r := r || 'OK  8 un membre ne peut pas se donner un rôle' || E'\n'; end;

  -- ============================================================ Séances et cotisations
  perform pg_temp.qui(u_ami);
  begin insert into public.seances (date_seance, lieu) values (current_date, 'Pirate');
    r := r || 'ECHEC 9 un membre crée une séance' || E'\n';
  exception when others then r := r || 'OK  9 un membre ne peut pas créer de séance' || E'\n'; end;
  perform pg_temp.qui(u_sec);
  insert into public.seances (date_seance, lieu, hote_id, statut) values (current_date, 'Chez Awa', m_awa, 'tenue')
    returning id into v_seance;
  r := r || 'OK 10 le secrétaire crée une séance' || E'\n';
  perform pg_temp.qui(u_ami);
  select count(*) into n from public.notifications where evenement = 'seance';
  r := r || case when n >= 1 then 'OK ' else 'ECHEC ' end || '11 les membres sont prévenus de la séance' || E'\n';

  perform pg_temp.qui(u_ami);
  begin perform public.saisir_operation(m_ami, 'cotisation', 10000); r := r || 'ECHEC 12 un membre saisit une cotisation' || E'\n';
  exception when others then r := r || 'OK 12 un membre ne peut pas saisir d''opération' || E'\n'; end;
  begin insert into public.operations (membre_id, type, sens, montant, saisi_par) values (m_ami, 'cotisation', 1, 999999, m_ami);
    r := r || 'ECHEC 13 écriture directe dans le journal' || E'\n';
  exception when others then r := r || 'OK 13 écriture directe dans le journal refusée' || E'\n'; end;

  perform pg_temp.qui(u_com);
  n := public.saisir_cotisations_seance(v_seance, array[m_pre, m_sec, m_cen, m_com, m_tre, m_ami]);
  r := r || case when n = 6 then 'OK ' else 'ECHEC ' end || '14 le commissaire saisit 6 cotisations d''un coup' || E'\n';

  perform pg_temp.qui(u_tre);
  select solde into n from public.v_caisse;
  r := r || case when n = c0 + 60000 then 'OK ' else 'ECHEC (' || n || ') ' end || '15 le trésorier voit la caisse : 60 000' || E'\n';
  perform pg_temp.qui(u_ami);
  select solde into n from public.v_caisse;
  r := r || case when coalesce(n, 0) = 0 then 'OK ' else 'ECHEC ' end || '16 un membre ne voit pas la caisse' || E'\n';
  select count(*) into n from public.operations;
  r := r || case when n = 1 then 'OK ' else 'ECHEC (' || n || ') ' end || '17 un membre ne voit que sa propre opération' || E'\n';
  select count(*) into n from public.v_soldes_membres;
  r := r || case when n = 1 then 'OK ' else 'ECHEC (' || n || ') ' end || '18 un membre ne voit que son propre solde' || E'\n';
  select reste_a_cotiser into n from public.v_soldes_membres;
  r := r || case when n = 0 then 'OK ' else 'ECHEC (' || n || ') ' end || '19 Aminou est à jour (1 séance tenue, 1 cotisation)' || E'\n';
  perform pg_temp.qui(u_awa);
  select reste_a_cotiser into n from public.v_soldes_membres;
  r := r || case when n = 10000 then 'OK ' else 'ECHEC (' || n || ') ' end || '20 Awa doit 10 000 (séance tenue, rien versé)' || E'\n';

  -- ============================================================ Le prêt d'Aminou
  perform pg_temp.qui(u_ami);
  begin perform public.soumettre_demande('pret', 300000, 'Trop gros', 3); r := r || 'ECHEC 21 plafond dépassé accepté' || E'\n';
  exception when others then r := r || 'OK 21 plafond de prêt respecté' || E'\n'; end;
  begin perform public.soumettre_demande('pret', 30000, 'Trop long', 24); r := r || 'ECHEC 22 durée excessive acceptée' || E'\n';
  exception when others then r := r || 'OK 22 durée maximale respectée' || E'\n'; end;
  begin perform public.soumettre_demande('depense', 5000, 'Boissons'); r := r || 'ECHEC 23 un membre propose une dépense' || E'\n';
  exception when others then r := r || 'OK 23 seul le bureau propose une dépense' || E'\n'; end;
  v_pret := public.soumettre_demande('pret', 30000, 'Développer mon commerce', 3);
  r := r || 'OK 24 Aminou demande un prêt de 30 000' || E'\n';

  perform pg_temp.qui(u_com);
  select count(*) into n from public.notifications where evenement = 'demande_soumise' and cible_id = v_pret::text;
  r := r || case when n = 1 then 'OK ' else 'ECHEC ' end || '25 le commissaire est prévenu' || E'\n';
  perform pg_temp.qui(u_tre);
  begin perform public.decision_tresorier(v_pret, true); r := r || 'ECHEC 26 le trésorier saute l''étape du commissaire' || E'\n';
  exception when others then r := r || 'OK 26 le trésorier ne peut pas passer avant le commissaire' || E'\n'; end;
  perform pg_temp.qui(u_awa);
  select count(*) into n from public.demandes where id = v_pret;
  r := r || case when n = 0 then 'OK ' else 'ECHEC ' end || '27 Awa ne voit pas la demande d''Aminou' || E'\n';
  begin perform public.decision_commissaire(v_pret, true); r := r || 'ECHEC 28 un membre valide une demande' || E'\n';
  exception when others then r := r || 'OK 28 un membre ne peut pas valider' || E'\n'; end;
  perform pg_temp.qui(u_com);
  begin perform public.decision_commissaire(v_pret, false); r := r || 'ECHEC 29 refus sans motif accepté' || E'\n';
  exception when others then r := r || 'OK 29 un refus exige un motif' || E'\n'; end;
  perform public.decision_commissaire(v_pret, true);
  r := r || 'OK 30 le commissaire valide' || E'\n';
  perform pg_temp.qui(u_ami);
  select statut into t from public.demandes where id = v_pret;
  r := r || case when t = 'validee' then 'OK ' else 'ECHEC ' end || '31 Aminou voit sa demande validée' || E'\n';

  perform pg_temp.qui(u_tre);
  perform public.decision_tresorier(v_pret, true);
  select statut into t from public.demandes where id = v_pret;
  r := r || case when t = 'accordee' then 'OK ' else 'ECHEC ' end || '32 le trésorier accorde le prêt' || E'\n';
  select solde into n from public.v_caisse;
  r := r || case when n = c0 + 30000 then 'OK ' else 'ECHEC (' || n || ') ' end || '33 la caisse baisse de 30 000' || E'\n';
  select interet_du into n from public.demandes where id = v_pret;
  r := r || case when n = 3000 then 'OK ' else 'ECHEC (' || n || ') ' end || '34 intérêt de 10 % : 3 000' || E'\n';
  select sum(montant_du) into n from public.echeances where demande_id = v_pret;
  r := r || case when n = 33000 and (select count(*) from public.echeances where demande_id = v_pret) = 3
              then 'OK ' else 'ECHEC (' || n || ') ' end || '35 échéancier : 3 échéances, 33 000 au total' || E'\n';
  perform pg_temp.qui(u_ami);
  select dette_prets into n from public.v_soldes_membres;
  r := r || case when n = 33000 then 'OK ' else 'ECHEC (' || n || ') ' end || '36 la dette d''Aminou est de 33 000' || E'\n';
  select count(*) into n from public.notifications where evenement = 'demande_accordee';
  r := r || case when n = 1 then 'OK ' else 'ECHEC ' end || '37 Aminou est prévenu de l''accord' || E'\n';

  -- ============================================================ Séparation des tâches et caisse insuffisante
  perform pg_temp.qui(u_awa);
  v_aide := public.soumettre_demande('aide', 5000, 'Naissance');
  v_secours := public.soumettre_demande('secours', c0 + 100000, 'Hospitalisation');
  perform pg_temp.qui(u_pre);
  perform public.decision_commissaire(v_aide, true);
  begin perform public.decision_tresorier(v_aide, true); r := r || 'ECHEC 38 le président valide ET accorde la même demande' || E'\n';
  exception when others then r := r || 'OK 38 la même personne ne valide pas et n''accorde pas' || E'\n'; end;
  perform pg_temp.qui(u_tre);
  perform public.decision_tresorier(v_aide, true);
  r := r || 'OK 39 le trésorier accorde l''aide validée par le président' || E'\n';
  perform pg_temp.qui(u_com);
  perform public.decision_commissaire(v_secours, true);
  perform pg_temp.qui(u_tre);
  begin perform public.decision_tresorier(v_secours, true); r := r || 'ECHEC 40 sortie supérieure à la caisse' || E'\n';
  exception when others then r := r || 'OK 40 caisse insuffisante : ' || sqlerrm || E'\n'; end;
  perform public.decision_tresorier(v_secours, false, 'Caisse insuffisante pour le moment');
  r := r || 'OK 41 le trésorier refuse avec un motif' || E'\n';
  perform pg_temp.qui(u_tre);
  begin perform public.decision_tresorier(v_pret, true); r := r || 'ECHEC 42 double accord' || E'\n';
  exception when others then r := r || 'OK 42 une demande ne s''accorde qu''une fois' || E'\n'; end;

  -- ============================================================ Remboursements et annulations
  perform pg_temp.qui(u_com);
  begin perform public.saisir_operation(m_ami, 'remboursement', 40000, null, null, v_pret);
    r := r || 'ECHEC 43 remboursement supérieur au dû' || E'\n';
  exception when others then r := r || 'OK 43 on ne rembourse pas plus que le dû' || E'\n'; end;
  perform public.saisir_operation(m_ami, 'remboursement', 20000, null, null, v_pret);
  v_op := public.saisir_operation(m_ami, 'remboursement', 13000, null, null, v_pret);
  select statut into t from public.demandes where id = v_pret;
  r := r || case when t = 'soldee' then 'OK ' else 'ECHEC ' end || '44 prêt soldé après 33 000 remboursés' || E'\n';
  begin perform public.annuler_operation(v_op, ''); r := r || 'ECHEC 45 annulation sans motif' || E'\n';
  exception when others then r := r || 'OK 45 une annulation exige un motif' || E'\n'; end;
  v_op2 := public.annuler_operation(v_op, 'Montant saisi deux fois');
  select statut into t from public.demandes where id = v_pret;
  r := r || case when t = 'accordee' then 'OK ' else 'ECHEC ' end || '46 annulation : le prêt redevient en cours' || E'\n';
  begin perform public.annuler_operation(v_op, 'encore'); r := r || 'ECHEC 47 double annulation' || E'\n';
  exception when others then r := r || 'OK 47 une opération ne s''annule qu''une fois' || E'\n'; end;
  begin perform public.annuler_operation(v_op2, 'annuler l''annulation'); r := r || 'ECHEC 48 annulation d''une annulation' || E'\n';
  exception when others then r := r || 'OK 48 une annulation ne s''annule pas' || E'\n'; end;
  select operation_id into v_op from public.demandes where id = v_aide;
  begin perform public.annuler_operation(v_op, 'oups'); r := r || 'ECHEC 49 sortie annulée' || E'\n';
  exception when others then r := r || 'OK 49 une sortie ne s''annule pas' || E'\n'; end;
  perform pg_temp.qui(u_ami);
  select dette_prets into n from public.v_soldes_membres;
  r := r || case when n = 13000 then 'OK ' else 'ECHEC (' || n || ') ' end || '50 il reste 13 000 à Aminou' || E'\n';
  select count(*) into n from public.notifications where evenement = 'operation_annulee';
  r := r || case when n = 1 then 'OK ' else 'ECHEC ' end || '51 Aminou est prévenu de l''annulation' || E'\n';

  -- ============================================================ Le journal ne se réécrit pas
  perform pg_temp.personne();
  begin update public.operations set montant = 1 where id = v_op2; r := r || 'ECHEC 52 opération modifiée' || E'\n';
  exception when others then r := r || 'OK 52 même le propriétaire ne modifie pas une opération' || E'\n'; end;
  begin delete from public.operations where id = v_op2; r := r || 'ECHEC 53 opération supprimée' || E'\n';
  exception when others then r := r || 'OK 53 une opération ne se supprime pas' || E'\n'; end;
  begin delete from public.journal where id = (select max(id) from public.journal); r := r || 'ECHEC 54 journal effacé' || E'\n';
  exception when others then r := r || 'OK 54 le journal ne s''efface pas' || E'\n'; end;
  perform pg_temp.qui(u_ami);
  select count(*) into n from public.journal;
  r := r || case when n = 0 then 'OK ' else 'ECHEC ' end || '55 un membre ne lit pas le journal' || E'\n';
  perform pg_temp.qui(u_pre);
  select count(*) into n from public.journal where table_cible = 'demandes' and cible_id = v_pret::text;
  r := r || case when n >= 3 then 'OK ' else 'ECHEC (' || n || ') ' end || '56 le président retrouve l''historique du prêt' || E'\n';

  -- ============================================================ Amendes
  perform pg_temp.qui(u_cen);
  v_amende := public.signaler_amende(m_awa, 'Retard', null, v_seance);
  select montant into n from public.amendes where id = v_amende;
  r := r || case when n = 1000 then 'OK ' else 'ECHEC ' end || '57 amende au barème : 1 000' || E'\n';
  begin perform public.decision_amende(v_amende, true); r := r || 'ECHEC 58 le censeur valide sa propre amende' || E'\n';
  exception when others then r := r || 'OK 58 le censeur ne valide pas' || E'\n'; end;
  perform pg_temp.qui(u_awa);
  select statut into t from public.amendes where id = v_amende;
  r := r || case when t = 'signalee' then 'OK ' else 'ECHEC ' end || '59 Awa voit l''amende signalée' || E'\n';
  perform pg_temp.qui(u_com);
  perform public.decision_amende(v_amende, true);
  perform pg_temp.qui(u_awa);
  select amendes_impayees into n from public.v_soldes_membres;
  r := r || case when n = 1000 then 'OK ' else 'ECHEC ' end || '60 l''amende validée compte dans les dettes d''Awa' || E'\n';
  perform pg_temp.qui(u_com);
  perform public.payer_amende(v_amende);
  perform pg_temp.qui(u_awa);
  select amendes_impayees into n from public.v_soldes_membres;
  r := r || case when n = 0 then 'OK ' else 'ECHEC ' end || '61 après paiement, plus d''amende impayée' || E'\n';

  -- ============================================================ Tour de tontine
  perform pg_temp.qui(u_com);
  perform public.definir_ordre_tour(v_cycle, array[m_ami, m_awa]);
  select id into v_tour from public.tours where cycle = v_cycle and ordre = 1;
  perform pg_temp.qui(u_ami);
  begin perform public.verser_cagnotte(v_tour, v_seance, 20000); r := r || 'ECHEC 62 un membre se verse la cagnotte' || E'\n';
  exception when others then r := r || 'OK 62 un membre ne verse pas la cagnotte' || E'\n'; end;
  perform pg_temp.qui(u_tre);
  perform public.verser_cagnotte(v_tour, v_seance, 20000);
  perform pg_temp.qui(u_ami);
  select cagnottes_recues into n from public.v_soldes_membres;
  r := r || case when n = 20000 then 'OK ' else 'ECHEC ' end || '63 Aminou a reçu la cagnotte de 20 000' || E'\n';
  perform pg_temp.qui(u_com);
  begin perform public.definir_ordre_tour(v_cycle, array[m_awa, m_ami]); r := r || 'ECHEC 64 ordre changé en cours de cycle' || E'\n';
  exception when others then r := r || 'OK 64 l''ordre ne change plus une fois le cycle commencé' || E'\n'; end;

  -- ============================================================ Caisse finale : 60 000 − 30 000 − 5 000 + 20 000 + 13 000 − 13 000 + 1 000 − 20 000
  perform pg_temp.qui(u_con);
  select solde into n from public.v_caisse;
  r := r || case when n = c0 + 26000 then 'OK ' else 'ECHEC (' || n || ') ' end || '65 le conseiller voit la caisse exacte (+26 000)' || E'\n';
  begin perform public.saisir_operation(m_ami, 'cotisation', 1000); r := r || 'ECHEC 66 le conseiller saisit' || E'\n';
  exception when others then r := r || 'OK 66 le conseiller ne fait que consulter' || E'\n'; end;
  perform pg_temp.personne();
  r := r || case when (select sum(sens * montant) from public.operations) = public.solde_caisse() then 'OK ' else 'ECHEC ' end
         || '67 la caisse égale la somme du journal' || E'\n';

  -- ============================================================ Rapports et bilans
  perform pg_temp.qui(u_sec);
  insert into public.rapports (type, titre, contenu, auteur_id) values ('bureau', 'Réunion du bureau', 'Confidentiel', m_sec)
    returning id into v_rapport;
  perform pg_temp.qui(u_ami);
  select count(*) into n from public.rapports where id = v_rapport;
  r := r || case when n = 0 then 'OK ' else 'ECHEC ' end || '68 un membre ne lit pas les rapports du bureau' || E'\n';
  perform pg_temp.qui(u_cen);
  select count(*) into n from public.rapports where id = v_rapport;
  r := r || case when n = 1 then 'OK ' else 'ECHEC ' end || '69 le censeur lit les rapports du bureau' || E'\n';

  perform pg_temp.qui(u_com);
  v_bilan := public.preparer_bilan(current_date);
  perform public.valider_bilan(v_bilan);
  select (chiffres ->> 'entrees')::bigint into n from public.bilans where id = v_bilan;
  r := r || case when n >= 81000 then 'OK ' else 'ECHEC (' || n || ') ' end || '70 bilan du mois préparé et validé' || E'\n';
  perform pg_temp.personne();
  begin update public.bilans set commentaire = 'retouche' where id = v_bilan; r := r || 'ECHEC 71 bilan validé modifié' || E'\n';
  exception when others then r := r || 'OK 71 un bilan validé est figé' || E'\n'; end;
  perform pg_temp.qui(u_ami);
  select count(*) into n from public.bilans;
  r := r || case when n = 0 then 'OK ' else 'ECHEC ' end || '72 un membre ne voit pas les bilans' || E'\n';

  -- ============================================================ Paramètres, délégations, notifications, maintien
  perform pg_temp.qui(u_ami);
  update public.parametres set cotisation_seance = 1;
  get diagnostics n = row_count;
  r := r || case when n = 0 then 'OK ' else 'ECHEC ' end || '73 un membre ne change pas les paramètres' || E'\n';
  perform pg_temp.qui(u_pre);
  update public.parametres set cotisation_seance = 15000;
  get diagnostics n = row_count;
  r := r || case when n = 1 then 'OK ' else 'ECHEC ' end || '74 le président change les paramètres' || E'\n';
  perform public.prendre_role('tresorier', current_date, current_date + 7, 'Trésorier en voyage');
  r := r || case when 'tresorier' = any (public.mes_roles()) then 'OK ' else 'ECHEC ' end || '75 le président assure le rôle de trésorier' || E'\n';
  perform pg_temp.qui(u_ami);
  begin perform public.prendre_role('tresorier', current_date, current_date, 'x'); r := r || 'ECHEC 76 un membre prend un rôle' || E'\n';
  exception when others then r := r || 'OK 76 seul le président prend un rôle' || E'\n'; end;
  select count(*) into n from public.notifications;
  perform public.marquer_lues();
  r := r || case when n > 0 and (select count(*) from public.notifications where not lu) = 0 then 'OK ' else 'ECHEC ' end
         || '77 Aminou lit et marque ses notifications' || E'\n';
  select count(*) into n from public.notifications n2 join public.membres m on m.id = n2.destinataire_id where m.id = m_awa;
  r := r || case when n = 0 then 'OK ' else 'ECHEC ' end || '78 Aminou ne voit pas les notifications d''Awa' || E'\n';
  begin perform public.solde_caisse(); r := r || 'ECHEC 79 un membre appelle solde_caisse' || E'\n';
  exception when others then r := r || 'OK 79 les fonctions internes sont fermées aux membres' || E'\n'; end;

  perform set_config('role', 'none', true);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'anon', true);
  begin perform public.ping(); r := r || 'OK 80 la tâche de maintien peut appeler ping()' || E'\n';
  exception when others then r := r || 'ECHEC 80 ping : ' || sqlerrm || E'\n'; end;
  begin select count(*) into n from public.membres; r := r || 'ECHEC 81 un visiteur non connecté lit les membres' || E'\n';
  exception when others then r := r || 'OK 81 un visiteur non connecté ne lit rien' || E'\n'; end;

  -- ============================================================ Corrections 0007
  perform pg_temp.qui(u_com);
  begin perform public.saisir_cotisations_seance(v_seance, array[m_ami, m_awa]); r := r || 'ECHEC 82 cotisation comptée deux fois' || E'\n';
  exception when others then r := r || case when sqlerrm like '%Test Aminou%' and sqlerrm not like '%Test Awa%' then 'OK ' else 'ECHEC ' end
    || '82 pas de double cotisation, le membre est nommé' || E'\n'; end;
  begin perform public.saisir_operation(m_ami, 'cotisation', 10000, v_seance); r := r || 'ECHEC 83 double cotisation à l''unité' || E'\n';
  exception when others then r := r || 'OK 83 pas de double cotisation à l''unité' || E'\n'; end;
  begin v_op := public.saisir_operation(m_ami, 'cotisation', 10000); r := r || 'OK 84 une avance sans séance est acceptée' || E'\n';
  exception when others then r := r || 'ECHEC 84 avance refusée : ' || sqlerrm || E'\n'; end;
  select id into v_op from public.operations where membre_id = m_ami and seance_id = v_seance and type = 'cotisation';
  perform public.annuler_operation(v_op, 'Erreur de membre');
  begin perform public.saisir_cotisations_seance(v_seance, array[m_ami]);
    r := r || 'OK 85 après annulation, la cotisation peut être ressaisie' || E'\n';
  exception when others then r := r || 'ECHEC 85 ressaisie refusée : ' || sqlerrm || E'\n'; end;
  perform public.saisir_operation(m_awa, 'cotisation', 4000, v_seance);
  begin perform public.saisir_operation(m_awa, 'cotisation', 6000, v_seance); r := r || 'OK 86 une cotisation peut se payer en deux fois' || E'\n';
  exception when others then r := r || 'ECHEC 86 paiement en deux fois refusé : ' || sqlerrm || E'\n'; end;
  perform pg_temp.qui(u_awa);
  select cotisation_attendue into n from public.v_soldes_membres;
  r := r || case when n = 10000 then 'OK ' else 'ECHEC (' || n || ') ' end
         || '87 passer la cotisation à 15 000 ne change pas la séance déjà tenue' || E'\n';

  perform pg_temp.qui(u_com);
  v_op := public.saisir_operation(m_awa, 'cotisation', 2000, null, 'Reprise', null, v_ancien);
  select case when cree_le::date = v_ancien then 1 else 0 end into n from public.operations where id = v_op;
  r := r || case when n = 1 then 'OK ' else 'ECHEC ' end || '88 une entrée peut porter sa vraie date' || E'\n';
  begin perform public.saisir_operation(m_awa, 'cotisation', 2000, null, null, null, current_date + 1); r := r || 'ECHEC 89 date future acceptée' || E'\n';
  exception when others then r := r || 'OK 89 une date future est refusée' || E'\n'; end;
  v_bilan := public.preparer_bilan(v_ancien);
  perform public.valider_bilan(v_bilan);
  begin perform public.saisir_operation(m_awa, 'cotisation', 2000, null, null, null, v_ancien);
    r := r || 'ECHEC 90 entrée ajoutée dans un mois validé' || E'\n';
  exception when others then r := r || 'OK 90 rien ne s''ajoute à un mois dont le bilan est validé' || E'\n'; end;

  perform pg_temp.qui(u_adm);
  begin perform public.admin_enregistrer_membre(m_ami, px||'.autre', 'Test Aminou'); r := r || 'ECHEC 91 identifiant changé sans le compte' || E'\n';
  exception when others then r := r || 'OK 91 l''identifiant ne change pas sans le compte de connexion' || E'\n'; end;
  begin perform public.admin_enregistrer_membre(m_ami, px||'.ami', 'Test Aminou Bello'); r := r || 'OK 92 le nom se corrige normalement' || E'\n';
  exception when others then r := r || 'ECHEC 92 correction du nom : ' || sqlerrm || E'\n'; end;

  perform pg_temp.qui(u_sec);
  insert into public.seances (date_seance, heure, lieu) values (current_date + 1, '15:00', 'Chez Aminou') returning id into v_seance;
  insert into public.seances (date_seance, lieu, statut) values (current_date - 60, 'Ancienne', 'tenue') returning id into v_rapport;
  perform pg_temp.personne();
  perform public.ping(); perform public.ping();
  perform pg_temp.qui(u_awa);
  select count(*) into n from public.notifications where evenement = 'rappel_seance' and cible_id = v_seance::text;
  r := r || case when n = 1 then 'OK ' else 'ECHEC (' || n || ') ' end || '93 un seul rappel la veille de la séance' || E'\n';
  select count(*) into n from public.notifications where cible_id = v_rapport::text;
  r := r || case when n = 0 then 'OK ' else 'ECHEC ' end || '94 une séance passée ne prévient personne' || E'\n';
  perform pg_temp.qui(u_sec);
  update public.seances set statut = 'annulee' where id = v_seance;
  perform pg_temp.qui(u_awa);
  select count(*) into n from public.notifications where evenement = 'seance_annulee' and cible_id = v_seance::text;
  r := r || case when n = 1 then 'OK ' else 'ECHEC ' end || '95 les membres sont prévenus d''une annulation' || E'\n';
  begin perform public.envoyer_rappels(); r := r || 'ECHEC 96 un membre envoie des rappels' || E'\n';
  exception when others then r := r || 'OK 96 les nouvelles fonctions internes sont fermées' || E'\n'; end;
  perform set_config('role', 'none', true); perform set_config('role', 'anon', true);
  begin perform public.saisir_operation(m_awa, 'cotisation', 1); r := r || 'ECHEC 97 un visiteur saisit une opération' || E'\n';
  exception when insufficient_privilege then r := r || 'OK 97 un visiteur ne peut appeler aucune saisie' || E'\n';
    when others then r := r || 'ECHEC 97 fonction ouverte au visiteur : ' || sqlerrm || E'\n'; end;
  perform pg_temp.personne();

  select count(*) into n from public.demandes
   where type = 'pret' and statut = 'accordee' and depose_par in (m_pre, m_sec, m_cen, m_com, m_tre, m_con, m_ami, m_awa);
  r := r || case when n > 0 and (public.chiffres_du_mois(current_date) ->> 'prets_en_cours')::int = p0 + n then 'OK '
    else 'ECHEC ' end || '98 le bilan du mois compte les prêts en cours' || E'\n';
  r := r || case when (public.chiffres_du_mois(v_ancien) ->> 'prets_en_cours')::int = p1 then 'OK '
    else 'ECHEC ' end || '99 le bilan d''un mois passé ignore les prêts accordés depuis' || E'\n';

  raise exception 'RAPPORT (tout est annulé) — % ECHEC sur % tests%',
    (length(r) - length(replace(r, 'ECHEC', ''))) / 5,
    (length(r) - length(replace(r, E'\n', ''))) - 1, r;
end $test$;
