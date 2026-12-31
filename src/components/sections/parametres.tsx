import { useState } from "react";
import { Check, Plus, Trash2, UserCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BoutonEnvoi, Champ, ChampMontant, Etat, Fenetre, Note } from "../coti-commun";
import { useVue } from "../coti-vue";
import { LIBELLE_ROLE, type RoleBase } from "@/lib/coti-acces";
import { aujourdhui, dateCourte, fcfa } from "@/lib/coti-format";
import {
  appeler,
  ecrire,
  useDelegations,
  useEcriture,
  useNoms,
  useParametres,
  type Parametres as Reglages,
} from "@/lib/coti-donnees";

const MODES: Record<Reglages["mode_interet"], string> = {
  aucun: "Sans intérêts",
  unique: "Une seule fois, sur le montant prêté",
  mensuel: "Chaque mois, sur le montant prêté",
};

export function Parametres() {
  const { peut } = useVue();
  const parametres = useParametres();
  return (
    <Etat requete={parametres}>
      {parametres.data && (
        <div className="section-grid">
          {peut("presider") ? (
            <Reglement reglages={parametres.data} />
          ) : (
            <Lecture reglages={parametres.data} />
          )}
          {peut("bureau") && <Delegations />}
        </div>
      )}
    </Etat>
  );
}

function Lecture({ reglages: r }: { reglages: Reglages }) {
  return (
    <section className="panel settings-card">
      <h2>Règles de l'association</h2>
      <p>Seul le président peut les changer.</p>
      <dl className="figures">
        <Ligne titre="Cotisation par séance" valeur={fcfa(r.cotisation_seance)} />
        <Ligne titre="Intérêts des prêts" valeur={MODES[r.mode_interet]} />
        {r.mode_interet !== "aucun" && (
          <Ligne titre="Taux" valeur={`${r.taux_interet_pct.toLocaleString("fr-FR")} %`} />
        )}
        <Ligne titre="Durée maximale d'un prêt" valeur={`${r.duree_max_mois} mois`} />
        <Ligne titre="Plafond d'un prêt" valeur={r.plafond_pret ? fcfa(r.plafond_pret) : "Aucun"} />
        {r.bareme_amendes.map((b) => (
          <Ligne key={b.motif} titre={`Amende : ${b.motif}`} valeur={fcfa(b.montant)} />
        ))}
      </dl>
    </section>
  );
}
const Ligne = ({ titre, valeur }: { titre: string; valeur: string }) => (
  <div>
    <dt>{titre}</dt>
    <dd>{valeur}</dd>
  </div>
);

function Reglement({ reglages: r }: { reglages: Reglages }) {
  const [nom, setNom] = useState(r.nom_association);
  const [cotisation, setCotisation] = useState(String(r.cotisation_seance));
  const [mode, setMode] = useState(r.mode_interet);
  const [taux, setTaux] = useState(String(r.taux_interet_pct));
  const [duree, setDuree] = useState(String(r.duree_max_mois));
  const [plafond, setPlafond] = useState(String(r.plafond_pret));
  const [bareme, setBareme] = useState(
    r.bareme_amendes.map((b) => ({ motif: b.motif, montant: String(b.montant) })),
  );
  const enregistrer = useEcriture(
    () => {
      const lignes = bareme.map((b) => ({ motif: b.motif.trim(), montant: Number(b.montant) }));
      if (new Set(lignes.map((b) => b.motif.toLowerCase())).size < lignes.length)
        throw new Error("Deux amendes du barème ont le même motif.");
      return ecrire(
        supabase
          .from("parametres")
          .update({
            nom_association: nom.trim(),
            cotisation_seance: Number(cotisation),
            mode_interet: mode,
            taux_interet_pct: Number(taux),
            duree_max_mois: Number(duree),
            plafond_pret: Number(plafond),
            bareme_amendes: lignes,
          })
          .eq("id", 1)
          .select("id"),
      );
    },
    { succes: "Règles enregistrées." },
  );
  const changer = (i: number, v: Partial<{ motif: string; montant: string }>) =>
    setBareme(bareme.map((b, j) => (i === j ? { ...b, ...v } : b)));

  return (
    <section className="panel settings-card">
      <h2>Règles de l'association</h2>
      <p>Un changement ne modifie ni les réunions déjà tenues ni les prêts déjà accordés.</p>
      <form
        className="demo-form"
        onSubmit={(e) => {
          e.preventDefault();
          enregistrer.mutate(undefined);
        }}
      >
        <Champ titre="Nom de l'association">
          <input required value={nom} onChange={(e) => setNom(e.target.value)} />
        </Champ>
        <ChampMontant
          zero
          titre="Cotisation par séance (FCFA)"
          valeur={cotisation}
          onChange={setCotisation}
        />
        <Champ titre="Intérêts des prêts">
          <select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
            {Object.entries(MODES).map(([v, texte]) => (
              <option key={v} value={v}>
                {texte}
              </option>
            ))}
          </select>
        </Champ>
        <div className="form-pair">
          {mode !== "aucun" && (
            <Champ titre="Taux (%)">
              <input
                required
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step={0.01}
                value={taux}
                onChange={(e) => setTaux(e.target.value)}
              />
            </Champ>
          )}
          <Champ titre="Durée maximale (mois)">
            <input
              required
              type="number"
              inputMode="numeric"
              min={1}
              max={60}
              value={duree}
              onChange={(e) => setDuree(e.target.value)}
            />
          </Champ>
        </div>
        <ChampMontant
          zero
          titre="Plafond d'un prêt (FCFA)"
          aide="0 : pas de plafond."
          valeur={plafond}
          onChange={setPlafond}
        />
        <fieldset className="scale-editor">
          <legend>Barème des amendes</legend>
          {bareme.map((b, i) => (
            <div key={i}>
              <input
                required
                aria-label={`Motif ${i + 1}`}
                placeholder="Motif, ex. Retard"
                value={b.motif}
                onChange={(e) => changer(i, { motif: e.target.value })}
              />
              <input
                required
                aria-label={`Montant ${i + 1}`}
                placeholder="FCFA"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={b.montant}
                onChange={(e) => changer(i, { montant: e.target.value })}
              />
              <button
                type="button"
                className="icon-button"
                aria-label={`Retirer l'amende ${b.motif || i + 1}`}
                onClick={() => setBareme(bareme.filter((_, j) => j !== i))}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="text-link"
            onClick={() => setBareme([...bareme, { motif: "", montant: "" }])}
          >
            <Plus size={14} />
            Ajouter une amende
          </button>
        </fieldset>
        <BoutonEnvoi enCours={enregistrer.isPending} icone={Check}>
          Enregistrer les règles
        </BoutonEnvoi>
      </form>
    </section>
  );
}

function Delegations() {
  const { peut } = useVue();
  const delegations = useDelegations(true);
  const nom = useNoms();
  const [ouvert, setOuvert] = useState(false);
  const jour = aujourdhui();
  return (
    <section className="panel settings-card">
      <h2>Rôles assurés par le président</h2>
      <p>
        Quand un membre du bureau est absent, le président peut assurer son rôle pour une période
        précise. Le bureau est prévenu.
      </p>
      <Etat
        requete={delegations}
        vide={!delegations.data?.length}
        messageVide="Aucun rôle assuré pour l'instant."
      >
        <ul className="mini-list">
          {delegations.data?.map((d) => (
            <li key={d.id}>
              <span>
                {LIBELLE_ROLE[d.role as RoleBase]}{" "}
                <small>
                  {nom(d.titulaire_id)} · du {dateCourte(d.debut)} au {dateCourte(d.fin)} ·{" "}
                  {d.motif}
                </small>
              </span>
              <small>{d.fin < jour ? "Terminé" : d.debut > jour ? "À venir" : "En cours"}</small>
            </li>
          ))}
        </ul>
      </Etat>
      {peut("presider") && (
        <button className="btn outline" onClick={() => setOuvert(true)}>
          <UserCheck size={16} />
          Assurer un rôle
        </button>
      )}
      {ouvert && <PrendreRole onClose={() => setOuvert(false)} />}
    </section>
  );
}

function PrendreRole({ onClose }: { onClose: () => void }) {
  const [role, setRole] = useState("tresorier");
  const [debut, setDebut] = useState(aujourdhui());
  const [fin, setFin] = useState("");
  const [motif, setMotif] = useState("");
  const prendre = useEcriture(
    () => appeler("prendre_role", { p_role: role, p_debut: debut, p_fin: fin, p_motif: motif }),
    { succes: "Rôle assuré. Le bureau est prévenu.", fini: onClose },
  );
  return (
    <Fenetre
      titre="Assurer un rôle"
      description="La période s'arrête toute seule à la date de fin."
      onClose={onClose}
    >
      <form
        className="demo-form"
        onSubmit={(e) => {
          e.preventDefault();
          prendre.mutate(undefined);
        }}
      >
        <Champ titre="Rôle">
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            {(Object.keys(LIBELLE_ROLE) as RoleBase[])
              .filter((r) => r !== "president")
              .map((r) => (
                <option key={r} value={r}>
                  {LIBELLE_ROLE[r]}
                </option>
              ))}
          </select>
        </Champ>
        <div className="form-pair">
          <Champ titre="Du">
            <input type="date" required value={debut} onChange={(e) => setDebut(e.target.value)} />
          </Champ>
          <Champ titre="Au">
            <input
              type="date"
              required
              min={debut}
              value={fin}
              onChange={(e) => setFin(e.target.value)}
            />
          </Champ>
        </div>
        <Champ titre="Motif">
          <textarea required value={motif} onChange={(e) => setMotif(e.target.value)} />
        </Champ>
        <Note>
          Même avec deux rôles, vous ne pouvez pas valider puis accorder la même demande, ni décider
          de votre propre demande.
        </Note>
        <BoutonEnvoi enCours={prendre.isPending} icone={UserCheck}>
          Assurer ce rôle
        </BoutonEnvoi>
      </form>
    </Fenetre>
  );
}
