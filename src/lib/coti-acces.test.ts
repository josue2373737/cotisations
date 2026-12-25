import { describe, expect, it } from "vitest";
import {
  emailDeConnexion,
  emailDuCompte,
  identifiantSchema,
  initiales,
  messageConnexion,
  messageServeur,
  motDePasseProvisoire,
  motDePasseSchema,
  rolesDisponibles,
  type Droits,
} from "./coti-acces";

const membre = (roles: Droits["roles"], admin = false): Droits => ({
  type: admin ? "admin" : "membre",
  admin,
  roles,
  membre: {
    id: "m1",
    identifiant: "aminou",
    nom_complet: "Aminou Bello",
    roles,
    doit_changer_mdp: false,
  },
});

describe("comptes coti", () => {
  it("transforme l'identifiant en adresse interne", () => {
    expect(emailDuCompte("  Aminou ")).toBe("aminou@membres.coti.app");
  });

  it("refuse les identifiants avec accents ou trop courts", () => {
    expect(identifiantSchema.safeParse("aminou.b").success).toBe(true);
    expect(identifiantSchema.safeParse("émilie").success).toBe(false);
    expect(identifiantSchema.safeParse("ab").success).toBe(false);
  });

  it("exige 8 caractères pour le mot de passe", () => {
    expect(motDePasseSchema.safeParse("1234567").success).toBe(false);
    expect(motDePasseSchema.safeParse("12345678").success).toBe(true);
  });

  it("génère un mot de passe provisoire sans caractère ambigu", () => {
    const mdp = motDePasseProvisoire();
    expect(mdp).toHaveLength(10);
    expect(mdp).toMatch(/^[a-hj-km-np-z2-9]+$/);
  });
});

describe("vues disponibles", () => {
  it("un membre simple n'a que la vue membre", () => {
    expect(rolesDisponibles(membre([]))).toEqual(["Membre"]);
  });

  it("un membre du bureau garde aussi la vue membre, rôle principal en premier", () => {
    expect(rolesDisponibles(membre(["tresorier", "president"]))).toEqual([
      "Président",
      "Trésorier",
      "Membre",
    ]);
  });

  it("l'administrateur seul n'a que la vue administrateur", () => {
    expect(rolesDisponibles({ type: "admin", admin: true, roles: [], membre: null })).toEqual([
      "Administrateur",
    ]);
  });

  it("personne connectée sans droits : aucune vue", () => {
    expect(rolesDisponibles({ type: "aucun", admin: false, roles: [], membre: null })).toEqual([]);
    expect(rolesDisponibles(null)).toEqual([]);
  });
});

describe("textes", () => {
  it("calcule les initiales", () => {
    expect(initiales("Aminou Bello")).toBe("AB");
    expect(initiales("Marie Ngo Mbog")).toBe("MM");
    expect(initiales("Awa")).toBe("AW");
  });

  it("traduit les erreurs de connexion", () => {
    expect(messageConnexion("Invalid login credentials")).toBe(
      "Identifiant ou mot de passe incorrect.",
    );
  });

  it("garde les messages métier de la base et masque les erreurs techniques", () => {
    expect(messageServeur("Caisse insuffisante : 25000 FCFA disponibles")).toContain(
      "Caisse insuffisante",
    );
    expect(messageServeur("permission denied for table operations")).toBe(
      "Vous n'avez pas le droit de faire cette opération.",
    );
  });
});

describe("emailDeConnexion", () => {
  it("transforme un identifiant en adresse technique", () => {
    expect(emailDeConnexion(" Aminou ")).toEqual({ ok: true, email: "aminou@membres.coti.app" });
  });
  it("accepte l'adresse e-mail complète de l'administrateur", () => {
    expect(emailDeConnexion("Peha@Gmail.com ")).toEqual({ ok: true, email: "peha@gmail.com" });
  });
  it("refuse une adresse ou un identifiant mal formés", () => {
    expect(emailDeConnexion("peha@").ok).toBe(false);
    expect(emailDeConnexion("a").ok).toBe(false);
  });
});
