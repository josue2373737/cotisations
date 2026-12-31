import { useState } from "react";
import { Check, CircleAlert, Plus } from "lucide-react";
import {
  BoutonEnvoi,
  Champ,
  ChampMontant,
  Confirmation,
  Etat,
  Fenetre,
  PageVide,
  Personne,
  Statut,
} from "../coti-commun";
import { useVue } from "../coti-vue";
import { dateCourte, fcfa, STATUT_AMENDE } from "@/lib/coti-format";
import {
  appeler,
  useAmendes,
  useEcriture,
  useMembres,
  useNoms,
  useParametres,
  useSeances,
  type Amende,
} from "@/lib/coti-donnees";

type Decision = { amende: Amende; action: "valider" | "rejeter" | "payer" };
const TEXTES = {
  valider: { titre: "Valider cette amende ?", bouton: "Valider", succes: "Amende validée." },
  rejeter: { titre: "Rejeter cette amende ?", bouton: "Rejeter", succes: "Amende rejetée." },
  payer: {
    titre: "Enregistrer le paiement ?",
    bouton: "Enregistrer le paiement",
    succes: "Paiement enregistré.",
  },
};

export function Amendes() {
  const { moi, espaceMembre, peut } = useVue();
  const amendes = useAmendes(espaceMembre || !peut("amendes") ? moi : undefined);
  const nom = useNoms();
  const [signaler, setSignaler] = useState(false);
  const [decision, setDecision] = useState<Decision | null>(null);
  const agir = useEcriture(
    ({ amende, action }: Decision) =>
      action === "payer"
        ? appeler("payer_amende", { p_amende: amende.id })
        : appeler("decision_amende", { p_amende: amende.id, p_accord: action === "valider" }),
    { succes: (v) => TEXTES[v.action].succes, fini: () => setDecision(null) },
  );
  const lignes = amendes.data ?? [];

  return (
    <>
      {peut("signaler") && (
        <div className="section-bar">
          <span />
          <button className="btn primary" onClick={() => setSignaler(true)}>
            <Plus size={16} />
            Signaler une amende
          </button>
        </div>
      )}
      <Etat requete={amendes}>
        {lignes.length ? (
          <section className="panel">
            {lignes.map((a) => {
              const enCause = a.signale_par === moi || a.membre_id === moi;
              return (
                <div className="list-row" key={a.id}>
                  <Personne
                    nom={nom(a.membre_id)}
                    detail={`${a.motif} · ${dateCourte(a.cree_le)}`}
                  />
                  <strong>{fcfa(a.montant)}</strong>
                  <Statut {...(STATUT_AMENDE[a.statut] ?? { texte: a.statut, ton: "neutre" })} />
                  {a.statut === "signalee" &&
                    peut("examiner") &&
                    (enCause ? (
                      <span className="muted">Une autre personne doit valider.</span>
                    ) : (
                      <div className="row-actions">
                        <button
                          className="btn outline"
                          onClick={() => setDecision({ amende: a, action: "rejeter" })}
                        >
                          Rejeter
                        </button>
                        <button
                          className="btn primary"
                          onClick={() => setDecision({ amende: a, action: "valider" })}
                        >
                          Valider
                        </button>
                      </div>
                    ))}
                  {a.statut === "validee" && peut("saisir") && (
                    <button
                      className="btn outline"
                      onClick={() => setDecision({ amende: a, action: "payer" })}
                    >
                      <Check size={15} />
                      Payée
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        ) : (
          <PageVide icone={CircleAlert} titre="Aucune amende">
            <p>
              {espaceMembre
                ? "Vous n'avez aucune amende. Continuez comme ça !"
                : "Les amendes signalées apparaîtront ici."}
            </p>
          </PageVide>
        )}
      </Etat>
      {signaler && <SignalerAmende onClose={() => setSignaler(false)} />}
      {decision && (
        <Confirmation
          titre={TEXTES[decision.action].titre}
          message={`${nom(decision.amende.membre_id)} · ${decision.amende.motif} · ${fcfa(decision.amende.montant)}`}
          bouton={TEXTES[decision.action].bouton}
          danger={decision.action === "rejeter"}
          enCours={agir.isPending}
          onConfirmer={() => agir.mutate(decision)}
          onClose={() => setDecision(null)}
        />
      )}
    </>
  );
}

const AUTRE = "__autre";

function SignalerAmende({ onClose }: { onClose: () => void }) {
  const membres = useMembres();
  const seances = useSeances();
  const parametres = useParametres();
  const bareme = parametres.data?.bareme_amendes ?? [];
  const [membre, setMembre] = useState("");
  const [choix, setChoix] = useState<string | null>(null);
  const [libre, setLibre] = useState("");
  const [somme, setSomme] = useState("");
  const [seance, setSeance] = useState("");
  const motif = choix ?? bareme[0]?.motif ?? AUTRE;
  const auBareme = bareme.find((b) => b.motif === motif);
  const envoyer = useEcriture(
    () =>
      appeler("signaler_amende", {
        p_membre: membre,
        p_motif: auBareme ? auBareme.motif : libre,
        p_montant: auBareme ? auBareme.montant : Number(somme),
        p_seance: seance || null,
      }),
    { succes: "Amende signalée au commissaire aux comptes.", fini: onClose },
  );
  return (
    <Fenetre
      titre="Signaler une amende"
      description="Le commissaire aux comptes la valide avant qu'elle soit due."
      onClose={onClose}
    >
      <form
        className="demo-form"
        onSubmit={(e) => {
          e.preventDefault();
          envoyer.mutate(undefined);
        }}
      >
        <Champ titre="Membre">
          <select required value={membre} onChange={(e) => setMembre(e.target.value)}>
            <option value="">Choisir…</option>
            {(membres.data ?? [])
              .filter((m) => m.actif)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nom_complet}
                </option>
              ))}
          </select>
        </Champ>
        <Champ titre="Motif">
          <select value={motif} onChange={(e) => setChoix(e.target.value)}>
            {bareme.map((b) => (
              <option key={b.motif} value={b.motif}>
                {b.motif} · {fcfa(b.montant)}
              </option>
            ))}
            <option value={AUTRE}>Autre motif…</option>
          </select>
        </Champ>
        {!auBareme && (
          <>
            <Champ titre="Précisez le motif">
              <input required value={libre} onChange={(e) => setLibre(e.target.value)} />
            </Champ>
            <ChampMontant valeur={somme} onChange={setSomme} />
          </>
        )}
        <Champ titre="Séance (facultatif)">
          <select value={seance} onChange={(e) => setSeance(e.target.value)}>
            <option value="">Aucune</option>
            {(seances.data ?? [])
              .filter((s) => s.statut !== "annulee")
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {dateCourte(s.date_seance)}
                </option>
              ))}
          </select>
        </Champ>
        <BoutonEnvoi enCours={envoyer.isPending} icone={CircleAlert}>
          Signaler
        </BoutonEnvoi>
      </form>
    </Fenetre>
  );
}
