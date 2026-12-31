import {
  createContext,
  useContext,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { KeyRound, LogIn, ShieldCheck, LoaderCircle, LogOut } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  emailDeConnexion,
  messageConnexion,
  motDePasseSchema,
  type Droits,
} from "@/lib/coti-acces";

/** Supabase est-il configuré ? Sans lui, l'application ne peut rien afficher. */
function supabaseConfigure(): boolean {
  const env = import.meta.env as Record<string, string | undefined>;
  return Boolean(env["VITE_SUPABASE_URL"] && env["VITE_SUPABASE_PUBLISHABLE_KEY"]);
}

type EtatSession = {
  etat: "non_configure" | "chargement" | "deconnecte" | "connecte";
  droits: Droits | null;
  erreur: string | null;
};

const SessionContext = createContext<EtatSession>({
  etat: "non_configure",
  droits: null,
  erreur: null,
});
export const useSession = () => useContext(SessionContext);

export async function seDeconnecter() {
  await supabase.auth.signOut();
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const configure = supabaseConfigure();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const client = useQueryClient();

  useEffect(() => {
    if (!configure) return;
    let actif = true;
    let personne: string | null = null;
    void supabase.auth.getSession().then(({ data }) => actif && setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_evt, s) => {
      // Téléphone partagé : rien de la personne précédente ne reste en mémoire.
      const suivante = s?.user.id ?? null;
      if (personne && personne !== suivante) client.clear();
      personne = suivante;
      setSession(s);
      void client.invalidateQueries({ queryKey: ["mes_droits"] });
    });
    return () => {
      actif = false;
      data.subscription.unsubscribe();
    };
  }, [configure, client]);

  const droits = useQuery({
    queryKey: ["mes_droits", session?.user.id ?? null],
    enabled: configure && !!session,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("mes_droits");
      if (error) throw error;
      return data as Droits;
    },
  });

  const valeur: EtatSession = {
    etat: !configure
      ? "non_configure"
      : session === undefined || (session && droits.isPending)
        ? "chargement"
        : session
          ? "connecte"
          : "deconnecte",
    droits: droits.data ?? null,
    erreur: droits.error ? "Vos droits n'ont pas pu être chargés. Vérifiez la connexion." : null,
  };
  return <SessionContext.Provider value={valeur}>{children}</SessionContext.Provider>;
}

function Cadre({ children }: { children: ReactNode }) {
  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark">
            c<span />
          </span>
          <span>
            coti<span className="brand-dot">.</span>
          </span>
        </div>
        {children}
      </div>
    </div>
  );
}

export function EcranAttente() {
  return (
    <Cadre>
      <div className="auth-wait" role="status">
        <LoaderCircle size={22} className="spin" />
        Chargement de votre espace…
      </div>
    </Cadre>
  );
}

export function EcranConnexion() {
  const [identifiant, setIdentifiant] = useState("");
  const [mdp, setMdp] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    const cible = emailDeConnexion(identifiant);
    if (!cible.ok) return setErreur(cible.message);
    setEnvoi(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: cible.email,
      password: mdp,
    });
    setEnvoi(false);
    if (error) setErreur(messageConnexion(error.message));
  }

  return (
    <Cadre>
      <h1 className="auth-title">Bienvenue</h1>
      <p className="auth-lead">
        Connectez-vous avec l'identifiant et le mot de passe remis par l'administrateur.
      </p>
      <form className="demo-form" onSubmit={envoyer}>
        <label>
          Identifiant
          <input
            autoComplete="username"
            autoCapitalize="none"
            required
            value={identifiant}
            onChange={(e) => setIdentifiant(e.target.value)}
            placeholder="ex. aminou (ou e-mail pour l'administrateur)"
          />
        </label>
        <label>
          Mot de passe
          <input
            type="password"
            autoComplete="current-password"
            required
            value={mdp}
            onChange={(e) => setMdp(e.target.value)}
          />
        </label>
        {erreur && (
          <p className="auth-error" role="alert">
            {erreur}
          </p>
        )}
        <button className="btn primary" type="submit" disabled={envoi}>
          {envoi ? <LoaderCircle size={16} className="spin" /> : <LogIn size={16} />}Se connecter
        </button>
      </form>
      <p className="auth-foot">
        <ShieldCheck size={14} />
        Mot de passe oublié ? Demandez-en un nouveau à l'administrateur.
      </p>
    </Cadre>
  );
}

export function FormulaireMotDePasse({ onFini }: { onFini?: () => void }) {
  const [mdp, setMdp] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const client = useQueryClient();

  async function changer() {
    const ok = motDePasseSchema.safeParse(mdp);
    if (!ok.success) return ok.error.issues[0]?.message ?? "Mot de passe invalide.";
    if (mdp !== confirmation) return "Les deux mots de passe ne sont pas identiques.";
    const { error } = await supabase.auth.updateUser({ password: mdp });
    if (error)
      return /same|different/i.test(error.message)
        ? "Choisissez un mot de passe différent de l'actuel."
        : "Le mot de passe n'a pas pu être changé.";
    const { error: e2 } = await supabase.rpc("mot_de_passe_change");
    if (e2) return "Mot de passe changé, mais l'enregistrement a échoué. Reconnectez-vous.";
    return null;
  }

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnvoi(true);
    const probleme = await changer();
    setEnvoi(false);
    if (probleme) return setErreur(probleme);
    await client.invalidateQueries({ queryKey: ["mes_droits"] });
    onFini?.();
  }

  return (
    <form className="demo-form" onSubmit={envoyer}>
      <label>
        Nouveau mot de passe
        <input
          type="password"
          autoComplete="new-password"
          required
          value={mdp}
          onChange={(e) => setMdp(e.target.value)}
        />
        <span className="field-help">8 caractères au moins.</span>
      </label>
      <label>
        Confirmez-le
        <input
          type="password"
          autoComplete="new-password"
          required
          value={confirmation}
          onChange={(e) => setConfirmation(e.target.value)}
        />
      </label>
      {erreur && (
        <p className="auth-error" role="alert">
          {erreur}
        </p>
      )}
      <button className="btn primary" type="submit" disabled={envoi}>
        {envoi ? <LoaderCircle size={16} className="spin" /> : <KeyRound size={16} />}
        Enregistrer mon mot de passe
      </button>
    </form>
  );
}

export function EcranNouveauMotDePasse({ nom }: { nom: string }) {
  return (
    <Cadre>
      <h1 className="auth-title">Bonjour {nom.split(" ")[0]}</h1>
      <p className="auth-lead">
        Pour protéger votre compte, choisissez votre propre mot de passe. Vous l'utiliserez à chaque
        connexion.
      </p>
      <FormulaireMotDePasse />
    </Cadre>
  );
}

export function EcranNonConfigure() {
  return (
    <Cadre>
      <h1 className="auth-title">Application non configurée</h1>
      <p className="auth-lead">
        L'adresse de la base de données manque sur ce site. La personne qui l'a installé doit
        renseigner VITE_SUPABASE_URL et VITE_SUPABASE_PUBLISHABLE_KEY, puis le publier de nouveau.
      </p>
    </Cadre>
  );
}

export function EcranSansAcces({ message }: { message?: string | null }) {
  const client = useQueryClient();
  return (
    <Cadre>
      <h1 className="auth-title">Accès indisponible</h1>
      <p className="auth-lead">
        {message ??
          "Ce compte n'est rattaché à aucun membre actif de l'association. Contactez l'administrateur."}
      </p>
      <div className="auth-actions">
        <button
          className="btn primary"
          onClick={() => void client.invalidateQueries({ queryKey: ["mes_droits"] })}
        >
          Réessayer
        </button>
        <button className="btn outline" onClick={() => void seDeconnecter()}>
          <LogOut size={16} />
          Se déconnecter
        </button>
      </div>
    </Cadre>
  );
}
