import { createContext, useContext } from "react";
import { peut, type Pouvoir } from "@/lib/coti-acces";

export type Vue = {
  /** La vue choisie : « Président », « Trésorier », « Membre »… */
  vue: string;
  nom: string;
  /** Fiche membre de la personne connectée (vide pour un administrateur qui n'est pas membre). */
  moi: string;
};

export const VueContext = createContext<Vue>({ vue: "Membre", nom: "", moi: "" });

export function useVue() {
  const v = useContext(VueContext);
  return { ...v, peut: (p: Pouvoir) => peut(v.vue, p), espaceMembre: v.vue === "Membre" };
}
