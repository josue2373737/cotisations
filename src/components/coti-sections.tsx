import { Lock } from "lucide-react";
import { PageVide } from "./coti-commun";
import { navigation } from "./coti-navigation";
import { useVue } from "./coti-vue";
import { rubriqueOuverte } from "@/lib/coti-acces";
import { Amendes } from "./sections/amendes";
import { Annonces } from "./sections/annonces";
import { Bilans } from "./sections/bilans";
import { Demandes } from "./sections/demandes";
import { Finances } from "./sections/finances";
import { Guide } from "./sections/guide";
import { Membres } from "./sections/membres";
import { Notifications } from "./sections/notifications";
import { Parametres } from "./sections/parametres";
import { Reunions } from "./sections/reunions";
import { Souvenirs } from "./sections/souvenirs";
import { Statistiques } from "./sections/statistiques";
import { Tontine } from "./sections/tontine";
import { Tracabilite } from "./sections/tracabilite";

export function SectionPage({
  section,
  recherche,
  setRecherche,
}: {
  section: string;
  recherche: string;
  setRecherche: (v: string) => void;
}) {
  const { vue } = useVue();
  const page = navigation.find((n) => n.slug === section);
  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <h1>{page?.name}</h1>
          <p>{page?.description}</p>
        </div>
      </div>
      {!rubriqueOuverte(vue, section) ? (
        <PageVide icone={Lock} titre="Rubrique non disponible dans cette vue">
          <p>
            Vous êtes en vue « {vue} ». Si vous avez un autre rôle, choisissez-le en haut à droite.
          </p>
        </PageVide>
      ) : section === "membres" ? (
        <Membres recherche={recherche} setRecherche={setRecherche} />
      ) : (
        <Contenu section={section} key={vue} />
      )}
    </div>
  );
}

function Contenu({ section }: { section: string }) {
  switch (section) {
    case "finances":
      return <Finances />;
    case "demandes":
      return <Demandes />;
    case "amendes":
      return <Amendes />;
    case "tontine":
      return <Tontine />;
    case "reunions":
      return <Reunions />;
    case "annonces":
      return <Annonces />;
    case "bilans":
      return <Bilans />;
    case "statistiques":
      return <Statistiques />;
    case "souvenirs":
      return <Souvenirs />;
    case "notifications":
      return <Notifications />;
    case "tracabilite":
      return <Tracabilite />;
    case "parametres":
      return <Parametres />;
    default:
      return <Guide />;
  }
}
