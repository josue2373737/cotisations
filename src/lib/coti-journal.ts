// Le journal de la base (table « journal ») raconté en français.
import {
  dateCourte,
  fcfa,
  LIBELLE_DEMANDE,
  LIBELLE_OPERATION,
  moisLong,
  STATUT_SEANCE,
} from "./coti-format";
import { LIBELLE_ROLE, type RoleBase } from "./coti-acces";

export type EntreeJournal = {
  action: string;
  table_cible: string;
  cible_id: string | null;
  details: Record<string, unknown> | null;
};
export type Contexte = {
  /** Nom d'un membre à partir de son id. */
  nom: (id: string | null) => string;
  /** Description courte d'une demande ou d'une amende déjà connue. */
  objet: (table: string, id: string | null) => string | undefined;
};

export const TABLES_JOURNAL: Record<string, string> = {
  operations: "Opérations",
  demandes: "Demandes",
  amendes: "Amendes",
  tours: "Tour de tontine",
  bilans: "Bilans",
  seances: "Réunions",
  rapports: "Rapports",
  annonces: "Annonces",
  membres: "Membres",
  admins: "Administrateurs",
  parametres: "Paramètres",
  delegations: "Délégations",
};

const CHAMPS_MEMBRE: Record<string, string> = {
  nom_complet: "nom",
  identifiant: "identifiant",
  telephone: "téléphone",
  adhesion: "date d'adhésion",
};
const MODES: Record<string, string> = {
  unique: "une seule fois",
  mensuel: "chaque mois",
  aucun: "sans intérêts",
};

const texte = (v: unknown) => (typeof v === "string" ? v : "");
const nombre = (v: unknown) => (typeof v === "number" ? v : Number(v ?? 0));
const role = (r: unknown) => (LIBELLE_ROLE[texte(r) as RoleBase] ?? texte(r)).toLowerCase();

function membre(l: EntreeJournal, d: Record<string, unknown>, c: Contexte): string {
  if (l.action === "insert") return `a créé la fiche de ${texte(d["nom_complet"])}`;
  const qui = c.nom(l.cible_id);
  if (d["user_id"]) return `a créé l'accès de ${qui}`;
  if (d["actif"] === false) return `a désactivé ${qui}`;
  if (d["actif"] === true) return `a réactivé ${qui}`;
  if (Array.isArray(d["roles"]))
    return `a changé les rôles de ${qui} : ${d["roles"].map(role).join(", ") || "simple membre"}`;
  if ("doit_changer_mdp" in d)
    return d["doit_changer_mdp"]
      ? `a donné un nouveau mot de passe provisoire à ${qui}`
      : "a choisi son mot de passe";
  const champs = Object.keys(d).flatMap((k) => CHAMPS_MEMBRE[k] ?? []);
  return `a modifié la fiche de ${qui}${champs.length ? ` (${champs.join(", ")})` : ""}`;
}

function parametres(d: Record<string, unknown>): string {
  const lignes: Record<string, () => string> = {
    nom_association: () => `nom « ${texte(d["nom_association"])} »`,
    cotisation_seance: () => `cotisation ${fcfa(nombre(d["cotisation_seance"]))} par séance`,
    mode_interet: () => `intérêts ${MODES[texte(d["mode_interet"])] ?? ""}`,
    taux_interet_pct: () => `taux ${nombre(d["taux_interet_pct"]).toLocaleString("fr-FR")} %`,
    duree_max_mois: () => `durée maximale ${nombre(d["duree_max_mois"])} mois`,
    plafond_pret: () =>
      nombre(d["plafond_pret"])
        ? `plafond des prêts ${fcfa(nombre(d["plafond_pret"]))}`
        : "plus de plafond pour les prêts",
    bareme_amendes: () => "barème des amendes",
  };
  const faits = Object.keys(d).flatMap((k) => lignes[k]?.() ?? []);
  return `a changé les paramètres${faits.length ? ` : ${faits.join(", ")}` : ""}`;
}

function demande(l: EntreeJournal, d: Record<string, unknown>, c: Contexte): string {
  if (l.action === "insert") {
    const type = LIBELLE_DEMANDE[texte(d["type"])] ?? "Demande";
    return `a envoyé une demande : ${type.toLowerCase()} de ${fcfa(nombre(d["montant"]))}`;
  }
  const quoi = c.objet("demandes", l.cible_id) ?? "une demande";
  switch (d["statut"]) {
    case "validee":
      return `a validé, comme commissaire, ${quoi}`;
    case "rejetee":
      return `a refusé, comme commissaire, ${quoi}`;
    case "accordee":
      return "tres_par" in d
        ? `a accordé ${quoi}, l'argent est sorti de la caisse`
        : `a rouvert ${quoi} après l'annulation d'un remboursement`;
    case "refusee":
      return `a refusé, comme trésorier, ${quoi}`;
    case "soldee":
      return `a enregistré le dernier remboursement : ${quoi}`;
    case "annulee":
      return `a retiré ${quoi}`;
    default:
      return `a modifié ${quoi}`;
  }
}

function amende(l: EntreeJournal, d: Record<string, unknown>, c: Contexte): string {
  if (l.action === "insert")
    return `a signalé une amende de ${fcfa(nombre(d["montant"]))} à ${c.nom(texte(d["membre_id"]))} : ${texte(d["motif"])}`;
  const quoi = c.objet("amendes", l.cible_id) ?? "une amende";
  switch (d["statut"]) {
    case "validee":
      return "operation_id" in d
        ? `a annulé le paiement : ${quoi} est de nouveau à payer`
        : `a validé ${quoi}`;
    case "rejetee":
      return `a rejeté ${quoi}`;
    case "payee":
      return `a enregistré le paiement : ${quoi}`;
    default:
      return `a modifié ${quoi}`;
  }
}

/** « a enregistré une cotisation de 10 000 FCFA pour Aminou Bello » : l'auteur est affiché à part. */
export function phraseJournal(l: EntreeJournal, c: Contexte): string {
  const d = l.details ?? {};
  const verbe =
    l.action === "insert" ? "a publié" : l.action === "delete" ? "a supprimé" : "a modifié";
  const titre = texte(d["titre"]);
  switch (l.table_cible) {
    case "membres":
      return membre(l, d, c);
    case "admins":
      return l.action === "delete" ? "a retiré un administrateur" : "a ajouté un administrateur";
    case "parametres":
      return parametres(d);
    case "delegations":
      return `assure le rôle de ${role(d["role"])} du ${dateCourte(texte(d["debut"]))} au ${dateCourte(texte(d["fin"]))}`;
    case "seances": {
      if (l.action === "insert")
        return `a créé la réunion du ${dateCourte(texte(d["date_seance"]))}`;
      if (l.action === "delete")
        return `a supprimé la réunion du ${dateCourte(texte(d["date_seance"]))}`;
      const quoi = c.objet("seances", l.cible_id) ?? "une réunion";
      return d["statut"]
        ? `a changé l'état de ${quoi} : ${(STATUT_SEANCE[texte(d["statut"])]?.texte ?? "").toLowerCase()}`
        : `a modifié ${quoi}`;
    }
    case "demandes":
      return demande(l, d, c);
    case "amendes":
      return amende(l, d, c);
    case "operations": {
      const type = LIBELLE_OPERATION[texte(d["type"])] ?? "Opération";
      const pour = d["membre_id"] ? ` pour ${c.nom(texte(d["membre_id"]))}` : "";
      return d["type"] === "annulation"
        ? `a annulé une opération de ${fcfa(nombre(d["montant"]))}${pour} : ${texte(d["motif"])}`
        : `a enregistré : ${type.toLowerCase()} de ${fcfa(nombre(d["montant"]))}${pour}`;
    }
    case "tours":
      if (l.action === "insert")
        return `a placé ${c.nom(texte(d["membre_id"]))} au rang ${nombre(d["ordre"])} du cycle ${nombre(d["cycle"])}`;
      if (l.action === "delete")
        return `a retiré ${c.nom(texte(d["membre_id"]))} de l'ordre du cycle ${nombre(d["cycle"])}`;
      return d["operation_id"]
        ? `a remis une cagnotte de ${fcfa(nombre(d["montant_cagnotte"]))}`
        : "a modifié un tour de tontine";
    case "bilans": {
      const mois = d["mois"] ? moisLong(texte(d["mois"])) : c.objet("bilans", l.cible_id);
      const quoi = mois ? `le bilan de ${mois}` : "un bilan";
      if (d["statut"] === "valide") return `a validé ${quoi}`;
      return l.action === "insert" ? `a préparé ${quoi}` : `a recalculé ${quoi}`;
    }
    case "rapports":
      return `${verbe} ${titre ? `le rapport « ${titre} »` : "un rapport"}`;
    case "annonces":
      return `${verbe} ${titre ? `l'annonce « ${titre} »` : "une annonce"}`;
    default:
      return `${verbe} une ligne de ${l.table_cible}`;
  }
}
