import { useState } from "react";
import { ArrowDown, ArrowUp, Check, HandCoins, Pencil, Repeat2, X } from "lucide-react";
import {
  BoutonEnvoi,
  Champ,
  ChampMontant,
  Etat,
  Fenetre,
  Note,
  Onglets,
  PageVide,
  Personne,
  Statut,
} from "../coti-commun";
import { useVue } from "../coti-vue";
import { dateCourte, fcfa } from "@/lib/coti-format";
import {
  appeler,
  useCaisse,
  useEcriture,
  useMembres,
  useNoms,
  useSeances,
  useTours,
  type Tour,
} from "@/lib/coti-donnees";

export function Tontine() {
  const { moi, peut } = useVue();
  const tours = useTours();
  const seances = useSeances();
  const nom = useNoms();
  const [choix, setChoix] = useState<string | null>(null);
  const [ordre, setOrdre] = useState<number | null>(null);
  const [versement, setVersement] = useState<Tour | null>(null);
  const cycles = [...new Set((tours.data ?? []).map((t) => t.cycle))].sort((a, b) => b - a);
  const cycle = choix ? Number(choix) : cycles[0];
  const lignes = (tours.data ?? []).filter((t) => t.cycle === cycle);
  const suivant = lignes.find((t) => t.operation_id === null);
  const commence = lignes.some((t) => t.operation_id !== null);
  const termine = lignes.length > 0 && !suivant;
  const seance = (id: string | null) => seances.data?.find((s) => s.id === id);

  return (
    <>
      <div className="section-bar">
        {cycles.length > 1 ? (
          <Onglets
            valeur={String(cycle)}
            onChange={setChoix}
            options={cycles.map((c) => ({ valeur: String(c), texte: `Cycle ${c}` }))}
          />
        ) : (
          <span />
        )}
        {peut("examiner") && tours.data && (!cycles.length || (termine && cycle === cycles[0])) && (
          <button className="btn primary" onClick={() => setOrdre((cycles[0] ?? 0) + 1)}>
            <Repeat2 size={16} />
            {cycles.length ? "Commencer un nouveau cycle" : "Fixer l'ordre du tour"}
          </button>
        )}
      </div>
      <Etat requete={tours}>
        {lignes.length ? (
          <section className="panel">
            <div className="panel-heading">
              <h2>
                Cycle {cycle}{" "}
                <span className="count-badge">
                  {lignes.filter((t) => t.operation_id !== null).length} / {lignes.length}
                </span>
              </h2>
              {peut("examiner") && !commence && (
                <button className="btn outline" onClick={() => setOrdre(cycle!)}>
                  <Pencil size={15} />
                  Modifier l'ordre
                </button>
              )}
            </div>
            {lignes.map((t) => (
              <div className="list-row" key={t.id}>
                <span className="tour-number">{t.ordre}</span>
                <Personne
                  nom={nom(t.membre_id)}
                  detail={
                    t.operation_id !== null
                      ? `${fcfa(t.montant_cagnotte)}${seance(t.seance_id) ? ` · séance du ${dateCourte(seance(t.seance_id)!.date_seance)}` : ""}`
                      : undefined
                  }
                />
                {t.operation_id !== null ? (
                  <Statut texte="Cagnotte remise" ton="bon" />
                ) : t.id === suivant?.id ? (
                  <Statut texte="Prochain bénéficiaire" ton="attention" />
                ) : (
                  <Statut texte="À venir" ton="neutre" />
                )}
                {peut("accorder") &&
                  t.id === suivant?.id &&
                  (t.membre_id === moi ? (
                    <span className="muted">Une autre personne doit vous la remettre.</span>
                  ) : (
                    <button className="btn primary" onClick={() => setVersement(t)}>
                      <HandCoins size={15} />
                      Remettre la cagnotte
                    </button>
                  ))}
              </div>
            ))}
          </section>
        ) : (
          <PageVide icone={Repeat2} titre="L'ordre du tour n'est pas encore fixé">
            <p>Le commissaire aux comptes ou le président choisit l'ordre de passage.</p>
          </PageVide>
        )}
      </Etat>
      {ordre !== null && (
        <OrdreDuTour
          cycle={ordre}
          depart={(tours.data ?? []).filter((t) => t.cycle === ordre).map((t) => t.membre_id)}
          onClose={() => {
            setOrdre(null);
            setChoix(null);
          }}
        />
      )}
      {versement && (
        <VerserCagnotte
          tour={versement}
          nom={nom(versement.membre_id)}
          onClose={() => setVersement(null)}
        />
      )}
    </>
  );
}

function OrdreDuTour({
  cycle,
  depart,
  onClose,
}: {
  cycle: number;
  depart: string[];
  onClose: () => void;
}) {
  const membres = useMembres();
  const nom = useNoms();
  const actifs = (membres.data ?? []).filter((m) => m.actif);
  const [choisis, setChoisis] = useState<string[] | null>(null);
  const ordre = choisis ?? (depart.length ? depart : actifs.map((m) => m.id));
  const absents = actifs.filter((m) => !ordre.includes(m.id));
  const enregistrer = useEcriture(
    () => appeler("definir_ordre_tour", { p_cycle: cycle, p_membres: ordre }),
    { succes: "Ordre du tour enregistré.", fini: onClose },
  );
  const deplacer = (i: number, d: number) => {
    const n = [...ordre];
    [n[i], n[i + d]] = [n[i + d]!, n[i]!];
    setChoisis(n);
  };
  return (
    <Fenetre
      titre={`Ordre du cycle ${cycle}`}
      description="L'ordre ne peut plus changer après la première cagnotte remise."
      onClose={onClose}
    >
      <Etat requete={membres} vide={!actifs.length}>
        <form
          className="demo-form"
          onSubmit={(e) => {
            e.preventDefault();
            enregistrer.mutate(undefined);
          }}
        >
          <ol className="order-list">
            {ordre.map((id, i) => (
              <li key={id}>
                <span className="tour-number">{i + 1}</span>
                <span>{nom(id)}</span>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Monter ${nom(id)}`}
                  disabled={i === 0}
                  onClick={() => deplacer(i, -1)}
                >
                  <ArrowUp size={17} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Descendre ${nom(id)}`}
                  disabled={i === ordre.length - 1}
                  onClick={() => deplacer(i, 1)}
                >
                  <ArrowDown size={17} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Retirer ${nom(id)} du tour`}
                  onClick={() => setChoisis(ordre.filter((x) => x !== id))}
                >
                  <X size={17} />
                </button>
              </li>
            ))}
          </ol>
          {absents.length > 0 && (
            <Champ titre="Ajouter un membre">
              <select
                value=""
                onChange={(e) => e.target.value && setChoisis([...ordre, e.target.value])}
              >
                <option value="">Choisir…</option>
                {absents.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nom_complet}
                  </option>
                ))}
              </select>
            </Champ>
          )}
          <BoutonEnvoi enCours={enregistrer.isPending} icone={Check} desactive={!ordre.length}>
            Enregistrer l'ordre
          </BoutonEnvoi>
        </form>
      </Etat>
    </Fenetre>
  );
}

function VerserCagnotte({ tour, nom, onClose }: { tour: Tour; nom: string; onClose: () => void }) {
  const seances = useSeances();
  const caisse = useCaisse(true);
  const [somme, setSomme] = useState("");
  const possibles = (seances.data ?? []).filter((s) => s.statut !== "annulee");
  const [choix, setChoix] = useState<string | null>(null);
  const seance = choix ?? possibles.find((s) => s.statut === "tenue")?.id ?? "";
  const verser = useEcriture(
    () =>
      appeler("verser_cagnotte", {
        p_tour: tour.id,
        p_seance: seance || null,
        p_montant: Number(somme),
      }),
    { succes: `Cagnotte remise à ${nom}.`, fini: onClose },
  );
  return (
    <Fenetre
      titre="Remettre la cagnotte"
      description={`Tour n° ${tour.ordre} · ${nom}`}
      onClose={onClose}
    >
      <form
        className="demo-form"
        onSubmit={(e) => {
          e.preventDefault();
          verser.mutate(undefined);
        }}
      >
        <ChampMontant
          titre="Montant de la cagnotte (FCFA)"
          valeur={somme}
          onChange={setSomme}
          aide={caisse.data && `Caisse disponible : ${fcfa(caisse.data.solde)}`}
        />
        <Champ titre="Séance">
          <select value={seance} onChange={(e) => setChoix(e.target.value)}>
            <option value="">Hors séance</option>
            {possibles.map((s) => (
              <option key={s.id} value={s.id}>
                {dateCourte(s.date_seance)}
                {s.lieu ? ` · ${s.lieu}` : ""}
              </option>
            ))}
          </select>
        </Champ>
        <Note>La cagnotte sort de la caisse. Cette sortie ne s'annule pas.</Note>
        <BoutonEnvoi enCours={verser.isPending} icone={HandCoins}>
          Remettre la cagnotte
        </BoutonEnvoi>
      </form>
    </Fenetre>
  );
}
