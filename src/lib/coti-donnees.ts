// Accès aux données de Supabase. Les droits sont appliqués par la base (Row Level Security) :
// chaque lecture ne renvoie que ce que la personne connectée a le droit de voir.
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { messageServeur, type RoleBase } from "@/lib/coti-acces";
import type { LigneMois } from "@/lib/coti-calculs";

// ---------------------------------------------------------------- Types (voir sql/0001 et sql/0004)
export type Membre = {
  id: string;
  user_id: string | null;
  nom_complet: string;
  identifiant: string;
  telephone: string | null;
  roles: RoleBase[];
  actif: boolean;
  adhesion: string;
};
export type Solde = {
  membre_id: string;
  nom_complet: string;
  actif: boolean;
  total_cotise: number;
  cotisation_attendue: number;
  reste_a_cotiser: number;
  dette_prets: number;
  amendes_impayees: number;
  aides_recues: number;
  cagnottes_recues: number;
};
export type Operation = {
  id: number;
  membre_id: string | null;
  membre_nom: string | null;
  type: string;
  sens: 1 | -1;
  montant: number;
  seance_id: string | null;
  demande_id: string | null;
  annule_id: number | null;
  motif: string | null;
  saisi_par_nom: string | null;
  annulee: boolean;
  cree_le: string;
};
export type Demande = {
  id: string;
  membre_id: string | null;
  demandeur: string | null;
  type: string;
  montant: number;
  motif: string;
  duree_mois: number | null;
  statut: string;
  interet_du: number;
  taux_applique: number | null;
  depose_par: string;
  depose_par_nom: string;
  comm_par: string | null;
  commissaire_nom: string | null;
  comm_le: string | null;
  comm_motif: string | null;
  tresorier_nom: string | null;
  tres_le: string | null;
  tres_motif: string | null;
  reste_du: number | null;
  cree_le: string;
};
export type Echeance = { id: string; numero: number; date_echeance: string; montant_du: number };
export type Amende = {
  id: string;
  membre_id: string;
  motif: string;
  montant: number;
  statut: string;
  signale_par: string;
  cree_le: string;
};
export type Seance = {
  id: string;
  date_seance: string;
  heure: string | null;
  lieu: string | null;
  hote_id: string | null;
  titre: string | null;
  statut: "prevue" | "tenue" | "annulee";
  montant_cotisation: number | null;
};
export type StatutPresence = "present" | "retard" | "absent" | "excuse";
export type Presence = { seance_id: string; membre_id: string; statut: StatutPresence };
export type Tour = {
  id: string;
  cycle: number;
  ordre: number;
  membre_id: string;
  seance_id: string | null;
  montant_cagnotte: number | null;
  operation_id: number | null;
};
export type PieceJointe = { id: string; chemin: string; type_mime: string; taille: number };
export type Rapport = {
  id: string;
  type: "reunion" | "bureau";
  seance_id: string | null;
  titre: string;
  contenu: string;
  auteur_id: string;
  publie_le: string;
  pieces_jointes: PieceJointe[];
};
export type Annonce = {
  id: string;
  titre: string;
  contenu: string;
  auteur_id: string;
  publie_le: string;
};
export type Souvenir = {
  id: string;
  seance_id: string | null;
  chemin: string;
  type_mime: string;
  legende: string | null;
  ajoute_par: string;
  cree_le: string;
  url?: string;
};
export type Bilan = {
  id: string;
  mois: string;
  chiffres: {
    entrees?: number;
    sorties?: number;
    par_type?: Record<string, number>;
    caisse_fin_de_mois?: number;
    prets_en_cours?: number;
    amendes_impayees?: number;
  };
  commentaire: string | null;
  statut: "brouillon" | "valide";
  prepare_par: string | null;
  valide_par: string | null;
  valide_le: string | null;
};
export type Notification = {
  id: number;
  evenement: string;
  titre: string;
  cible_type: string | null;
  lu: boolean;
  cree_le: string;
};
export type LigneJournal = {
  id: number;
  acteur_id: string | null;
  action: string;
  table_cible: string;
  cible_id: string | null;
  details: Record<string, unknown> | null;
  cree_le: string;
};
export type Bareme = { motif: string; montant: number };
export type Parametres = {
  nom_association: string;
  cotisation_seance: number;
  mode_interet: "unique" | "mensuel" | "aucun";
  taux_interet_pct: number;
  duree_max_mois: number;
  plafond_pret: number;
  bareme_amendes: Bareme[];
};
export type Delegation = {
  id: string;
  role: string;
  titulaire_id: string;
  debut: string;
  fin: string;
  motif: string;
};
export type Retard = {
  demande_id: string;
  membre_id: string;
  nom_complet: string;
  du_a_ce_jour: number;
  rembourse: number;
};

// ---------------------------------------------------------------- Lecture
type Reponse = { data: unknown; error: { message: string } | null };

/** Toutes les lectures sont rangées sous « coti » : une écriture réussie les rafraîchit toutes. */
const RACINE = "coti";
/** Des comptes se lisent frais : chaque écran ou fenêtre qui s'ouvre relit la base. */
const FRAICHEUR = 1_000;

async function lire<T>(requete: PromiseLike<Reponse>): Promise<T> {
  const { data, error } = await requete;
  if (error) throw new Error(messageServeur(error.message));
  return data as T;
}

function useLecture<T>(
  cle: unknown[],
  requete: () => PromiseLike<Reponse>,
  options: { actif?: boolean; rafraichir?: number } = {},
): UseQueryResult<T, Error> {
  return useQuery<T, Error>({
    queryKey: [RACINE, ...cle],
    queryFn: () => lire<T>(requete()),
    staleTime: FRAICHEUR,
    enabled: options.actif ?? true,
    ...(options.rafraichir ? { refetchInterval: options.rafraichir } : {}),
  });
}

export const useMembres = () =>
  useLecture<Membre[]>(["membres"], () =>
    supabase
      .from("membres")
      .select("id, user_id, nom_complet, identifiant, telephone, roles, actif, adhesion")
      .order("nom_complet"),
  );

/** Retrouve le nom d'un membre à partir de son id. */
export function useNoms() {
  const { data } = useMembres();
  return (id: string | null | undefined) =>
    (id && data?.find((m) => m.id === id)?.nom_complet) || "—";
}

export const useParametres = () =>
  useLecture<Parametres>(["parametres"], () => supabase.from("parametres").select("*").single());

export const useCaisse = (actif: boolean) =>
  useLecture<{ solde: number; nb_operations: number }>(
    ["caisse"],
    () => supabase.from("v_caisse").select("solde, nb_operations").single(),
    { actif },
  );

export const useSoldes = (actif = true) =>
  useLecture<Solde[]>(
    ["soldes"],
    () => supabase.from("v_soldes_membres").select("*").order("nom_complet"),
    { actif },
  );

export const useMois = (actif: boolean) =>
  useLecture<LigneMois[]>(["mois"], () => supabase.from("v_mois").select("*").order("mois"), {
    actif,
  });

export type FiltreOperations = { membreId?: string; type?: string; du?: string; au?: string };
const PAGE = 50;

function requeteOperations(filtre: FiltreOperations) {
  let q = supabase.from("v_operations").select("*");
  if (filtre.membreId) q = q.eq("membre_id", filtre.membreId);
  if (filtre.type) q = q.eq("type", filtre.type);
  if (filtre.du) q = q.gte("cree_le", new Date(`${filtre.du}T00:00:00`).toISOString());
  if (filtre.au) q = q.lte("cree_le", new Date(`${filtre.au}T23:59:59.999`).toISOString());
  return q.order("cree_le", { ascending: false }).order("id", { ascending: false });
}

export const useOperations = (filtre: FiltreOperations = {}, actif = true) =>
  useInfiniteQuery({
    queryKey: [RACINE, "operations", filtre],
    enabled: actif,
    staleTime: FRAICHEUR,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      lire<Operation[]>(requeteOperations(filtre).range(pageParam, pageParam + PAGE - 1)),
    getNextPageParam: (derniere, pages) =>
      derniere.length === PAGE ? pages.length * PAGE : undefined,
  });

/** Toutes les opérations d'un filtre, pour l'export (l'API en renvoie 1 000 au plus à la fois). */
export async function toutesLesOperations(filtre: FiltreOperations): Promise<Operation[]> {
  const lot = 1000;
  const lignes: Operation[] = [];
  for (let debut = 0; ; debut += lot) {
    const page = await lire<Operation[]>(requeteOperations(filtre).range(debut, debut + lot - 1));
    lignes.push(...page);
    if (page.length < lot) return lignes;
  }
}

/** Les membres qui ont déjà cotisé pour une séance. */
export const useCotisationsSeance = (seanceId: string) =>
  useLecture<{ membre_id: string; montant: number }[]>(
    ["cotisations_seance", seanceId],
    () =>
      supabase
        .from("v_operations")
        .select("membre_id, montant")
        .eq("seance_id", seanceId)
        .eq("type", "cotisation")
        .eq("annulee", false),
    { actif: !!seanceId },
  );

/** membreId : seulement les demandes de cette personne (ou déposées par elle). */
export const useDemandes = (membreId?: string) =>
  useLecture<Demande[]>(["demandes", membreId ?? "toutes"], () => {
    let q = supabase.from("v_demandes").select("*");
    if (membreId) q = q.or(`membre_id.eq.${membreId},depose_par.eq.${membreId}`);
    return q.order("cree_le", { ascending: false }).limit(500);
  });

export const useEcheances = (demandeId: string, actif: boolean) =>
  useLecture<Echeance[]>(
    ["echeances", demandeId],
    () => supabase.from("echeances").select("*").eq("demande_id", demandeId).order("numero"),
    { actif },
  );

export const useRetards = (actif: boolean) =>
  useLecture<Retard[]>(["retards"], () => supabase.from("v_retards").select("*"), { actif });

export const useAmendes = (membreId?: string) =>
  useLecture<Amende[]>(["amendes", membreId ?? "toutes"], () => {
    let q = supabase.from("amendes").select("*");
    if (membreId) q = q.eq("membre_id", membreId);
    return q.order("cree_le", { ascending: false }).limit(500);
  });

export const useTours = () =>
  useLecture<Tour[]>(["tours"], () =>
    supabase.from("tours").select("*").order("cycle").order("ordre"),
  );

export const useSeances = () =>
  useLecture<Seance[]>(["seances"], () =>
    supabase.from("seances").select("*").order("date_seance", { ascending: false }).limit(300),
  );

export const usePresences = (seanceId: string) =>
  useLecture<Presence[]>(["presences", seanceId], () =>
    supabase.from("presences").select("*").eq("seance_id", seanceId),
  );

export const useRapports = () =>
  useLecture<Rapport[]>(["rapports"], () =>
    supabase
      .from("rapports")
      .select("*, pieces_jointes(id, chemin, type_mime, taille)")
      .order("publie_le", { ascending: false })
      .limit(200),
  );

export const useAnnonces = () =>
  useLecture<Annonce[]>(["annonces"], () =>
    supabase.from("annonces").select("*").order("publie_le", { ascending: false }).limit(100),
  );

export const useSouvenirs = () =>
  useQuery<Souvenir[], Error>({
    queryKey: [RACINE, "souvenirs"],
    // Les liens signés durent une heure : on les renouvelle avant.
    staleTime: 45 * 60_000,
    queryFn: async () => {
      const lignes = await lire<Souvenir[]>(
        supabase.from("souvenirs").select("*").order("cree_le", { ascending: false }).limit(200),
      );
      if (!lignes.length) return [];
      const { data } = await supabase.storage.from("souvenirs").createSignedUrls(
        lignes.map((l) => l.chemin),
        3600,
      );
      const urls = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
      return lignes.map((l) => {
        const url = urls.get(l.chemin);
        return url ? { ...l, url } : l;
      });
    },
  });

export const useBilans = (actif = true) =>
  useLecture<Bilan[]>(
    ["bilans"],
    () => supabase.from("bilans").select("*").order("mois", { ascending: false }),
    { actif },
  );

export const useNotifications = (actif = true) =>
  useLecture<Notification[]>(
    ["notifications"],
    () =>
      supabase
        .from("notifications")
        .select("id, evenement, titre, cible_type, lu, cree_le")
        .order("cree_le", { ascending: false })
        .limit(100),
    { actif, rafraichir: 60_000 },
  );

export const useJournal = (table: string) =>
  useInfiniteQuery({
    queryKey: [RACINE, "journal", table],
    staleTime: FRAICHEUR,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => {
      let q = supabase.from("journal").select("*");
      if (table) q = q.eq("table_cible", table);
      return lire<LigneJournal[]>(
        q.order("id", { ascending: false }).range(pageParam, pageParam + PAGE - 1),
      );
    },
    getNextPageParam: (derniere, pages) =>
      derniere.length === PAGE ? pages.length * PAGE : undefined,
  });

export const useDelegations = (actif: boolean) =>
  useLecture<Delegation[]>(
    ["delegations"],
    () => supabase.from("delegations").select("*").order("debut", { ascending: false }).limit(50),
    { actif },
  );

// ---------------------------------------------------------------- Écriture
/**
 * Une écriture : message de réussite, erreur en français, puis tout est relu.
 * Rien n'est affiché comme enregistré avant la réponse de la base.
 */
export function useEcriture<V>(
  executer: (v: V) => Promise<unknown>,
  { succes, fini }: { succes: string | ((v: V) => string); fini?: () => void },
) {
  const client = useQueryClient();
  return useMutation<unknown, Error, V>({
    mutationFn: executer,
    onSuccess: async (_r, v) => {
      toast.success(typeof succes === "function" ? succes(v) : succes);
      fini?.();
      await client.invalidateQueries({ queryKey: [RACINE] });
    },
    onError: (e) => toast.error(e.message),
  });
}

/** Appelle une fonction de gestion de la base (sql/0003 et sql/0007). */
export const appeler = (fonction: string, args: Record<string, unknown> = {}) =>
  lire<unknown>(supabase.rpc(fonction, args));

/**
 * Écriture directe sur une table de la vie de l'association. Quand la base refuse une modification,
 * elle ne renvoie aucune ligne : on le dit au lieu de laisser croire que c'est enregistré.
 */
export async function ecrire<T = { id: string }>(requete: PromiseLike<Reponse>): Promise<T[]> {
  const lignes = await lire<T[]>(requete);
  if (!lignes?.length) throw new Error("Vous n'avez pas le droit de faire cette opération.");
  return lignes;
}

// ---------------------------------------------------------------- Fichiers
const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "video/mp4": "mp4",
};
const TAILLE_MAX = { "pieces-jointes": 10 * 1024 * 1024, souvenirs: 50 * 1024 * 1024 };

/** Réduit une photo à 1 600 px : envoi bien plus rapide et moins de place occupée. */
async function alleger(fichier: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(fichier.type) || fichier.size < 400_000) return fichier;
  try {
    const image = await createImageBitmap(fichier);
    const echelle = Math.min(1, 1600 / Math.max(image.width, image.height));
    const toile = document.createElement("canvas");
    toile.width = Math.round(image.width * echelle);
    toile.height = Math.round(image.height * echelle);
    toile.getContext("2d")!.drawImage(image, 0, 0, toile.width, toile.height);
    const blob = await new Promise<Blob | null>((ok) => toile.toBlob(ok, "image/jpeg", 0.82));
    return blob && blob.size < fichier.size ? blob : fichier;
  } catch {
    return fichier;
  }
}

export async function envoyerFichier(
  espace: "pieces-jointes" | "souvenirs",
  fichier: File,
): Promise<{ chemin: string; type_mime: string; taille: number }> {
  const contenu = await alleger(fichier);
  const extension = EXTENSIONS[contenu.type];
  if (!extension) throw new Error(`« ${fichier.name} » : ce type de fichier n'est pas accepté.`);
  if (contenu.size > TAILLE_MAX[espace])
    throw new Error(
      `« ${fichier.name} » est trop lourd (${TAILLE_MAX[espace] / 1024 / 1024} Mo au maximum).`,
    );
  const chemin = `${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage
    .from(espace)
    .upload(chemin, contenu, { contentType: contenu.type });
  if (error) throw new Error(`« ${fichier.name} » n'a pas pu être envoyé. Réessayez.`);
  return { chemin, type_mime: contenu.type, taille: contenu.size };
}

export const supprimerFichiers = (espace: "pieces-jointes" | "souvenirs", chemins: string[]) =>
  supabase.storage.from(espace).remove(chemins);

export async function lienPieceJointe(chemin: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from("pieces-jointes")
    .createSignedUrl(chemin, 300);
  if (error || !data) throw new Error("Ce fichier n'a pas pu être ouvert.");
  return data.signedUrl;
}
