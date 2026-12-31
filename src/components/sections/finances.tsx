import { useState, type FormEvent } from "react";
import { Check, Download, ListChecks, Plus, Undo2 } from "lucide-react";
import { toast } from "sonner";
import {
  Avis,
  BoutonEnvoi,
  Champ,
  ChampMontant,
  Confirmation,
  Etat,
  Fenetre,
  Filtre,
  Mouvement,
  Note,
  Personne,
  Statut,
  VoirPlus,
} from "../coti-commun";
import { useVue } from "../coti-vue";
import {
  aujourdhui,
  dateCourte,
  debutMois,
  fcfa,
  LIBELLE_OPERATION,
  montant,
} from "@/lib/coti-format";
import {
  appeler,
  toutesLesOperations,
  useAmendes,
  useCaisse,
  useCotisationsSeance,
  useDemandes,
  useEcriture,
  useMembres,
  useOperations,
  useParametres,
  useSeances,
  type FiltreOperations,
  type Operation,
} from "@/lib/coti-donnees";
import { exporterExcel } from "@/lib/coti-export";

const PERIODES = [
  { valeur: "", texte: "Toutes les dates" },
  { valeur: "0", texte: "Ce mois-ci" },
  { valeur: "-1", texte: "Le mois dernier" },
  { valeur: "annee", texte: "Cette année" },
];

function bornes(periode: string): Pick<FiltreOperations, "du" | "au"> {
  if (!periode) return {};
  if (periode === "annee") return { du: `${new Date().getFullYear()}-01-01` };
  const decalage = Number(periode);
  if (decalage === 0) return { du: debutMois(0) };
  const fin = new Date();
  fin.setDate(0);
  return {
    du: debutMois(decalage),
    au: `${debutMois(decalage).slice(0, 8)}${String(fin.getDate()).padStart(2, "0")}`,
  };
}

export function Finances() {
  const { peut } = useVue();
  const [type, setType] = useState("");
  const [membre, setMembre] = useState("");
  const [periode, setPeriode] = useState("");
  const [ouvert, setOuvert] = useState<"operation" | "seance" | null>(null);
  const [annulation, setAnnulation] = useState<Operation | null>(null);
  const [exportEnCours, setExportEnCours] = useState(false);
  const membres = useMembres();
  const caisse = useCaisse(true);
  const filtre: FiltreOperations = {
    ...(type && { type }),
    ...(membre && { membreId: membre }),
    ...bornes(periode),
  };
  const operations = useOperations(filtre);
  const lignes = operations.data?.pages.flat() ?? [];
  const annuler = useEcriture(
    (motif: string) =>
      appeler("annuler_operation", { p_operation: annulation!.id, p_motif: motif }),
    { succes: "Opération annulée.", fini: () => setAnnulation(null) },
  );

  async function exporter() {
    setExportEnCours(true);
    try {
      await exporterExcel("coti-operations", "Opérations", await toutesLesOperations(filtre), [
        { titre: "N°", valeur: (o) => o.id, largeur: 8 },
        { titre: "Date", valeur: (o) => new Date(o.cree_le), largeur: 12 },
        { titre: "Type", valeur: (o) => LIBELLE_OPERATION[o.type] ?? o.type },
        { titre: "Membre", valeur: (o) => o.membre_nom ?? "Association", largeur: 28 },
        { titre: "Entrée", valeur: (o) => (o.sens > 0 ? o.montant : null) },
        { titre: "Sortie", valeur: (o) => (o.sens < 0 ? o.montant : null) },
        { titre: "Motif", valeur: (o) => o.motif, largeur: 36 },
        { titre: "Saisi par", valeur: (o) => o.saisi_par_nom, largeur: 24 },
        { titre: "Annulée", valeur: (o) => (o.annulee ? "Oui" : "") },
      ]);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setExportEnCours(false);
    }
  }

  return (
    <>
      <div className="stats-summary two">
        <div>
          <p>Caisse disponible</p>
          <h2>
            {caisse.data ? montant(caisse.data.solde) : "…"} <small>FCFA</small>
          </h2>
        </div>
        {peut("saisir") && (
          <div className="quick-actions">
            <button className="btn primary" onClick={() => setOuvert("seance")}>
              <ListChecks size={16} />
              Cotisations d'une séance
            </button>
            <button className="btn outline" onClick={() => setOuvert("operation")}>
              <Plus size={16} />
              Autre entrée d'argent
            </button>
          </div>
        )}
      </div>
      <Avis>
        Une opération enregistrée ne se modifie pas et ne s'efface pas. Une erreur se corrige par
        une annulation avec un motif.
      </Avis>
      <div className="filters">
        <Filtre titre="Période" valeur={periode} onChange={setPeriode} options={PERIODES} />
        <Filtre
          titre="Type"
          valeur={type}
          onChange={setType}
          options={[
            { valeur: "", texte: "Tous les types" },
            ...Object.entries(LIBELLE_OPERATION).map(([valeur, texte]) => ({ valeur, texte })),
          ]}
        />
        <Filtre
          titre="Membre"
          valeur={membre}
          onChange={setMembre}
          options={[
            { valeur: "", texte: "Tous les membres" },
            ...(membres.data ?? []).map((m) => ({ valeur: m.id, texte: m.nom_complet })),
          ]}
        />
      </div>
      <section className="panel">
        <div className="panel-heading">
          <h2>Journal des opérations</h2>
          <button
            className="btn outline"
            disabled={exportEnCours || !lignes.length}
            onClick={() => void exporter()}
          >
            <Download size={15} />
            {exportEnCours ? "Export…" : "Exporter Excel"}
          </button>
        </div>
        <Etat
          requete={operations}
          vide={!lignes.length}
          messageVide="Aucune opération pour ce choix."
        >
          <TableOperations
            lignes={lignes}
            {...(peut("saisir") ? { onAnnuler: setAnnulation } : {})}
          />
          <VoirPlus requete={operations} />
        </Etat>
      </section>
      {ouvert === "operation" && <FormulaireOperation onClose={() => setOuvert(null)} />}
      {ouvert === "seance" && <CotisationsSeance onClose={() => setOuvert(null)} />}
      {annulation && (
        <Confirmation
          danger
          titre="Annuler cette opération ?"
          message={`${LIBELLE_OPERATION[annulation.type]} de ${fcfa(annulation.montant)}${annulation.membre_nom ? ` · ${annulation.membre_nom}` : ""}. L'opération reste visible, avec son annulation.`}
          bouton="Annuler l'opération"
          motif="Raison de l'annulation"
          enCours={annuler.isPending}
          onConfirmer={(m) => annuler.mutate(m)}
          onClose={() => setAnnulation(null)}
        />
      )}
    </>
  );
}

export function TableOperations({
  lignes,
  onAnnuler,
  sansMembre,
}: {
  lignes: Operation[];
  onAnnuler?: (o: Operation) => void;
  sansMembre?: boolean;
}) {
  return (
    <div className="table-scroll">
      <table className={`operations-table as-cards ${sansMembre ? "solo" : ""}`}>
        <thead>
          <tr>
            {!sansMembre && <th>Membre</th>}
            <th>Type</th>
            <th>Date</th>
            <th className="align-right">Montant</th>
            <th>Précisions</th>
            {onAnnuler && <th />}
          </tr>
        </thead>
        <tbody>
          {lignes.map((o) => (
            <tr key={o.id} className={o.annulee ? "cancelled" : ""}>
              {!sansMembre && (
                <td>
                  <Personne nom={o.membre_nom ?? "Association"} />
                </td>
              )}
              <td className="c-type">
                <span className={`type-tag ${o.sens < 0 ? "loan" : ""}`}>
                  {LIBELLE_OPERATION[o.type] ?? o.type}
                </span>
              </td>
              <td className="c-date muted">{dateCourte(o.cree_le)}</td>
              <td className="c-montant align-right">
                <Mouvement sens={o.sens} valeur={o.montant} />
              </td>
              <td className={`c-note wrap ${o.annulee || o.motif ? "" : "c-vide"}`}>
                {o.annulee && <Statut texte="Annulée" ton="refus" />} {o.motif}
              </td>
              {onAnnuler && (
                <td className={`c-action align-right ${o.sens > 0 && !o.annulee ? "" : "c-vide"}`}>
                  {o.sens > 0 && !o.annulee && (
                    <button className="text-link" onClick={() => onAnnuler(o)}>
                      <Undo2 size={14} />
                      Annuler
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Pointage d'une séance : on coche les membres qui ont payé, tout s'enregistre d'un coup. */
function CotisationsSeance({ onClose }: { onClose: () => void }) {
  const seances = useSeances();
  const membres = useMembres();
  const parametres = useParametres();
  const possibles = (seances.data ?? []).filter((s) => s.statut !== "annulee");
  const jour = aujourdhui();
  const [choix, setChoix] = useState("");
  // Par défaut : la dernière séance passée (ou celle du jour).
  const seance =
    possibles.find((s) => s.id === choix) ??
    possibles.find((s) => s.date_seance <= jour) ??
    possibles.at(-1);
  const deja = useCotisationsSeance(seance?.id ?? "");
  const [coches, setCoches] = useState<Set<string>>(new Set());
  const [somme, setSomme] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const du = seance?.montant_cotisation ?? parametres.data?.cotisation_seance ?? 0;
  const valeur = somme ?? (du ? String(du) : "");
  const jourSaisi = date ?? (seance && seance.date_seance < jour ? seance.date_seance : jour);
  const paye = (id: string) => deja.data?.some((d) => d.membre_id === id) ?? false;
  const actifs = (membres.data ?? []).filter((m) => m.actif);
  const aCocher = actifs.filter((m) => !paye(m.id));
  const retenus = aCocher.filter((m) => coches.has(m.id));
  const enregistrer = useEcriture(
    () =>
      appeler("saisir_cotisations_seance", {
        p_seance: seance!.id,
        p_membres: retenus.map((m) => m.id),
        p_montant: Number(valeur),
        p_date: jourSaisi,
      }),
    { succes: "Cotisations enregistrées.", fini: onClose },
  );
  const basculer = (id: string) =>
    setCoches((c) => {
      const n = new Set(c);
      if (!n.delete(id)) n.add(id);
      return n;
    });

  return (
    <Fenetre
      titre="Cotisations d'une séance"
      description="Cochez les membres qui ont payé. Chacun reçoit une notification."
      onClose={onClose}
    >
      <Etat
        requete={seances}
        vide={!seance}
        messageVide="Aucune séance n'est encore planifiée. Le secrétaire la crée dans « Réunions & rapports »."
      >
        <form
          className="demo-form"
          onSubmit={(e) => {
            e.preventDefault();
            enregistrer.mutate(undefined);
          }}
        >
          <Champ titre="Séance">
            <select
              value={seance?.id ?? ""}
              onChange={(e) => {
                setChoix(e.target.value);
                setCoches(new Set());
                setSomme(null);
                setDate(null);
              }}
            >
              {possibles.map((s) => (
                <option key={s.id} value={s.id}>
                  {dateCourte(s.date_seance)}
                  {s.lieu ? ` · ${s.lieu}` : ""}
                </option>
              ))}
            </select>
          </Champ>
          <div className="form-pair">
            <ChampMontant titre="Montant par membre" valeur={valeur} onChange={setSomme} />
            <Champ titre="Date du paiement">
              <input
                type="date"
                required
                max={jour}
                value={jourSaisi}
                onChange={(e) => setDate(e.target.value)}
              />
            </Champ>
          </div>
          <fieldset className="check-list">
            <legend>
              Membres ({retenus.length} coché{retenus.length > 1 ? "s" : ""})
            </legend>
            {aCocher.length > 0 && (
              <button
                type="button"
                className="text-link"
                onClick={() =>
                  setCoches(
                    retenus.length === aCocher.length
                      ? new Set()
                      : new Set(aCocher.map((m) => m.id)),
                  )
                }
              >
                {retenus.length === aCocher.length ? "Tout décocher" : "Tout cocher"}
              </button>
            )}
            {actifs.map((m) => (
              <label key={m.id} className={paye(m.id) ? "done" : ""}>
                <input
                  type="checkbox"
                  disabled={paye(m.id) || deja.isPending}
                  checked={paye(m.id) || coches.has(m.id)}
                  onChange={() => basculer(m.id)}
                />
                <span>{m.nom_complet}</span>
                {paye(m.id) && <small>Déjà enregistré</small>}
              </label>
            ))}
          </fieldset>
          <Note>
            Total : <strong>{fcfa(retenus.length * Number(valeur || 0))}</strong>. L'argent est
            remis hors de l'application.
          </Note>
          <BoutonEnvoi
            enCours={enregistrer.isPending}
            icone={Check}
            desactive={!retenus.length || !deja.data}
          >
            Enregistrer {retenus.length} cotisation{retenus.length > 1 ? "s" : ""}
          </BoutonEnvoi>
        </form>
      </Etat>
    </Fenetre>
  );
}

const ENTREES = [
  { valeur: "cotisation", texte: "Cotisation" },
  { valeur: "remboursement", texte: "Remboursement d'un prêt" },
  { valeur: "amende", texte: "Paiement d'une amende" },
  { valeur: "recette", texte: "Autre recette (don, solde de départ…)" },
];

export function FormulaireOperation({
  onClose,
  depart,
}: {
  onClose: () => void;
  depart?: { type: string; membreId: string; cible: string; montant: number };
}) {
  const membres = useMembres();
  const seances = useSeances();
  const demandes = useDemandes();
  const amendes = useAmendes();
  const [type, setType] = useState(depart?.type ?? "cotisation");
  const [membre, setMembre] = useState(depart?.membreId ?? "");
  const [cible, setCible] = useState(depart?.cible ?? "");
  const [somme, setSomme] = useState(depart ? String(depart.montant) : "");
  const [seance, setSeance] = useState("");
  const [motif, setMotif] = useState("");
  const [date, setDate] = useState(aujourdhui());

  const prets = (demandes.data ?? []).filter(
    (d) => d.type === "pret" && d.statut === "accordee" && d.membre_id === membre,
  );
  const impayees = (amendes.data ?? []).filter(
    (a) => a.statut === "validee" && a.membre_id === membre,
  );
  const pret = prets.find((d) => d.id === cible) ?? prets[0];
  const amende = impayees.find((a) => a.id === cible) ?? impayees[0];
  const bloque =
    (type === "remboursement" && !pret) ||
    (type === "amende" && !amende) ||
    (type !== "recette" && !membre);

  const enregistrer = useEcriture(
    () =>
      type === "amende"
        ? appeler("payer_amende", { p_amende: amende!.id })
        : appeler("saisir_operation", {
            p_membre: membre || null,
            p_type: type,
            p_montant: Number(somme),
            p_seance: type === "cotisation" && seance ? seance : null,
            p_motif: motif || null,
            p_demande: type === "remboursement" ? pret!.id : null,
            p_date: date,
          }),
    { succes: "Opération enregistrée.", fini: onClose },
  );
  function envoyer(e: FormEvent) {
    e.preventDefault();
    enregistrer.mutate(undefined);
  }

  return (
    <Fenetre
      titre="Enregistrer une entrée d'argent"
      description="Les sorties passent toujours par une demande accordée ou par le tour de tontine."
      onClose={onClose}
    >
      <form className="demo-form" onSubmit={envoyer}>
        <Champ titre="Type">
          <select value={type} onChange={(e) => setType(e.target.value)}>
            {ENTREES.map((t) => (
              <option key={t.valeur} value={t.valeur}>
                {t.texte}
              </option>
            ))}
          </select>
        </Champ>
        <Champ titre={type === "recette" ? "Membre (facultatif)" : "Membre"}>
          <select
            required={type !== "recette"}
            value={membre}
            onChange={(e) => {
              setMembre(e.target.value);
              setCible("");
            }}
          >
            <option value="">{type === "recette" ? "Aucun : l'association" : "Choisir…"}</option>
            {(membres.data ?? [])
              .filter((m) => m.actif)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nom_complet}
                </option>
              ))}
          </select>
        </Champ>
        {type === "remboursement" &&
          membre &&
          (prets.length ? (
            <Champ titre="Prêt" aide={`Reste à rembourser : ${fcfa(pret?.reste_du)}`}>
              <select value={pret?.id ?? ""} onChange={(e) => setCible(e.target.value)}>
                {prets.map((d) => (
                  <option key={d.id} value={d.id}>
                    {fcfa(d.montant)} du {dateCourte(d.cree_le)}
                  </option>
                ))}
              </select>
            </Champ>
          ) : (
            <Note>Ce membre n'a pas de prêt en cours.</Note>
          ))}
        {type === "amende" &&
          membre &&
          (impayees.length ? (
            <Champ titre="Amende" aide="Une amende se règle en une seule fois.">
              <select value={amende?.id ?? ""} onChange={(e) => setCible(e.target.value)}>
                {impayees.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.motif} · {fcfa(a.montant)}
                  </option>
                ))}
              </select>
            </Champ>
          ) : (
            <Note>Ce membre n'a pas d'amende à payer.</Note>
          ))}
        {type === "cotisation" && (
          <Champ
            titre="Séance (facultatif)"
            aide="Laissez vide pour une avance. Une séance ne peut pas être payée deux fois."
          >
            <select value={seance} onChange={(e) => setSeance(e.target.value)}>
              <option value="">Avance, sans séance</option>
              {(seances.data ?? [])
                .filter((s) => s.statut !== "annulee")
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {dateCourte(s.date_seance)}
                    {s.lieu ? ` · ${s.lieu}` : ""}
                  </option>
                ))}
            </select>
          </Champ>
        )}
        {type !== "amende" && (
          <>
            <div className="form-pair">
              <ChampMontant valeur={somme} onChange={setSomme} />
              <Champ titre="Date du paiement">
                <input
                  type="date"
                  required
                  max={aujourdhui()}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </Champ>
            </div>
            <Champ titre="Commentaire (facultatif)">
              <input value={motif} onChange={(e) => setMotif(e.target.value)} />
            </Champ>
          </>
        )}
        <BoutonEnvoi enCours={enregistrer.isPending} icone={Check} desactive={bloque}>
          Enregistrer
        </BoutonEnvoi>
      </form>
    </Fenetre>
  );
}
