import { useState } from "react";
import { ChartNoAxesCombined } from "lucide-react";
import { Etat, Filtre, PageVide } from "../coti-commun";
import { GraphiqueMois } from "../coti-graphiques";
import { evolutionCaisse } from "@/lib/coti-calculs";
import { debutMois, fcfa, montant } from "@/lib/coti-format";
import { useDemandes, useMois, useSoldes } from "@/lib/coti-donnees";

const PERIODES = [
  { valeur: "6", texte: "6 derniers mois" },
  { valeur: "12", texte: "12 derniers mois" },
  { valeur: "tout", texte: "Depuis le début" },
];

export function Statistiques() {
  const [periode, setPeriode] = useState("12");
  const mois = useMois(true);
  const soldes = useSoldes();
  const demandes = useDemandes();
  const debut = periode === "tout" ? "" : debutMois(1 - Number(periode));
  const points = evolutionCaisse(mois.data ?? []).filter((p) => p.mois >= debut);
  const cotisations = (mois.data ?? [])
    .filter((l) => l.type === "cotisation" && l.mois >= debut)
    .reduce((t, l) => t + l.entrees, 0);
  const actifs = (soldes.data ?? []).filter((s) => s.actif);
  const aJour = actifs.filter((s) => s.reste_a_cotiser <= 0).length;
  const enRetard = [...actifs]
    .filter((s) => s.reste_a_cotiser > 0)
    .sort((a, b) => b.reste_a_cotiser - a.reste_a_cotiser);
  const prets = (demandes.data ?? []).filter(
    (d) => d.type === "pret" && ["accordee", "soldee"].includes(d.statut),
  );
  const soldesPrets = prets.filter((d) => d.statut === "soldee").length;

  return (
    <Etat requete={mois}>
      {mois.data?.length ? (
        <>
          <div className="filters">
            <Filtre titre="Période" valeur={periode} onChange={setPeriode} options={PERIODES} />
          </div>
          <div className="stats-summary">
            <div>
              <p>Cotisations sur la période</p>
              <h2>
                {montant(cotisations)} <small>FCFA</small>
              </h2>
            </div>
            <div>
              <p>Membres à jour aujourd'hui</p>
              <h2>
                {aJour} <small>sur {actifs.length}</small>
              </h2>
            </div>
            <div>
              <p>Prêts entièrement remboursés</p>
              <h2>
                {soldesPrets} <small>sur {prets.length}</small>
              </h2>
            </div>
          </div>
          <div className="section-grid">
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Solde de la caisse</h2>
                  <p>À la fin de chaque mois</p>
                </div>
              </div>
              <GraphiqueMois points={points} type="caisse" />
            </section>
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>Entrées et sorties</h2>
                  <p>Total de chaque mois</p>
                </div>
              </div>
              <GraphiqueMois points={points} type="flux" />
            </section>
          </div>
          <section className="panel spaced">
            <div className="panel-heading">
              <h2>Membres en retard de cotisation</h2>
            </div>
            <Etat
              requete={soldes}
              vide={!enRetard.length}
              messageVide="Tous les membres sont à jour."
            >
              <ul className="mini-list padded">
                {enRetard.map((s) => (
                  <li key={s.membre_id}>
                    <span>{s.nom_complet}</span>
                    <strong>{fcfa(s.reste_a_cotiser)}</strong>
                  </li>
                ))}
              </ul>
            </Etat>
          </section>
        </>
      ) : (
        <PageVide icone={ChartNoAxesCombined} titre="Pas encore de statistiques">
          <p>Les graphiques apparaîtront après les premières opérations.</p>
        </PageVide>
      )}
    </Etat>
  );
}
