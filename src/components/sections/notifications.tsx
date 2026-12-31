import { Link } from "@tanstack/react-router";
import { ArrowRight, BellRing, CheckCheck } from "lucide-react";
import { Etat, PageVide } from "../coti-commun";
import { useVue } from "../coti-vue";
import { montantsLisibles, rubriqueOuverte } from "@/lib/coti-acces";
import { dateHeure } from "@/lib/coti-format";
import { appeler, useEcriture, useNotifications } from "@/lib/coti-donnees";

/** La rubrique où agir, selon ce que la notification concerne. */
const RUBRIQUE: Record<string, string> = {
  operation: "finances",
  demande: "demandes",
  amende: "amendes",
  seance: "reunions",
  rapport: "reunions",
  annonce: "annonces",
  tour: "tontine",
  bilan: "bilans",
  delegation: "parametres",
};

export function Notifications() {
  const { vue } = useVue();
  const notifications = useNotifications();
  const nonLues = (notifications.data ?? []).filter((n) => !n.lu).length;
  const lire = useEcriture((ids: number[] | null) => appeler("marquer_lues", { p_ids: ids }), {
    succes: "Notifications marquées comme lues.",
  });
  return (
    <Etat requete={notifications}>
      {notifications.data?.length ? (
        <section className="panel">
          <div className="panel-heading">
            <h2>
              Vos notifications {nonLues > 0 && <span className="count-badge">{nonLues}</span>}
            </h2>
            {nonLues > 0 && (
              <button
                className="btn outline"
                disabled={lire.isPending}
                onClick={() => lire.mutate(null)}
              >
                <CheckCheck size={16} />
                Tout marquer comme lu
              </button>
            )}
          </div>
          {notifications.data.map((n) => {
            const rubrique = RUBRIQUE[n.cible_type ?? ""];
            // Une opération se lit dans « Finances », ou sur l'accueil pour un simple membre.
            const section = rubrique && rubriqueOuverte(vue, rubrique) ? rubrique : null;
            return (
              <div key={n.id} className={`list-row notification-row ${n.lu ? "read" : ""}`}>
                <span className="notification-dot" aria-hidden="true" />
                <div>
                  <strong>{montantsLisibles(n.titre)}</strong>
                  <p>
                    {dateHeure(n.cree_le)}
                    {!n.lu && " · Nouvelle"}
                  </p>
                </div>
                {section ? (
                  <Link to="/$section" params={{ section }} className="text-link">
                    Voir <ArrowRight size={14} />
                  </Link>
                ) : (
                  <Link to="/" className="text-link">
                    Voir <ArrowRight size={14} />
                  </Link>
                )}
              </div>
            );
          })}
        </section>
      ) : (
        <PageVide icone={BellRing} titre="Aucune notification">
          <p>Vous serez prévenu ici des réunions, des décisions et de vos paiements.</p>
        </PageVide>
      )}
    </Etat>
  );
}
