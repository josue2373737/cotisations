import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowDownLeft,
  ArrowRight,
  CalendarDays,
  CircleAlert,
  Clock3,
  FileChartColumn,
  HandCoins,
  Plus,
  Repeat2,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Etat, Statut, VoirPlus } from "./coti-commun";
import { GraphiqueMois } from "./coti-graphiques";
import { useVue } from "./coti-vue";
import { TableOperations, FormulaireOperation } from "./sections/finances";
import { NouvelleDemande } from "./sections/demandes";
import { InfosSeance } from "./sections/reunions";
import { decisionPossible, evolutionCaisse, prochaineSeance } from "@/lib/coti-calculs";
import {
  aujourdhui,
  dansCombien,
  dateCourte,
  dateLongue,
  debutMois,
  fcfa,
  LIBELLE_DEMANDE,
  majuscule,
  moisCourt,
  moisLong,
  montant,
  STATUT_DEMANDE,
  versDate,
} from "@/lib/coti-format";
import {
  useAmendes,
  useAnnonces,
  useBilans,
  useCaisse,
  useDemandes,
  useMembres,
  useMois,
  useOperations,
  useRetards,
  useSeances,
  useSoldes,
  useTours,
} from "@/lib/coti-donnees";

export function Dashboard() {
  const { vue } = useVue();
  if (vue === "Administrateur") return <AccueilAdmin />;
  if (vue === "Membre") return <AccueilMembre />;
  return <AccueilBureau key={vue} />;
}

function Entete({
  surtitre,
  texte,
  action,
}: {
  surtitre: string;
  texte: string;
  action?: ReactNode;
}) {
  const { nom } = useVue();
  return (
    <div className="page-heading">
      <div>
        <div className="eyebrow">{surtitre}</div>
        <h1>Bonjour, {nom.split(" ")[0]}</h1>
        <p>{texte}</p>
      </div>
      <div className="page-actions">
        <div className="date-chip">
          <CalendarDays size={15} />
          {dateLongue(aujourdhui())}
        </div>
        {action}
      </div>
    </div>
  );
}

function Tuile({
  titre,
  valeur,
  icone: Icone,
  ton,
  detail,
  unite = "FCFA",
  principale,
}: {
  titre: string;
  valeur: string | undefined;
  icone: LucideIcon;
  ton: string;
  detail: string | undefined;
  unite?: string;
  principale?: boolean;
}) {
  return (
    <div className={`metric-card ${principale ? "cash-metric" : ""}`}>
      <div className="metric-top">
        <span>{titre}</span>
        <span className={`metric-icon ${ton}`}>
          <Icone size={18} />
        </span>
      </div>
      <div className="metric-value">
        {valeur ?? "…"} {unite && <small>{unite}</small>}
      </div>
      <div className="metric-bottom">
        <small>{detail}</small>
      </div>
    </div>
  );
}

function AccueilAdmin() {
  const membres = useMembres();
  const actifs = (membres.data ?? []).filter((m) => m.actif);
  const sansAcces = actifs.filter((m) => !m.user_id).length;
  return (
    <div className="page-content">
      <Entete
        surtitre="ADMINISTRATION"
        texte="Vous gérez les comptes, sans accès aux chiffres de l'association."
      />
      <div className="metrics-grid">
        <Tuile
          principale
          titre="Membres actifs"
          valeur={membres.data && String(actifs.length)}
          unite=""
          icone={Users}
          ton="green"
          detail="Dans l'association"
        />
        <Tuile
          titre="Accès à créer"
          valeur={membres.data && String(sansAcces)}
          unite=""
          icone={CircleAlert}
          ton="gold"
          detail={sansAcces ? "Ces membres ne peuvent pas se connecter" : "Tous ont leur accès"}
        />
      </div>
      <Link className="btn primary" to="/$section" params={{ section: "membres" }}>
        <Users size={16} />
        Gérer les comptes
      </Link>
    </div>
  );
}

function AccueilMembre() {
  const { moi } = useVue();
  const soldes = useSoldes();
  const demandes = useDemandes(moi);
  const operations = useOperations({ membreId: moi });
  const [demande, setDemande] = useState(false);
  const s = soldes.data?.find((x) => x.membre_id === moi);
  const lignes = operations.data?.pages.flat() ?? [];
  const prets = (demandes.data ?? []).filter((d) => d.type === "pret" && d.statut === "accordee");
  return (
    <div className="page-content">
      <Entete
        surtitre="VOTRE SITUATION"
        texte="Vos cotisations, vos demandes et la prochaine réunion."
        action={
          <button className="btn primary" onClick={() => setDemande(true)}>
            <Plus size={17} />
            Nouvelle demande
          </button>
        }
      />
      <div className="metrics-grid">
        <Tuile
          principale
          titre="Total cotisé"
          valeur={s && montant(s.total_cotise)}
          icone={Wallet}
          ton="green"
          detail="Depuis votre adhésion"
        />
        <Tuile
          titre="Reste à cotiser"
          valeur={s && montant(s.reste_a_cotiser)}
          icone={ArrowDownLeft}
          ton="green"
          detail={s && (s.reste_a_cotiser ? "Pour les réunions déjà tenues" : "Vous êtes à jour")}
        />
        <Tuile
          titre="Prêts à rembourser"
          valeur={s && montant(s.dette_prets)}
          icone={HandCoins}
          ton="gold"
          detail={
            prets.length
              ? `${prets.length} prêt${prets.length > 1 ? "s" : ""} en cours`
              : "Aucun prêt en cours"
          }
        />
        <Tuile
          titre="Amendes à payer"
          valeur={s && montant(s.amendes_impayees)}
          icone={CircleAlert}
          ton="blue"
          detail={s && (s.amendes_impayees ? "À régler au commissaire" : "Aucune amende")}
        />
      </div>
      <div className="lower-grid">
        <section className="panel">
          <div className="panel-heading">
            <h2>Mon historique</h2>
          </div>
          <Etat
            requete={operations}
            vide={!lignes.length}
            messageVide="Aucune opération à votre nom pour l'instant."
          >
            <TableOperations lignes={lignes} sansMembre />
            <VoirPlus requete={operations} />
          </Etat>
        </section>
        <div className="stack">
          <ProchaineReunion />
          <MesDemandes />
          <DerniereAnnonce />
        </div>
      </div>
      {demande && <NouvelleDemande onClose={() => setDemande(false)} />}
    </div>
  );
}

function MesDemandes() {
  const { moi } = useVue();
  const demandes = useDemandes(moi);
  const lignes = (demandes.data ?? []).slice(0, 4);
  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>Mes demandes</h2>
        <Link className="text-link" to="/$section" params={{ section: "demandes" }}>
          Tout voir <ArrowRight size={14} />
        </Link>
      </div>
      <Etat requete={demandes} vide={!lignes.length} messageVide="Aucune demande envoyée.">
        <ul className="mini-list padded">
          {lignes.map((d) => (
            <li key={d.id}>
              <span>
                {LIBELLE_DEMANDE[d.type]} · {fcfa(d.montant)} <small>{dateCourte(d.cree_le)}</small>
              </span>
              <Statut {...(STATUT_DEMANDE[d.statut] ?? { texte: d.statut, ton: "neutre" })} />
            </li>
          ))}
        </ul>
      </Etat>
    </section>
  );
}

function AccueilBureau() {
  const { vue, peut } = useVue();
  const finances = peut("finances");
  const [operation, setOperation] = useState(false);
  return (
    <div className="page-content">
      <Entete
        surtitre={vue.toUpperCase()}
        texte="Voici où en est votre association aujourd'hui."
        action={
          peut("saisir") && (
            <button className="btn primary" onClick={() => setOperation(true)}>
              <Plus size={17} />
              Nouvelle opération
            </button>
          )
        }
      />
      {finances ? <Chiffres /> : <ChiffresVie />}
      {finances ? (
        <div className="overview-grid">
          <EvolutionCaisse />
          <Attention />
        </div>
      ) : (
        <div className="overview-grid">
          <Attention />
          <ProchaineReunion />
        </div>
      )}
      <div className="lower-grid">
        {finances ? <DernieresOperations /> : <DerniereAnnonce />}
        {finances && <ProchaineReunion />}
      </div>
      {operation && <FormulaireOperation onClose={() => setOperation(false)} />}
    </div>
  );
}

function Chiffres() {
  const caisse = useCaisse(true);
  const mois = useMois(true);
  const soldes = useSoldes();
  const demandes = useDemandes();
  const courant = debutMois(0);
  const duMois = (type?: string) =>
    (mois.data ?? [])
      .filter((l) => l.mois === courant && (!type || l.type === type))
      .reduce((t, l) => t + l.entrees - l.sorties, 0);
  const actifs = (soldes.data ?? []).filter((s) => s.actif);
  const enRetard = actifs.filter((s) => s.reste_a_cotiser > 0).length;
  const prets = (demandes.data ?? []).filter((d) => d.type === "pret" && d.statut === "accordee");
  const variation = duMois();
  return (
    <div className="metrics-grid">
      <Tuile
        principale
        titre="Caisse disponible"
        valeur={caisse.data && montant(caisse.data.solde)}
        icone={Wallet}
        ton="green"
        detail={mois.data && `${variation < 0 ? "−" : "+"} ${fcfa(Math.abs(variation))} ce mois-ci`}
      />
      <Tuile
        titre="Cotisations du mois"
        valeur={mois.data && montant(duMois("cotisation"))}
        icone={ArrowDownLeft}
        ton="green"
        detail={majuscule(moisLong(courant))}
      />
      <Tuile
        titre="Prêts à rembourser"
        valeur={demandes.data && montant(prets.reduce((t, d) => t + (d.reste_du ?? 0), 0))}
        icone={HandCoins}
        ton="gold"
        detail={demandes.data && `${prets.length} prêt${prets.length > 1 ? "s" : ""} en cours`}
      />
      <Tuile
        titre="Membres à jour"
        valeur={soldes.data && String(actifs.length - enRetard)}
        unite={soldes.data ? `sur ${actifs.length}` : ""}
        icone={Users}
        ton="blue"
        detail={soldes.data && (enRetard ? `${enRetard} en retard de cotisation` : "Aucun retard")}
      />
    </div>
  );
}

function ChiffresVie() {
  const membres = useMembres();
  const seances = useSeances();
  const annonces = useAnnonces();
  const annee = aujourdhui().slice(0, 4);
  const tenues = (seances.data ?? []).filter(
    (s) => s.statut === "tenue" && s.date_seance.startsWith(annee),
  ).length;
  return (
    <div className="metrics-grid three">
      <Tuile
        principale
        titre="Membres actifs"
        valeur={membres.data && String(membres.data.filter((m) => m.actif).length)}
        unite=""
        icone={Users}
        ton="green"
        detail="Dans l'association"
      />
      <Tuile
        titre="Réunions tenues"
        valeur={seances.data && String(tenues)}
        unite=""
        icone={CalendarDays}
        ton="gold"
        detail={`En ${annee}`}
      />
      <Tuile
        titre="Annonces publiées"
        valeur={annonces.data && String(annonces.data.length)}
        unite=""
        icone={FileChartColumn}
        ton="blue"
        detail={
          annonces.data?.[0] ? `La dernière le ${dateCourte(annonces.data[0].publie_le)}` : "Aucune"
        }
      />
    </div>
  );
}

function EvolutionCaisse() {
  const mois = useMois(true);
  const points = evolutionCaisse(mois.data ?? []).slice(-6);
  return (
    <section className="panel">
      <div className="panel-heading">
        <div>
          <h2>Évolution de la caisse</h2>
          <p>6 derniers mois, en FCFA</p>
        </div>
        <Link className="text-link" to="/$section" params={{ section: "statistiques" }}>
          Statistiques <ArrowRight size={14} />
        </Link>
      </div>
      <Etat
        requete={mois}
        vide={!points.length}
        messageVide="Le graphique apparaîtra après la première opération."
      >
        <GraphiqueMois points={points} type="caisse" />
      </Etat>
    </section>
  );
}

type Action = {
  icone: LucideIcon;
  ton: string;
  titre: string;
  detail: string;
  section: string;
};
const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;

/** Ce qui attend la personne connectée, selon son rôle. Rien d'inventé : tout vient de la base. */
function Attention() {
  const { moi, peut } = useVue();
  const finances = peut("finances");
  const demandes = useDemandes();
  const amendes = useAmendes();
  const seances = useSeances();
  const soldes = useSoldes(finances);
  const retards = useRetards(finances);
  const tours = useTours();
  const bilans = useBilans(peut("examiner"));
  const jour = aujourdhui();
  const actions: Action[] = [];

  const aDecider = (demandes.data ?? []).filter((d) => {
    const p = decisionPossible(d, moi, peut("examiner"), peut("accorder"));
    return p && !p.empeche;
  });
  if (aDecider.length)
    actions.push({
      icone: HandCoins,
      ton: "gold",
      titre: pluriel(aDecider.length, "demande à décider", "demandes à décider"),
      detail: `${fcfa(aDecider.reduce((t, d) => t + d.montant, 0))} demandés`,
      section: "demandes",
    });
  const signalees = (amendes.data ?? []).filter(
    (a) => a.statut === "signalee" && a.signale_par !== moi && a.membre_id !== moi,
  ).length;
  if (peut("examiner") && signalees)
    actions.push({
      icone: CircleAlert,
      ton: "rose",
      titre: pluriel(signalees, "amende à valider", "amendes à valider"),
      detail: "Signalées par le censeur",
      section: "amendes",
    });
  const passees = (seances.data ?? []).filter((s) => s.statut === "prevue" && s.date_seance < jour);
  if (peut("secretariat") && passees.length)
    actions.push({
      icone: CalendarDays,
      ton: "blue",
      titre: pluriel(passees.length, "réunion passée à confirmer", "réunions passées à confirmer"),
      detail: "Indiquez si elle a été tenue ou annulée",
      section: "reunions",
    });
  if (peut("secretariat") && seances.data && !prochaineSeance(seances.data))
    actions.push({
      icone: CalendarDays,
      ton: "blue",
      titre: "Aucune réunion à venir",
      detail: "Planifiez la prochaine",
      section: "reunions",
    });
  const enRetard = (soldes.data ?? []).filter((s) => s.actif && s.reste_a_cotiser > 0);
  if (enRetard.length)
    actions.push({
      icone: Clock3,
      ton: "rose",
      titre: pluriel(
        enRetard.length,
        "membre en retard de cotisation",
        "membres en retard de cotisation",
      ),
      detail: `${fcfa(enRetard.reduce((t, s) => t + s.reste_a_cotiser, 0))} à recevoir`,
      section: "membres",
    });
  if (retards.data?.length)
    actions.push({
      icone: HandCoins,
      ton: "rose",
      titre: pluriel(retards.data.length, "prêt en retard", "prêts en retard"),
      detail: retards.data.map((r) => r.nom_complet).join(", "),
      section: "demandes",
    });
  const suivant = [...(tours.data ?? [])]
    .sort((a, b) => b.cycle - a.cycle || a.ordre - b.ordre)
    .find((t) => t.operation_id === null);
  if (peut("accorder") && suivant && suivant.membre_id !== moi)
    actions.push({
      icone: Repeat2,
      ton: "gold",
      titre: "Prochaine cagnotte à remettre",
      detail: `Tour n° ${suivant.ordre} du cycle ${suivant.cycle}`,
      section: "tontine",
    });
  const dernierMois = debutMois(-1);
  const bilan = bilans.data?.find((b) => b.mois === dernierMois);
  if (peut("examiner") && bilans.data && bilan?.statut !== "valide")
    actions.push({
      icone: FileChartColumn,
      ton: "blue",
      titre: `Bilan de ${moisLong(dernierMois)}`,
      detail: bilan ? "Préparé, à valider" : "À préparer",
      section: "bilans",
    });

  return (
    <section className="panel awaiting-panel">
      <div className="panel-heading">
        <h2>
          À votre attention{" "}
          {actions.length > 0 && <span className="count-badge">{actions.length}</span>}
        </h2>
      </div>
      <Etat
        requete={demandes}
        vide={!actions.length}
        messageVide="Rien ne vous attend. Tout est à jour."
      >
        {actions.map((a) => (
          <Link
            key={a.titre}
            to="/$section"
            params={{ section: a.section }}
            className="attention-row"
          >
            <span className={`attention-icon ${a.ton}`}>
              <a.icone size={18} />
            </span>
            <div>
              <strong>{a.titre}</strong>
              <p>{a.detail}</p>
            </div>
            <ArrowRight size={17} />
          </Link>
        ))}
      </Etat>
    </section>
  );
}

function DernieresOperations() {
  const operations = useOperations();
  const lignes = (operations.data?.pages[0] ?? []).slice(0, 6);
  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>Dernières opérations</h2>
        <Link className="text-link" to="/$section" params={{ section: "finances" }}>
          Tout voir <ArrowRight size={14} />
        </Link>
      </div>
      <Etat requete={operations} vide={!lignes.length} messageVide="Aucune opération enregistrée.">
        <TableOperations lignes={lignes} />
      </Etat>
    </section>
  );
}

function ProchaineReunion() {
  const seances = useSeances();
  const s = prochaineSeance(seances.data);
  return (
    <section className="panel meeting-panel">
      <div className="panel-heading">
        <h2>Prochaine réunion</h2>
        <CalendarDays size={18} className="muted" />
      </div>
      <Etat requete={seances} vide={!s} messageVide="Aucune réunion planifiée.">
        {s && (
          <>
            <div className="meeting-date">
              <div>
                <strong>{versDate(s.date_seance).getDate()}</strong>
                <span>{moisCourt(s.date_seance).toUpperCase()}</span>
              </div>
              <span className="status neutral">{dansCombien(s.date_seance)}</span>
            </div>
            <h3>{s.titre || "Réunion de l'association"}</h3>
            <InfosSeance seance={s} />
            <Link to="/$section" params={{ section: "reunions" }} className="btn outline">
              Voir les réunions <ArrowRight size={15} />
            </Link>
          </>
        )}
      </Etat>
    </section>
  );
}

function DerniereAnnonce() {
  const annonces = useAnnonces();
  const a = annonces.data?.[0];
  return (
    <section className="panel">
      <div className="panel-heading">
        <h2>Dernière annonce</h2>
        <Link className="text-link" to="/$section" params={{ section: "annonces" }}>
          Tout voir <ArrowRight size={14} />
        </Link>
      </div>
      <Etat requete={annonces} vide={!a} messageVide="Aucune annonce publiée.">
        {a && (
          <div className="last-news">
            <strong>{a.titre}</strong>
            <small>{dateCourte(a.publie_le)}</small>
            {a.contenu && <p className="long-text clamp">{a.contenu}</p>}
          </div>
        )}
      </Etat>
    </section>
  );
}
