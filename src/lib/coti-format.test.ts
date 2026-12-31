import { describe, expect, it } from "vitest";
import {
  dansCombien,
  dateCourte,
  debutMois,
  fcfa,
  heure,
  jourIso,
  joursAvant,
  montantCourt,
  versDate,
} from "./coti-format";
import { feuille } from "./coti-export";

/** Les espaces insécables du français deviennent des espaces simples, pour comparer. */
const simple = (t: string) => t.replace(/\s/g, " ");

describe("montants et dates", () => {
  it("écrit les montants à la française", () => {
    expect(simple(fcfa(1_250_000))).toBe("1 250 000 FCFA");
    expect(fcfa(null)).toBe("0 FCFA");
    expect(simple(montantCourt(1_200_000))).toBe("1,2 M");
    expect(simple(montantCourt(450_000))).toBe("450 k");
  });
  it("garde le bon jour quel que soit le fuseau", () => {
    expect(jourIso(versDate("2026-12-31"))).toBe("2026-12-31");
    expect(dateCourte("2027-01-01")).toBe("1 janv. 2027");
    expect(dateCourte(null)).toBe("—");
  });
  it("passe d'une année à l'autre", () => {
    expect(debutMois(1, new Date(2026, 11, 31))).toBe("2027-01-01");
    expect(debutMois(-12, new Date(2026, 11, 31))).toBe("2025-12-01");
  });
  it("compte les jours avant une réunion", () => {
    const soir = new Date(2026, 11, 31, 23, 30);
    expect(joursAvant("2027-01-01", soir)).toBe(1);
    expect(dansCombien("2027-01-01", soir)).toBe("Demain");
    expect(dansCombien("2026-12-31", soir)).toBe("Aujourd'hui");
    expect(dansCombien("2026-12-21", soir)).toBe("Il y a 10 jours");
  });
  it("lit une heure de la base", () => expect(heure("15:00:00")).toBe("15 h 00"));
});

describe("export Excel", () => {
  it("garde les nombres en nombres et les cases vides vides", () => {
    const lignes = feuille(
      [{ nom: "Awa", montant: 10_000, note: null }],
      [
        { titre: "Membre", valeur: (l) => l.nom },
        { titre: "Montant", valeur: (l) => l.montant },
        { titre: "Note", valeur: (l) => l.note },
      ],
    );
    expect(lignes[0]?.map((c) => c?.value)).toEqual(["Membre", "Montant", "Note"]);
    expect(lignes[1]).toEqual([
      { value: "Awa", type: String },
      { value: 10_000, type: Number, format: "#,##0" },
      null,
    ]);
  });
});
