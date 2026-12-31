// Mise en forme des montants, des dates et des libellés. Aucun accès aux données ici.

const nombre = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
export const montant = (n: number | null | undefined) => nombre.format(n ?? 0);
export const fcfa = (n: number | null | undefined) => `${montant(n)} FCFA`;

/** Montant court pour un axe de graphique : 1,2 M · 450 k. */
export function montantCourt(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000)
    return `${(n / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} M`;
  if (abs >= 1_000) return `${(n / 1_000).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} k`;
  return String(n);
}

/** « 2026-12-31 » est un jour, pas un instant : on le lit dans le fuseau de la personne. */
export function versDate(valeur: string): Date {
  const jour = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valeur);
  return jour ? new Date(Number(jour[1]), Number(jour[2]) - 1, Number(jour[3])) : new Date(valeur);
}

const f = (options: Intl.DateTimeFormatOptions) => (v: string | null | undefined) =>
  v ? new Intl.DateTimeFormat("fr-FR", options).format(versDate(v)) : "—";
export const dateCourte = f({ day: "numeric", month: "short", year: "numeric" });
export const dateLongue = f({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const dateHeure = f({
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
export const moisLong = f({ month: "long", year: "numeric" });
export const moisCourt = f({ month: "short" });
export const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** « 15:00:00 » → « 15 h 00 » */
export const heure = (h: string | null | undefined) => (h ? h.slice(0, 5).replace(":", " h ") : "");

const deux = (n: number) => String(n).padStart(2, "0");
export const jourIso = (d: Date) =>
  `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
export const aujourdhui = () => jourIso(new Date());
/** Premier jour du mois, décalé de n mois. */
export const debutMois = (decalage = 0, base = new Date()) =>
  jourIso(new Date(base.getFullYear(), base.getMonth() + decalage, 1));

/** Nombre de jours entre aujourd'hui et une date (négatif si elle est passée). */
export function joursAvant(jour: string, base = new Date()): number {
  const cible = versDate(jour);
  const debut = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  return Math.round((cible.getTime() - debut.getTime()) / 86_400_000);
}
export function dansCombien(jour: string, base = new Date()): string {
  const n = joursAvant(jour, base);
  if (n === 0) return "Aujourd'hui";
  if (n === 1) return "Demain";
  if (n === -1) return "Hier";
  return n > 0 ? `Dans ${n} jours` : `Il y a ${-n} jours`;
}

export const LIBELLE_OPERATION: Record<string, string> = {
  cotisation: "Cotisation",
  remboursement: "Remboursement",
  amende: "Amende",
  recette: "Autre recette",
  pret: "Prêt",
  aide: "Aide",
  secours: "Secours",
  depense: "Dépense",
  cagnotte: "Cagnotte",
  annulation: "Annulation",
};
export const LIBELLE_DEMANDE: Record<string, string> = {
  pret: "Prêt",
  aide: "Aide",
  secours: "Secours",
  depense: "Dépense de l'association",
};

export type Ton = "bon" | "attention" | "neutre" | "refus";
export const STATUT_DEMANDE: Record<string, { texte: string; ton: Ton }> = {
  soumise: { texte: "Chez le commissaire", ton: "attention" },
  validee: { texte: "Chez le trésorier", ton: "attention" },
  accordee: { texte: "Accordée", ton: "bon" },
  soldee: { texte: "Remboursée", ton: "bon" },
  rejetee: { texte: "Refusée par le commissaire", ton: "refus" },
  refusee: { texte: "Refusée par le trésorier", ton: "refus" },
  annulee: { texte: "Retirée", ton: "neutre" },
};
export const STATUT_AMENDE: Record<string, { texte: string; ton: Ton }> = {
  signalee: { texte: "À valider", ton: "attention" },
  validee: { texte: "À payer", ton: "attention" },
  payee: { texte: "Payée", ton: "bon" },
  rejetee: { texte: "Rejetée", ton: "neutre" },
};
export const STATUT_SEANCE: Record<string, { texte: string; ton: Ton }> = {
  prevue: { texte: "Prévue", ton: "attention" },
  tenue: { texte: "Tenue", ton: "bon" },
  annulee: { texte: "Annulée", ton: "neutre" },
};
export const LIBELLE_PRESENCE = {
  present: "Présent",
  retard: "En retard",
  absent: "Absent",
  excuse: "Excusé",
} as const;
