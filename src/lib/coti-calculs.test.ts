import { describe, expect, it } from "vitest";
import {
  decisionPossible,
  etatEcheances,
  evolutionCaisse,
  graduations,
  prochaineSeance,
} from "./coti-calculs";

describe("évolution de la caisse", () => {
  it("cumule les mois et comble ceux sans opération", () => {
    const points = evolutionCaisse(
      [
        { mois: "2026-11-01", type: "cotisation", entrees: 100, sorties: 0 },
        { mois: "2027-01-01", type: "cotisation", entrees: 50, sorties: 0 },
        { mois: "2027-01-01", type: "pret", entrees: 0, sorties: 120 },
      ],
      new Date(2027, 1, 10),
    );
    expect(points.map((p) => [p.mois, p.solde])).toEqual([
      ["2026-11-01", 100],
      ["2026-12-01", 100],
      ["2027-01-01", 30],
      ["2027-02-01", 30],
    ]);
  });
  it("reste vide sans opération", () => expect(evolutionCaisse([])).toEqual([]));
});

describe("graduations d'un axe", () => {
  it("donne des pas ronds qui couvrent le maximum", () => {
    expect(graduations(360_000)).toEqual([0, 100_000, 200_000, 300_000, 400_000]);
    for (const max of [1, 7, 999, 12_345, 5_000_000])
      expect(graduations(max).at(-1)).toBeGreaterThanOrEqual(max);
  });
  it("ne tourne pas en rond quand tout est à zéro", () => expect(graduations(0)).toEqual([0, 1]));
});

describe("échéancier d'un prêt", () => {
  const e = (date_echeance: string) => ({ montant_du: 100, date_echeance });
  it("couvre les échéances dans l'ordre et signale les retards", () => {
    const etats = etatEcheances(
      [e("2026-10-01"), e("2026-11-01"), e("2026-12-01"), e("2027-01-01")],
      150,
      "2026-11-15",
    ).map((x) => x.etat);
    expect(etats).toEqual(["payee", "retard", "avenir", "avenir"]);
  });
  it("montre une échéance future payée en partie", () => {
    expect(etatEcheances([e("2027-01-01")], 40, "2026-12-31")[0]?.etat).toBe("partielle");
  });
});

describe("qui peut décider d'une demande", () => {
  const demande = { statut: "soumise", membre_id: "gilles", depose_par: "gilles", comm_par: null };
  const validee = { ...demande, statut: "validee", comm_par: "boris" };
  it("suit le circuit commissaire puis trésorier", () => {
    expect(decisionPossible(demande, "boris", true, false)).toEqual({ etape: "commissaire" });
    expect(decisionPossible(demande, "carine", false, true)).toBeNull();
    expect(decisionPossible(validee, "carine", false, true)).toEqual({ etape: "tresorier" });
  });
  it("empêche de décider pour soi ou deux fois", () => {
    expect(decisionPossible(demande, "gilles", true, true)?.empeche).toMatch(/propre demande/);
    expect(decisionPossible(validee, "boris", true, true)?.empeche).toMatch(/déjà validée/);
  });
  it("ne propose rien sur une demande terminée", () => {
    expect(decisionPossible({ ...demande, statut: "soldee" }, "boris", true, true)).toBeNull();
  });
});

describe("prochaine réunion", () => {
  const s = (date_seance: string, statut = "prevue") => ({ date_seance, statut });
  it("prend la plus proche encore prévue, aujourd'hui compris", () => {
    const seances = [s("2027-02-01"), s("2027-01-10"), s("2027-01-05", "annulee"), s("2026-12-01")];
    expect(prochaineSeance(seances, "2027-01-02")?.date_seance).toBe("2027-01-10");
    expect(prochaineSeance(seances, "2027-01-10")?.date_seance).toBe("2027-01-10");
    expect(prochaineSeance(seances, "2027-03-01")).toBeUndefined();
  });
});
