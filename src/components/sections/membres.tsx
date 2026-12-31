import { useState } from "react";
import { ArrowRight, Download, Phone, Search } from "lucide-react";
import { Avatar, Etat, Fenetre, Mouvement, Personne, Statut } from "../coti-commun";
import { AdminComptes } from "../coti-admin-comptes";
import { useVue } from "../coti-vue";
import { LIBELLE_ROLE } from "@/lib/coti-acces";
import { dateCourte, fcfa, LIBELLE_OPERATION, montant } from "@/lib/coti-format";
import { useMembres, useOperations, useSoldes, type Membre, type Solde } from "@/lib/coti-donnees";
import { exporterExcel } from "@/lib/coti-export";

const roles = (m: Membre) =>
  m.roles.length ? m.roles.map((r) => LIBELLE_ROLE[r]).join(", ") : "Membre";

export function Membres({
  recherche,
  setRecherche,
}: {
  recherche: string;
  setRecherche: (v: string) => void;
}) {
  const { vue } = useVue();
  if (vue === "Administrateur") return <AdminComptes />;
  return <Annuaire recherche={recherche} setRecherche={setRecherche} />;
}

function Annuaire({
  recherche,
  setRecherche,
}: {
  recherche: string;
  setRecherche: (v: string) => void;
}) {
  const { peut } = useVue();
  const finances = peut("finances");
  const membres = useMembres();
  const soldes = useSoldes(finances);
  const [ouvert, setOuvert] = useState<Membre | null>(null);
  const actifs = (membres.data ?? []).filter((m) => m.actif);
  const visibles = actifs.filter((m) =>
    m.nom_complet.toLowerCase().includes(recherche.trim().toLowerCase()),
  );
  const solde = (id: string) => soldes.data?.find((s) => s.membre_id === id);

  return (
    <>
      <section className="panel">
        <div className="panel-heading">
          <h2>
            Les membres <span className="count-badge">{membres.data ? actifs.length : "…"}</span>
          </h2>
          <div className="panel-tools">
            <div className="filter-search">
              <Search size={17} />
              <input
                aria-label="Rechercher un membre"
                placeholder="Rechercher"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
              />
            </div>
            {finances && (
              <button
                className="btn outline"
                disabled={!soldes.data?.length}
                onClick={() =>
                  void exporterExcel("coti-situation-des-membres", "Membres", soldes.data ?? [], [
                    { titre: "Membre", valeur: (s) => s.nom_complet, largeur: 28 },
                    { titre: "Total cotisé", valeur: (s) => s.total_cotise },
                    { titre: "Reste à cotiser", valeur: (s) => s.reste_a_cotiser },
                    { titre: "Dette de prêts", valeur: (s) => s.dette_prets },
                    { titre: "Amendes impayées", valeur: (s) => s.amendes_impayees },
                    { titre: "Aides reçues", valeur: (s) => s.aides_recues },
                    { titre: "Cagnottes reçues", valeur: (s) => s.cagnottes_recues },
                  ])
                }
              >
                <Download size={15} />
                Excel
              </button>
            )}
          </div>
        </div>
        <Etat
          requete={membres}
          vide={!visibles.length}
          messageVide={
            recherche ? "Aucun membre ne correspond à votre recherche." : "Aucun membre actif."
          }
        >
          <div className="table-scroll">
            <table className="operations-table as-cards membres">
              <thead>
                <tr>
                  <th>Membre</th>
                  <th>Rôle</th>
                  <th>Téléphone</th>
                  {finances && (
                    <>
                      <th className="align-right">Total cotisé</th>
                      <th>Situation</th>
                    </>
                  )}
                  <th />
                </tr>
              </thead>
              <tbody>
                {visibles.map((m) => {
                  const s = solde(m.id);
                  return (
                    <tr key={m.id}>
                      <td>
                        <Personne nom={m.nom_complet} />
                      </td>
                      <td className="c-role">{roles(m)}</td>
                      <td className="c-tel muted">{m.telephone ?? "—"}</td>
                      {finances && (
                        <>
                          <td className="c-total align-right">{s ? fcfa(s.total_cotise) : "…"}</td>
                          <td className="c-situation">{s && <Situation solde={s} />}</td>
                        </>
                      )}
                      <td className="c-voir align-right">
                        <button className="text-link" onClick={() => setOuvert(m)}>
                          Consulter <ArrowRight size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Etat>
      </section>
      {ouvert && (
        <FicheMembre membre={ouvert} solde={solde(ouvert.id)} onClose={() => setOuvert(null)} />
      )}
    </>
  );
}

const Situation = ({ solde: s }: { solde: Solde }) =>
  s.reste_a_cotiser > 0 ? (
    <Statut texte={`Doit ${fcfa(s.reste_a_cotiser)}`} ton="attention" />
  ) : (
    <Statut texte="À jour" ton="bon" />
  );

function FicheMembre({
  membre: m,
  solde: s,
  onClose,
}: {
  membre: Membre;
  solde: Solde | undefined;
  onClose: () => void;
}) {
  return (
    <Fenetre
      titre={m.nom_complet}
      description={`${roles(m)} · membre depuis le ${dateCourte(m.adhesion)}`}
      onClose={onClose}
    >
      <div className="fiche-contact">
        <Avatar nom={m.nom_complet} />
        {m.telephone ? (
          <a className="btn outline" href={`tel:${m.telephone.replace(/[^\d+]/g, "")}`}>
            <Phone size={15} />
            {m.telephone}
          </a>
        ) : (
          <span className="muted">Aucun téléphone enregistré.</span>
        )}
      </div>
      {s && (
        <>
          <Chiffres
            lignes={[
              ["Total cotisé", s.total_cotise],
              ["Reste à cotiser", s.reste_a_cotiser],
              ["Dette de prêts", s.dette_prets],
              ["Amendes impayées", s.amendes_impayees],
              ["Aides et secours reçus", s.aides_recues],
              ["Cagnottes reçues", s.cagnottes_recues],
            ]}
          />
          <DernieresOperations membreId={m.id} />
        </>
      )}
    </Fenetre>
  );
}

export const Chiffres = ({ lignes }: { lignes: [string, number][] }) => (
  <dl className="figures">
    {lignes.map(([titre, valeur]) => (
      <div key={titre}>
        <dt>{titre}</dt>
        <dd>
          {montant(valeur)} <small>FCFA</small>
        </dd>
      </div>
    ))}
  </dl>
);

function DernieresOperations({ membreId }: { membreId: string }) {
  const operations = useOperations({ membreId });
  const lignes = (operations.data?.pages[0] ?? []).slice(0, 6);
  return (
    <Etat requete={operations} vide={!lignes.length} messageVide="Aucune opération pour ce membre.">
      <ul className="mini-list">
        {lignes.map((o) => (
          <li key={o.id} className={o.annulee ? "cancelled" : ""}>
            <span>
              {LIBELLE_OPERATION[o.type]} <small>{dateCourte(o.cree_le)}</small>
            </span>
            <Mouvement sens={o.sens} valeur={o.montant} />
          </li>
        ))}
      </ul>
    </Etat>
  );
}
