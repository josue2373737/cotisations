import { useState } from "react";
import { ArrowRight, Check, HandCoins, Plus, Send, X } from "lucide-react";
import {
  Avis,
  BoutonEnvoi,
  Champ,
  ChampMontant,
  Confirmation,
  Etat,
  Fenetre,
  Note,
  Onglets,
  PageVide,
  Personne,
  Statut,
} from "../coti-commun";
import { FormulaireOperation } from "./finances";
import { useVue } from "../coti-vue";
import {
  aujourdhui,
  dateCourte,
  dateHeure,
  fcfa,
  LIBELLE_DEMANDE,
  montant,
  STATUT_DEMANDE,
} from "@/lib/coti-format";
import { decisionPossible, etatEcheances } from "@/lib/coti-calculs";
import {
  appeler,
  useDemandes,
  useEcheances,
  useEcriture,
  useParametres,
  type Demande,
  type Parametres,
} from "@/lib/coti-donnees";

const EN_ATTENTE = ["soumise", "validee"];

export function Demandes() {
  const { moi, espaceMembre, peut } = useVue();
  const demandes = useDemandes(espaceMembre ? moi : undefined);
  const [filtre, setFiltre] = useState<string | null>(null);
  const [nouvelle, setNouvelle] = useState(false);
  const [ouverte, setOuverte] = useState<string | null>(null);
  const toutes = demandes.data ?? [];
  const aDecider = toutes.filter((d) => {
    const p = decisionPossible(d, moi, peut("examiner"), peut("accorder"));
    return p && !p.empeche;
  });
  const groupes: Record<string, Demande[]> = {
    decider: aDecider,
    attente: toutes.filter((d) => EN_ATTENTE.includes(d.statut)),
    cours: toutes.filter((d) => d.type === "pret" && d.statut === "accordee"),
    toutes,
  };
  const decideur = peut("examiner") || peut("accorder");
  const actif = filtre ?? (aDecider.length ? "decider" : "toutes");
  const visibles = groupes[actif] ?? toutes;
  const detail = toutes.find((d) => d.id === ouverte);

  return (
    <>
      <Avis>
        Chaque demande passe chez le commissaire aux comptes, puis chez le trésorier. L'argent ne
        sort de la caisse qu'après les deux accords.
      </Avis>
      <div className="section-bar">
        <Onglets
          valeur={actif}
          onChange={setFiltre}
          options={[
            ...(decideur
              ? [{ valeur: "decider", texte: "À décider", nombre: aDecider.length }]
              : []),
            { valeur: "attente", texte: "En attente" },
            { valeur: "cours", texte: "Prêts en cours" },
            { valeur: "toutes", texte: "Toutes" },
          ]}
        />
        <button className="btn primary" onClick={() => setNouvelle(true)}>
          <Plus size={16} />
          Nouvelle demande
        </button>
      </div>
      <Etat requete={demandes}>
        {visibles.length ? (
          <div className="request-grid">
            {visibles.map((d) => (
              <CarteDemande key={d.id} demande={d} onOuvrir={() => setOuverte(d.id)} />
            ))}
          </div>
        ) : (
          <PageVide icone={HandCoins} titre="Aucune demande ici">
            <p>
              {actif === "decider"
                ? "Vous n'avez rien à décider pour le moment."
                : "Les demandes apparaîtront ici dès qu'elles seront envoyées."}
            </p>
          </PageVide>
        )}
      </Etat>
      {nouvelle && <NouvelleDemande onClose={() => setNouvelle(false)} />}
      {detail && <DetailDemande demande={detail} onClose={() => setOuverte(null)} />}
    </>
  );
}

function CarteDemande({ demande: d, onOuvrir }: { demande: Demande; onOuvrir: () => void }) {
  const s = STATUT_DEMANDE[d.statut] ?? { texte: d.statut, ton: "neutre" as const };
  return (
    <section className="panel request-card">
      <Personne
        nom={d.demandeur ?? "Association"}
        detail={
          d.demandeur
            ? dateCourte(d.cree_le)
            : `Proposée par ${d.depose_par_nom} · ${dateCourte(d.cree_le)}`
        }
      />
      <div className="request-amount">
        <span className="type-tag loan">{LIBELLE_DEMANDE[d.type]}</span>
        <h2>
          {montant(d.montant)} <small>FCFA</small>
        </h2>
      </div>
      <p>{d.motif}</p>
      <div className="request-state">
        <Statut {...s} />
        {d.type === "pret" && d.statut === "accordee" && (
          <span className="muted">Reste {fcfa(d.reste_du)}</span>
        )}
      </div>
      <button className="btn outline" onClick={onOuvrir}>
        Voir le détail
        <ArrowRight size={15} />
      </button>
    </section>
  );
}

function DetailDemande({ demande: d, onClose }: { demande: Demande; onClose: () => void }) {
  const { moi, peut } = useVue();
  const [action, setAction] = useState<"accord" | "refus" | "retrait" | "rembourser" | null>(null);
  const decision = decisionPossible(d, moi, peut("examiner"), peut("accorder"));
  const pretAccorde = d.type === "pret" && ["accordee", "soldee"].includes(d.statut);
  const decider = useEcriture(
    ({ accord, motif }: { accord: boolean; motif: string }) =>
      appeler(decision!.etape === "commissaire" ? "decision_commissaire" : "decision_tresorier", {
        p_demande: d.id,
        p_accord: accord,
        p_motif: motif || null,
      }),
    {
      succes: (v) => (v.accord ? "Décision enregistrée." : "Refus enregistré."),
      fini: () => setAction(null),
    },
  );
  const retirer = useEcriture(() => appeler("annuler_demande", { p_demande: d.id }), {
    succes: "Demande retirée.",
    fini: () => setAction(null),
  });
  const s = STATUT_DEMANDE[d.statut] ?? { texte: d.statut, ton: "neutre" as const };

  if (action === "rembourser")
    return (
      <FormulaireOperation
        onClose={() => setAction(null)}
        depart={{
          type: "remboursement",
          membreId: d.membre_id!,
          cible: d.id,
          montant: d.reste_du ?? 0,
        }}
      />
    );
  if (action === "retrait")
    return (
      <Confirmation
        danger
        titre="Retirer cette demande ?"
        message="Elle ne sera pas examinée. Vous pourrez en envoyer une autre."
        bouton="Retirer la demande"
        enCours={retirer.isPending}
        onConfirmer={() => retirer.mutate(undefined)}
        onClose={() => setAction(null)}
      />
    );
  if (action && decision) {
    const accord = action === "accord";
    const sortie = accord && decision.etape === "tresorier";
    return (
      <Confirmation
        titre={
          accord
            ? sortie
              ? "Accorder et sortir l'argent ?"
              : "Valider la demande ?"
            : "Refuser la demande ?"
        }
        message={
          sortie
            ? `${fcfa(d.montant)} sortiront de la caisse pour ${d.demandeur ?? "l'association"}. Cette sortie ne s'annule pas.`
            : accord
              ? "La demande passera au trésorier, qui donnera l'accord final."
              : "La personne recevra votre explication."
        }
        bouton={accord ? (sortie ? "Accorder" : "Valider") : "Refuser"}
        danger={!accord}
        {...(accord ? {} : { motif: "Raison du refus" })}
        enCours={decider.isPending}
        onConfirmer={(motif) => decider.mutate({ accord, motif })}
        onClose={() => setAction(null)}
      />
    );
  }

  return (
    <Fenetre
      titre={`${LIBELLE_DEMANDE[d.type]} de ${fcfa(d.montant)}`}
      description={`${d.demandeur ?? "Association"} · demandé le ${dateCourte(d.cree_le)}${d.duree_mois ? ` · sur ${d.duree_mois} mois` : ""}`}
      onClose={onClose}
    >
      <div className="detail-body">
        <Statut {...s} />
        <p className="quote">{d.motif}</p>
        <ol className="steps">
          <Etape titre="Demande envoyée" qui={d.depose_par_nom} quand={d.cree_le} />
          <Etape
            titre={d.statut === "rejetee" ? "Refusée par le commissaire" : "Avis du commissaire"}
            qui={d.commissaire_nom}
            quand={d.comm_le}
            motif={d.comm_motif}
            refus={d.statut === "rejetee"}
          />
          {!["rejetee", "annulee"].includes(d.statut) && (
            <Etape
              titre={d.statut === "refusee" ? "Refusée par le trésorier" : "Accord du trésorier"}
              qui={d.tresorier_nom}
              quand={d.tres_le}
              motif={d.tres_motif}
              refus={d.statut === "refusee"}
            />
          )}
        </ol>
        {pretAccorde && <Echeancier demande={d} />}
        {decision?.empeche && <Note>{decision.empeche}</Note>}
        <div className="form-actions">
          {decision && !decision.empeche && (
            <>
              <button className="btn outline" onClick={() => setAction("refus")}>
                <X size={16} />
                Refuser
              </button>
              <button className="btn primary" onClick={() => setAction("accord")}>
                <Check size={16} />
                {decision.etape === "commissaire" ? "Valider" : "Accorder"}
              </button>
            </>
          )}
          {d.statut === "soumise" && d.depose_par === moi && (
            <button className="btn outline" onClick={() => setAction("retrait")}>
              Retirer ma demande
            </button>
          )}
          {d.type === "pret" && d.statut === "accordee" && peut("saisir") && (
            <button className="btn primary" onClick={() => setAction("rembourser")}>
              <Plus size={16} />
              Enregistrer un remboursement
            </button>
          )}
        </div>
      </div>
    </Fenetre>
  );
}

function Etape({
  titre,
  qui,
  quand,
  motif,
  refus,
}: {
  titre: string;
  qui: string | null;
  quand: string | null;
  motif?: string | null;
  refus?: boolean;
}) {
  return (
    <li className={quand ? (refus ? "refused" : "done") : ""}>
      <strong>{titre}</strong>
      <p>{quand ? `${qui ?? "—"} · ${dateHeure(quand)}` : "En attente"}</p>
      {motif && <p className="quote">{motif}</p>}
    </li>
  );
}

const ETAT_ECHEANCE = {
  payee: { texte: "Payée", ton: "bon" },
  partielle: { texte: "En partie", ton: "attention" },
  retard: { texte: "En retard", ton: "refus" },
  avenir: { texte: "À venir", ton: "neutre" },
} as const;

function Echeancier({ demande: d }: { demande: Demande }) {
  const echeances = useEcheances(d.id, true);
  const total = d.montant + d.interet_du;
  const rembourse = total - (d.reste_du ?? 0);
  return (
    <div>
      <dl className="figures">
        <div>
          <dt>
            Total à rembourser{d.interet_du ? ` (dont ${fcfa(d.interet_du)} d'intérêts)` : ""}
          </dt>
          <dd>{fcfa(total)}</dd>
        </div>
        <div>
          <dt>Déjà remboursé</dt>
          <dd>{fcfa(rembourse)}</dd>
        </div>
        <div>
          <dt>Reste dû</dt>
          <dd>{fcfa(d.reste_du)}</dd>
        </div>
      </dl>
      <Etat requete={echeances} vide={!echeances.data?.length}>
        <ul className="mini-list">
          {etatEcheances(echeances.data ?? [], rembourse, aujourdhui()).map((e) => (
            <li key={e.id}>
              <span>
                {fcfa(e.montant_du)} <small>le {dateCourte(e.date_echeance)}</small>
              </span>
              <Statut {...ETAT_ECHEANCE[e.etat]} />
            </li>
          ))}
        </ul>
      </Etat>
    </div>
  );
}

function interet(p: Parametres, somme: number, duree: number) {
  if (p.mode_interet === "aucun") return 0;
  return Math.round(
    (somme * p.taux_interet_pct * (p.mode_interet === "mensuel" ? duree : 1)) / 100,
  );
}

export function NouvelleDemande({ onClose }: { onClose: () => void }) {
  const { peut } = useVue();
  const parametres = useParametres();
  const p = parametres.data;
  const [type, setType] = useState("pret");
  const [somme, setSomme] = useState("");
  const [duree, setDuree] = useState("3");
  const [motif, setMotif] = useState("");
  const envoyer = useEcriture(
    () =>
      appeler("soumettre_demande", {
        p_type: type,
        p_montant: Number(somme),
        p_motif: motif,
        p_duree: type === "pret" ? Number(duree) : null,
      }),
    { succes: "Demande envoyée au commissaire aux comptes.", fini: onClose },
  );
  const types = ["pret", "aide", "secours", ...(peut("bureau") ? ["depense"] : [])];
  const interets = p ? interet(p, Number(somme || 0), Number(duree || 0)) : 0;

  return (
    <Fenetre
      titre="Nouvelle demande"
      description="Elle sera examinée par le commissaire aux comptes, puis par le trésorier."
      onClose={onClose}
    >
      <form
        className="demo-form"
        onSubmit={(e) => {
          e.preventDefault();
          envoyer.mutate(undefined);
        }}
      >
        <Champ titre="Type">
          <select value={type} onChange={(e) => setType(e.target.value)}>
            {types.map((t) => (
              <option key={t} value={t}>
                {LIBELLE_DEMANDE[t]}
              </option>
            ))}
          </select>
        </Champ>
        <div className={type === "pret" ? "form-pair" : ""}>
          <ChampMontant
            valeur={somme}
            onChange={setSomme}
            aide={
              type === "pret" && p && p.plafond_pret > 0
                ? `${fcfa(p.plafond_pret)} au maximum`
                : undefined
            }
          />
          {type === "pret" && (
            <Champ titre="Durée (mois)" aide={p && `${p.duree_max_mois} mois au maximum`}>
              <input
                required
                type="number"
                inputMode="numeric"
                min={1}
                max={p?.duree_max_mois}
                value={duree}
                onChange={(e) => setDuree(e.target.value)}
              />
            </Champ>
          )}
        </div>
        <Champ titre="Raison de la demande">
          <textarea required value={motif} onChange={(e) => setMotif(e.target.value)} />
        </Champ>
        {type === "pret" && p && Number(somme) > 0 && (
          <Note>
            À rembourser : <strong>{fcfa(Number(somme) + interets)}</strong>
            {interets > 0 && `, dont ${fcfa(interets)} d'intérêts`}, soit environ{" "}
            {fcfa(Math.floor((Number(somme) + interets) / Math.max(1, Number(duree || 1))))} par
            mois.
          </Note>
        )}
        <BoutonEnvoi enCours={envoyer.isPending} icone={Send}>
          Envoyer la demande
        </BoutonEnvoi>
      </form>
    </Fenetre>
  );
}
