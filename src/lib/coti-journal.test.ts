import { describe, expect, it } from "vitest";
import { phraseJournal, type Contexte } from "./coti-journal";

const c: Contexte = {
  nom: (id) => (id === "g" ? "Gilles Tamo" : "—"),
  objet: (table, id) => (table === "demandes" && id === "d" ? "la demande de Gilles" : undefined),
};
const dire = (action: string, table_cible: string, details: Record<string, unknown>, id = "d") =>
  phraseJournal({ action, table_cible, details, cible_id: id }, c).replace(/\s/g, " ");

describe("journal raconté en français", () => {
  it("décrit l'argent", () => {
    expect(
      dire("insert", "operations", { type: "cotisation", montant: 10000, membre_id: "g" }),
    ).toBe("a enregistré : cotisation de 10 000 FCFA pour Gilles Tamo");
    expect(
      dire("insert", "operations", { type: "annulation", montant: 10000, motif: "Doublon" }),
    ).toBe("a annulé une opération de 10 000 FCFA : Doublon");
  });
  it("suit une demande jusqu'à l'accord", () => {
    expect(dire("update", "demandes", { statut: "validee" })).toContain("comme commissaire");
    expect(dire("update", "demandes", { statut: "accordee", tres_par: "x" })).toContain(
      "l'argent est sorti",
    );
    expect(dire("update", "demandes", { statut: "accordee" })).toContain("a rouvert");
  });
  it("explique les changements de rôle", () => {
    expect(dire("update", "membres", { roles: ["tresorier"] }, "g")).toBe(
      "a changé les rôles de Gilles Tamo : trésorier",
    );
    expect(dire("update", "membres", { roles: [] }, "g")).toContain("simple membre");
  });
  it("reste lisible devant une ligne inconnue", () => {
    expect(dire("insert", "autre", {})).toBe("a publié une ligne de autre");
  });
});
