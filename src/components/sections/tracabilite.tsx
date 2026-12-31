import { useState } from "react";
import { Avis, Etat, Filtre, VoirPlus } from "../coti-commun";
import { dateCourte, dateHeure, fcfa, LIBELLE_DEMANDE, moisLong } from "@/lib/coti-format";
import { phraseJournal, TABLES_JOURNAL, type Contexte } from "@/lib/coti-journal";
import {
  useAmendes,
  useBilans,
  useDemandes,
  useJournal,
  useMembres,
  useNoms,
  useSeances,
} from "@/lib/coti-donnees";

export function Tracabilite() {
  const [table, setTable] = useState("");
  const journal = useJournal(table);
  const membres = useMembres();
  const nom = useNoms();
  const demandes = useDemandes();
  const amendes = useAmendes();
  const seances = useSeances();
  const bilans = useBilans();
  // Une ligne touchée sans rien changer (détails vides) n'apprend rien : on ne la montre pas.
  const lignes = (journal.data?.pages.flat() ?? []).filter(
    (l) => l.action !== "update" || Object.keys(l.details ?? {}).length,
  );
  const contexte: Contexte = {
    nom,
    objet: (t, id) => {
      if (t === "demandes") {
        const d = demandes.data?.find((x) => x.id === id);
        return (
          d &&
          `la demande de ${d.demandeur ?? "l'association"} (${LIBELLE_DEMANDE[d.type]?.toLowerCase()}, ${fcfa(d.montant)})`
        );
      }
      if (t === "amendes") {
        const a = amendes.data?.find((x) => x.id === id);
        return a && `l'amende de ${nom(a.membre_id)} (${a.motif}, ${fcfa(a.montant)})`;
      }
      if (t === "seances") {
        const s = seances.data?.find((x) => x.id === id);
        return s && `la réunion du ${dateCourte(s.date_seance)}`;
      }
      if (t === "bilans") {
        const b = bilans.data?.find((x) => x.id === id);
        return b && moisLong(b.mois);
      }
      return undefined;
    },
  };
  const auteur = (id: string | null) =>
    id
      ? (membres.data?.find((m) => m.user_id === id)?.nom_complet ?? "Administrateur")
      : "Site ou base de données";

  return (
    <>
      <Avis>
        Chaque action importante est notée par la base elle-même. Personne ne peut modifier ni
        effacer ce journal depuis l'application.
      </Avis>
      <div className="filters">
        <Filtre
          titre="Sujet"
          valeur={table}
          onChange={setTable}
          options={[
            { valeur: "", texte: "Tout" },
            ...Object.entries(TABLES_JOURNAL).map(([valeur, texte]) => ({ valeur, texte })),
          ]}
        />
      </div>
      <section className="panel">
        <Etat
          requete={journal}
          vide={!lignes.length}
          messageVide="Aucune action enregistrée pour ce sujet."
        >
          <ul className="journal">
            {lignes.map((l) => (
              <li key={l.id}>
                <p>
                  <strong>{auteur(l.acteur_id)}</strong> {phraseJournal(l, contexte)}
                </p>
                <small>
                  {dateHeure(l.cree_le)} · {TABLES_JOURNAL[l.table_cible] ?? l.table_cible}
                </small>
              </li>
            ))}
          </ul>
          <VoirPlus requete={journal} />
        </Etat>
      </section>
    </>
  );
}
