import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { Bell, ChevronDown, HelpCircle, KeyRound, LogOut, Menu, Search } from "lucide-react";
import { toast } from "sonner";
import { Fenetre } from "./coti-commun";
import { GROUPES, navigation } from "./coti-navigation";
import { useVue, VueContext } from "./coti-vue";
import {
  EcranAttente,
  EcranConnexion,
  EcranNonConfigure,
  EcranNouveauMotDePasse,
  EcranSansAcces,
  FormulaireMotDePasse,
  seDeconnecter,
  useSession,
} from "./coti-session";
import { initiales, rolesDisponibles, rubriqueOuverte, type Droits } from "@/lib/coti-acces";
import { decisionPossible } from "@/lib/coti-calculs";
import { useDemandes, useMembres, useNotifications, useParametres } from "@/lib/coti-donnees";

export function CotiShell({ children }: { children: ReactNode }) {
  const { etat, droits, erreur } = useSession();
  if (etat === "non_configure") return <EcranNonConfigure />;
  if (etat === "chargement") return <EcranAttente />;
  if (etat === "deconnecte") return <EcranConnexion />;
  if (!droits || droits.type === "aucun") return <EcranSansAcces message={erreur} />;
  if (droits.membre?.doit_changer_mdp)
    return <EcranNouveauMotDePasse nom={droits.membre.nom_complet} />;
  return <Espace droits={droits}>{children}</Espace>;
}

function Espace({ droits, children }: { droits: Droits; children: ReactNode }) {
  const vues = rolesDisponibles(droits);
  const [choix, setChoix] = useState("");
  const vue = vues.includes(choix) ? choix : (vues[0] ?? "Membre");
  const nom = droits.membre?.nom_complet ?? "Administrateur";
  const moi = droits.membre?.id ?? "";
  const valeur = useMemo(() => ({ vue, nom, moi }), [vue, nom, moi]);
  const [menu, setMenu] = useState(false);
  const [compte, setCompte] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setMenu(false), [pathname]);

  return (
    <VueContext.Provider value={valeur}>
      <div className="app-shell">
        {menu && (
          <button
            className="sidebar-scrim"
            aria-label="Fermer la navigation"
            onClick={() => setMenu(false)}
          />
        )}
        <Navigation ouverte={menu} chemin={pathname} />
        <div className="workspace">
          <header className="topbar">
            <div className="topbar-left">
              <button
                className="mobile-toggle icon-button"
                aria-label="Ouvrir la navigation"
                onClick={() => setMenu(true)}
              >
                <Menu size={22} />
              </button>
              <span>{vue === "Membre" ? "Espace membre" : vue}</span>
            </div>
            <div className="topbar-right">
              <Recherche />
              <Link
                to="/$section"
                params={{ section: "guide" }}
                className="icon-button help-top"
                aria-label="Guide"
              >
                <HelpCircle size={19} />
              </Link>
              {moi && <Cloche />}
              <button
                className="profile"
                aria-label={`Mon compte : ${nom}, ${vue}`}
                onClick={() => setCompte(true)}
              >
                <span className="avatar profile-avatar">{initiales(nom)}</span>
                <span className="profile-text">
                  <strong>{nom}</strong>
                  <small>{vue}</small>
                </span>
                <ChevronDown size={14} />
              </button>
            </div>
          </header>
          <main>{children}</main>
          <footer className="app-footer">
            <span>coti · Ensemble, on avance.</span>
          </footer>
        </div>
        {compte && (
          <MonCompte
            vues={vues}
            setVue={setChoix}
            droits={droits}
            onClose={() => setCompte(false)}
          />
        )}
      </div>
    </VueContext.Provider>
  );
}

function Navigation({ ouverte, chemin }: { ouverte: boolean; chemin: string }) {
  const { vue, moi, peut } = useVue();
  const parametres = useParametres();
  const demandes = useDemandes(vue === "Membre" ? moi : undefined);
  const notifications = useNotifications(!!moi);
  const nom = parametres.data?.nom_association ?? "Association";
  const compteurs: Record<string, number> = {
    demandes: (demandes.data ?? []).filter((d) => {
      const p = decisionPossible(d, moi, peut("examiner"), peut("accorder"));
      return p && !p.empeche;
    }).length,
    notifications: (notifications.data ?? []).filter((n) => !n.lu).length,
  };
  return (
    <aside className={`sidebar ${ouverte ? "open" : ""}`}>
      <Link to="/" aria-label="coti, accueil" className="brand">
        <span className="brand-mark">
          c<span />
        </span>
        <span>
          coti<span className="brand-dot">.</span>
        </span>
      </Link>
      <div className="association-switch">
        <div className="association-icon">{nom.charAt(0).toUpperCase()}</div>
        <div>
          <strong>{nom}</strong>
          <small>Ensemble, on avance</small>
        </div>
      </div>
      <nav className="nav-scroll" aria-label="Rubriques">
        {GROUPES.map((g) => {
          const liens = navigation.filter((n) => n.group === g.cle && rubriqueOuverte(vue, n.slug));
          return (
            liens.length > 0 && (
              <div className="nav-group" key={g.cle}>
                <p>{g.titre}</p>
                {liens.map((n) => (
                  <Link
                    key={n.slug}
                    to={n.slug ? "/$section" : "/"}
                    {...(n.slug ? { params: { section: n.slug } } : {})}
                    className={`nav-item ${chemin === `/${n.slug}` ? "active" : ""}`}
                  >
                    <n.icon size={18} />
                    <span>{vue === "Membre" && !n.slug ? "Mon espace" : n.name}</span>
                    {!!compteurs[n.slug] && <span className="nav-count">{compteurs[n.slug]}</span>}
                  </Link>
                ))}
              </div>
            )
          );
        })}
      </nav>
    </aside>
  );
}

function Cloche() {
  const notifications = useNotifications();
  const nombre = (notifications.data ?? []).filter((n) => !n.lu).length;
  return (
    <Link
      to="/$section"
      params={{ section: "notifications" }}
      className="icon-button notification-button"
      aria-label={
        nombre ? `Notifications : ${nombre} non lue${nombre > 1 ? "s" : ""}` : "Notifications"
      }
    >
      <Bell size={19} />
      {nombre > 0 && <i>{nombre > 9 ? "9+" : nombre}</i>}
    </Link>
  );
}

/** Cherche une rubrique ou un membre. */
function Recherche() {
  const { vue } = useVue();
  const [texte, setTexte] = useState("");
  const membres = useMembres();
  const { pathname } = useLocation();
  useEffect(() => setTexte(""), [pathname]);
  const q = texte.trim().toLowerCase();
  const rubriques = navigation.filter(
    (n) => rubriqueOuverte(vue, n.slug) && n.name.toLowerCase().includes(q),
  );
  const personnes = (membres.data ?? [])
    .filter((m) => m.actif && m.nom_complet.toLowerCase().includes(q))
    .slice(0, 5);
  return (
    <div className="global-search">
      <Search size={17} />
      <input
        aria-label="Rechercher une rubrique ou un membre"
        placeholder="Rechercher…"
        value={texte}
        onChange={(e) => setTexte(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setTexte("")}
      />
      {q && (
        <div className="search-results">
          {rubriques.map((n) => (
            <Link
              key={n.slug}
              to={n.slug ? "/$section" : "/"}
              {...(n.slug ? { params: { section: n.slug } } : {})}
              onClick={() => setTexte("")}
            >
              {n.name}
            </Link>
          ))}
          {personnes.map((m) => (
            <Link
              key={m.id}
              to="/$section"
              params={{ section: "membres" }}
              search={{ q: m.nom_complet }}
              onClick={() => setTexte("")}
            >
              {m.nom_complet} <small>Membre</small>
            </Link>
          ))}
          {!rubriques.length && !personnes.length && <p>Aucun résultat</p>}
        </div>
      )}
    </div>
  );
}

function MonCompte({
  vues,
  setVue,
  droits,
  onClose,
}: {
  vues: string[];
  setVue: (v: string) => void;
  droits: Droits;
  onClose: () => void;
}) {
  const { vue, nom } = useVue();
  const [mdp, setMdp] = useState(false);
  return (
    <Fenetre
      titre={nom}
      description={
        droits.membre
          ? `Votre identifiant de connexion : ${droits.membre.identifiant}`
          : "Compte d'administration"
      }
      onClose={onClose}
    >
      {mdp ? (
        <FormulaireMotDePasse
          onFini={() => {
            toast.success("Mot de passe changé.");
            onClose();
          }}
        />
      ) : (
        <div className="account">
          {vues.length > 1 && (
            <fieldset>
              <legend>Voir l'application comme</legend>
              {vues.map((v) => (
                <button
                  key={v}
                  className={`btn ${v === vue ? "primary" : "outline"}`}
                  aria-pressed={v === vue}
                  onClick={() => {
                    setVue(v);
                    onClose();
                  }}
                >
                  {v}
                </button>
              ))}
            </fieldset>
          )}
          <div className="account-actions">
            <button className="btn outline" onClick={() => setMdp(true)}>
              <KeyRound size={16} />
              Changer mon mot de passe
            </button>
            <button className="btn outline" onClick={() => void seDeconnecter()}>
              <LogOut size={16} />
              Se déconnecter
            </button>
          </div>
        </div>
      )}
    </Fenetre>
  );
}
