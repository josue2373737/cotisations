import { z } from "zod";

// Règles d'accès partagées par le navigateur et les fonctions serveur. Aucun appel réseau ici :
// les appels à Supabase sont dans coti-session.tsx et comptes.functions.ts.

/** Domaine technique des comptes : aucune boîte mail n'existe derrière. */
export function domaineComptes(): string {
  const env = (typeof import.meta !== "undefined" ? import.meta.env : undefined) as
    Record<string, string | undefined> | undefined;
  const fromVite = env?.["VITE_COTI_DOMAINE_COMPTES"];
  const fromNode = typeof process !== "undefined" ? process.env["COTI_DOMAINE_COMPTES"] : undefined;
  return (fromVite || fromNode || "membres.coti.app").trim().toLowerCase();
}

export const normaliserIdentifiant = (identifiant: string) => identifiant.trim().toLowerCase();
export const emailDuCompte = (identifiant: string) =>
  `${normaliserIdentifiant(identifiant)}@${domaineComptes()}`;

export const identifiantSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9][a-z0-9._-]{2,29}$/,
    "Identifiant : 3 à 30 lettres sans accent, chiffres, point ou tiret.",
  );

const emailSchema = z.string().trim().toLowerCase().email("Adresse e-mail invalide.");

/**
 * Ce que la personne tape à la connexion : un identifiant de membre (« aminou »)
 * ou, pour l'administrateur, son adresse e-mail complète.
 */
export function emailDeConnexion(
  saisie: string,
): { ok: true; email: string } | { ok: false; message: string } {
  if (saisie.includes("@")) {
    const e = emailSchema.safeParse(saisie);
    return e.success
      ? { ok: true, email: e.data }
      : { ok: false, message: "Adresse e-mail invalide." };
  }
  const id = identifiantSchema.safeParse(saisie);
  return id.success
    ? { ok: true, email: emailDuCompte(id.data) }
    : { ok: false, message: id.error.issues[0]?.message ?? "Identifiant invalide." };
}

export const motDePasseSchema = z
  .string()
  .min(8, "Le mot de passe doit faire au moins 8 caractères.")
  .max(72, "Le mot de passe est trop long.");

export type RoleBase =
  "president" | "secretaire" | "censeur" | "commissaire" | "tresorier" | "conseiller";

export type Droits = {
  type: "admin" | "membre" | "aucun";
  admin: boolean;
  roles: RoleBase[];
  membre: null | {
    id: string;
    identifiant: string;
    nom_complet: string;
    roles: RoleBase[];
    doit_changer_mdp: boolean;
  };
};

/** Noms des rôles tels que l'interface les affiche. */
export const LIBELLE_ROLE: Record<RoleBase, string> = {
  president: "Président",
  commissaire: "Commissaire aux comptes",
  tresorier: "Trésorier",
  secretaire: "Secrétaire",
  censeur: "Censeur",
  conseiller: "Conseiller",
};
const ORDRE: RoleBase[] = [
  "president",
  "commissaire",
  "tresorier",
  "secretaire",
  "censeur",
  "conseiller",
];

/**
 * Les vues que la personne connectée peut choisir dans l'interface, la principale en premier.
 * Un membre du bureau reste un membre : la vue « Membre » lui est toujours proposée.
 */
export function rolesDisponibles(droits: Droits | null | undefined): string[] {
  if (!droits) return [];
  const vues: string[] = [];
  if (droits.membre) {
    for (const r of ORDRE) if (droits.roles.includes(r)) vues.push(LIBELLE_ROLE[r]);
    vues.push("Membre");
  }
  if (droits.admin) vues.push("Administrateur");
  return vues;
}

export type Pouvoir =
  | "finances" // lire toutes les opérations et la caisse
  | "saisir" // enregistrer les entrées d'argent, les annuler
  | "examiner" // avis du commissaire (demandes, amendes)
  | "accorder" // accord du trésorier, remise de la cagnotte
  | "signaler" // signaler une amende
  | "amendes" // voir les amendes de tous
  | "bureau" // lire les bilans et rapports du bureau, proposer une dépense
  | "secretariat" // séances, rapports, annonces, souvenirs
  | "presences"
  | "presider"; // paramètres, traçabilité, délégations

/**
 * Ce que chaque vue permet dans l'interface. La base applique les mêmes règles de son côté (sql/0002) :
 * ce tableau sert seulement à n'afficher que des boutons qui marchent.
 */
const POUVOIRS: Record<string, Pouvoir[]> = {
  Président: [
    "finances",
    "saisir",
    "examiner",
    "accorder",
    "signaler",
    "amendes",
    "bureau",
    "secretariat",
    "presences",
    "presider",
  ],
  "Commissaire aux comptes": ["finances", "saisir", "examiner", "amendes", "bureau"],
  Trésorier: ["finances", "accorder", "amendes", "bureau"],
  Secrétaire: ["bureau", "secretariat", "presences"],
  Censeur: ["bureau", "signaler", "amendes", "presences"],
  Conseiller: ["finances", "amendes"],
};
export const peut = (vue: string, pouvoir: Pouvoir) => POUVOIRS[vue]?.includes(pouvoir) ?? false;

/** Les rubriques (« slug » de coti-navigation) ouvertes à une vue. */
export function rubriqueOuverte(vue: string, slug: string): boolean {
  if (vue === "Administrateur") return ["", "membres", "guide"].includes(slug);
  switch (slug) {
    case "finances":
    case "statistiques":
      return peut(vue, "finances");
    case "bilans":
      return peut(vue, "bureau");
    case "tracabilite":
      return peut(vue, "presider");
    case "parametres":
      return vue !== "Membre";
    default:
      return true;
  }
}

export function initiales(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  const a = mots[0]?.[0] ?? "";
  const b = mots.length > 1 ? (mots.at(-1)?.[0] ?? "") : (mots[0]?.[1] ?? "");
  return (a + b).toUpperCase();
}

/** Mot de passe provisoire lisible : pas de 0/O ni de 1/l/I, pour le dicter sans erreur. */
export function motDePasseProvisoire(longueur = 10): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const tirages = new Uint32Array(longueur);
  crypto.getRandomValues(tirages);
  return Array.from(tirages, (n) => alphabet[n % alphabet.length]).join("");
}

/** Messages d'erreur de Supabase traduits pour les membres. */
export function messageConnexion(brut: string): string {
  if (/invalid login credentials/i.test(brut)) return "Identifiant ou mot de passe incorrect.";
  if (/rate limit|too many/i.test(brut))
    return "Trop d'essais. Patientez quelques minutes avant de réessayer.";
  if (/network|fetch/i.test(brut))
    return "Connexion internet impossible. Vérifiez le réseau et réessayez.";
  return "La connexion a échoué. Réessayez dans un instant.";
}

/** Les erreurs levées par les fonctions SQL (exiger) sont déjà en français : on les garde. */
export function messageServeur(brut: string | undefined): string {
  if (!brut) return "L'opération a échoué.";
  if (/permission denied|row-level security/i.test(brut))
    return "Vous n'avez pas le droit de faire cette opération.";
  if (/failed to fetch|networkerror|load failed/i.test(brut))
    return "Connexion internet impossible. Vérifiez le réseau et réessayez.";
  return montantsLisibles(brut);
}

/** « 105000 FCFA » → « 105 000 FCFA » dans les textes écrits par la base. */
export const montantsLisibles = (texte: string) =>
  texte.replace(/\d{4,}(?= FCFA)/g, (n) => Number(n).toLocaleString("fr-FR"));
