// Petits calculs d'affichage à partir des vues SQL. Les vrais calculs (caisse, dettes) restent dans la base.
import { aujourdhui, debutMois, versDate } from "./coti-format";

export type LigneMois = { mois: string; type: string; entrees: number; sorties: number };
export type PointMois = { mois: string; entrees: number; sorties: number; solde: number };

/** Regroupe v_mois par mois, comble les mois sans opération et cumule le solde de la caisse. */
export function evolutionCaisse(lignes: LigneMois[], base = new Date()): PointMois[] {
  if (!lignes.length) return [];
  const parMois = new Map<string, { entrees: number; sorties: number }>();
  for (const l of lignes) {
    const m = parMois.get(l.mois) ?? { entrees: 0, sorties: 0 };
    m.entrees += l.entrees;
    m.sorties += l.sorties;
    parMois.set(l.mois, m);
  }
  const premier = [...parMois.keys()].sort()[0]!;
  const dernier = [debutMois(0, base), ...parMois.keys()].sort().at(-1)!;
  const points: PointMois[] = [];
  let solde = 0;
  for (let mois = premier; mois <= dernier; mois = debutMois(1, versDate(mois))) {
    const m = parMois.get(mois) ?? { entrees: 0, sorties: 0 };
    solde += m.entrees - m.sorties;
    points.push({ mois, ...m, solde });
  }
  return points;
}

/** Graduations « rondes » d'un axe qui part de zéro. */
export function graduations(max: number, nb = 4): number[] {
  if (max <= 0) return [0, 1];
  const brut = max / nb;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const pas = [1, 2, 2.5, 5, 10].map((x) => x * puissance).find((x) => x >= brut)!;
  const lignes: number[] = [];
  for (let v = 0; v < max + pas; v += pas) lignes.push(v);
  return lignes;
}

/** Échéancier : ce qui a été remboursé couvre les échéances dans l'ordre. */
export function etatEcheances<T extends { montant_du: number; date_echeance: string }>(
  echeances: T[],
  rembourse: number,
  jour: string,
): (T & { etat: "payee" | "partielle" | "retard" | "avenir" })[] {
  let reste = rembourse;
  return echeances.map((e) => {
    const couvert = Math.min(reste, e.montant_du);
    reste -= couvert;
    const etat =
      couvert >= e.montant_du
        ? "payee"
        : e.date_echeance <= jour
          ? "retard"
          : couvert > 0
            ? "partielle"
            : "avenir";
    return { ...e, etat };
  });
}

/** Ce que la vue courante peut décider maintenant sur une demande. */
export function decisionPossible(
  d: {
    statut: string;
    membre_id: string | null;
    depose_par: string;
    comm_par: string | null;
  },
  moi: string,
  examiner: boolean,
  accorder: boolean,
): { etape: "commissaire" | "tresorier"; empeche?: string } | null {
  const etape =
    d.statut === "soumise" && examiner
      ? "commissaire"
      : d.statut === "validee" && accorder
        ? "tresorier"
        : null;
  if (!etape) return null;
  if (d.membre_id === moi || d.depose_par === moi)
    return { etape, empeche: "C'est votre propre demande : une autre personne doit décider." };
  if (etape === "tresorier" && d.comm_par === moi)
    return {
      etape,
      empeche: "Vous l'avez déjà validée comme commissaire : le trésorier doit l'accorder.",
    };
  return { etape };
}

/** La prochaine réunion prévue (les séances arrivent de la plus récente à la plus ancienne). */
export const prochaineSeance = <T extends { statut: string; date_seance: string }>(
  seances: T[] | undefined,
  jour = aujourdhui(),
): T | undefined =>
  [...(seances ?? [])].reverse().find((s) => s.statut === "prevue" && s.date_seance >= jour);
