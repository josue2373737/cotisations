import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from '@tanstack/react-router';
import { Bell, LogOut, ChevronDown, ChevronsUpDown, HelpCircle, Menu, Search, Sparkles, X, ArrowUpRight, CircleHelp } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog';
import { navigation } from './coti-data';
import { useSession, EcranAttente, EcranConnexion, EcranNouveauMotDePasse, EcranSansAcces, seDeconnecter } from './coti-session';
import { initiales, rolesDisponibles } from '@/lib/coti-acces';

const TOUS_LES_ROLES = ['Président', 'Membre', 'Commissaire aux comptes', 'Trésorier', 'Secrétaire', 'Censeur', 'Conseiller', 'Administrateur'];

const DemoContext = createContext({ role: 'Président', setRole: (_role: string) => {}, nom: 'Josué Magloire', reel: false });
export const useDemo = () => useContext(DemoContext);
export function Brand() { return <div className="brand"><span className="brand-mark">c<span /></span><span>coti<span className="brand-dot">.</span></span></div>; }
export function CotiShell({ children }: { children: ReactNode }) {
  const session = useSession();
  const reel = session.mode === 'reel';
  const droits = session.mode === 'reel' ? session.droits : null;
  const vues = reel ? rolesDisponibles(droits) : TOUS_LES_ROLES;
  const [choix, setRole] = useState('Président');
  const role = vues.includes(choix) ? choix : (vues[0] ?? 'Membre');
  const nom = reel ? (droits?.membre?.nom_complet ?? 'Administrateur') : 'Josué Magloire';
  const [mobile, setMobile] = useState(false);
  const [help, setHelp] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [search, setSearch] = useState('');
  const location = useLocation();
  useEffect(() => { setHydrated(true); }, []);
  useEffect(() => { setMobile(false); setSearch(''); }, [location.pathname]);
  if (session.mode === 'reel') {
    if (session.etat === 'chargement') return <EcranAttente />;
    if (session.etat === 'deconnecte') return <EcranConnexion />;
    if (!session.droits || session.droits.type === 'aucun') return <EcranSansAcces message={session.erreur} />;
    if (session.droits.membre?.doit_changer_mdp) return <EcranNouveauMotDePasse nom={session.droits.membre.nom_complet} />;
  }
  const isMember = role === 'Membre';
  const visibleNav = navigation.filter(item => !isMember || ['', 'demandes', 'reunions', 'annonces', 'notifications', 'guide', 'souvenirs'].includes(item.slug));
  return <DemoContext.Provider value={{ role, setRole, nom, reel }}><div className="app-shell">
    {mobile && <button className="sidebar-scrim" aria-label="Fermer la navigation" onClick={() => setMobile(false)} />}
    <aside className={`sidebar ${mobile ? 'open' : ''}`}>
      <Link to="/" aria-label="coti, accueil"><Brand /></Link>
      <div className="association-switch"><div className="association-icon">C</div><div><strong>Association coti</strong><small>Ensemble, on avance</small></div><ChevronsUpDown size={15}/></div>
      <div className="nav-scroll">{['principal', 'association', 'outils'].map(group => <div className="nav-group" key={group}><p>{group === 'principal' ? 'ESPACE DE GESTION' : group === 'association' ? 'VIE ASSOCIATIVE' : 'OUTILS'}</p>{visibleNav.filter(item => item.group === group).map(item => <Link key={item.slug} to={item.slug ? '/$section' : '/'} {...(item.slug ? { params: { section: item.slug } } : {})} className={`nav-item ${location.pathname === `/${item.slug}` ? 'active' : ''}`}><item.icon size={18}/><span>{isMember && !item.slug ? 'Mon espace' : item.name}</span>{item.count && <span className="nav-count">{item.count}</span>}{['statistiques', 'souvenirs'].includes(item.slug) && <Sparkles size={12} className="premium-spark"/>}</Link>)}</div>)}</div>
      <div className="premium-card"><div><Sparkles size={16}/><strong>Votre espace Premium</strong></div><p>Tous les outils pour faire grandir votre association.</p><Link to="/$section" params={{ section: 'guide' }}>Découvrir les fonctionnalités <ArrowUpRight size={14}/></Link></div>
      <button className="sidebar-help" onClick={() => setHelp(true)}><CircleHelp size={18}/>Besoin d’un coup de main ?</button>
    </aside>
    <div className="workspace"><header className="topbar"><div className="topbar-left"><button className="mobile-toggle icon-button" aria-label="Ouvrir la navigation" onClick={() => setMobile(true)}><Menu size={22}/></button><span>Espace {isMember ? 'membre' : 'bureau'}</span><span className="top-divider"/><span className="premium-badge"><Sparkles size={12}/> PREMIUM</span></div><div className="topbar-right"><div className="global-search"><Search size={17}/><input aria-label="Rechercher une rubrique" placeholder="Rechercher…" value={search} onChange={e => setSearch(e.target.value)}/><kbd>⌘ K</kbd>{search && <div className="search-results">{visibleNav.filter(n => n.name.toLowerCase().includes(search.toLowerCase())).map(n => <Link key={n.slug} to={n.slug ? '/$section' : '/'} {...(n.slug ? {params:{section:n.slug}} : {})}>{n.name}</Link>)}{!visibleNav.some(n => n.name.toLowerCase().includes(search.toLowerCase())) && <p>Aucune rubrique trouvée</p>}</div>}</div><button className="icon-button help-top" aria-label="Aide" onClick={() => setHelp(true)}><HelpCircle size={19}/></button><Link to="/$section" params={{ section: 'notifications' }} className="icon-button notification-button" aria-label="Notifications"><Bell size={19}/><i/></Link><span className="top-divider"/><div className="profile"><span className="avatar profile-avatar">{initiales(nom)}</span><div><strong>{nom}</strong><small>{role}</small></div>{hydrated && vues.length > 1 && <Select value={role} onValueChange={setRole}><SelectTrigger aria-label={reel ? 'Changer de vue' : 'Choisir un rôle de démonstration'} className="role-trigger"><ChevronDown size={14}/></SelectTrigger><SelectContent>{vues.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select>}{reel && <button className="icon-button" aria-label="Se déconnecter" title="Se déconnecter" onClick={() => void seDeconnecter()}><LogOut size={17}/></button>}</div></div></header>
      <div className="demo-bar"><span className="demo-dot"/>{reel ? <span>Connecté <span className="demo-detail">· Les tableaux affichent encore des données de démonstration, sauf la gestion des comptes</span></span> : <span>Mode démonstration <span className="demo-detail">· Données fictives, aucune opération réelle</span></span>}<span>Formule Premium</span></div>
      <main>{children}</main><footer className="app-footer"><span>coti · Ensemble, on avance.</span><span>Un espace pensé pour votre association <span>♡</span></span></footer>
    </div>
    <Dialog open={help} onOpenChange={setHelp}><DialogContent><DialogTitle>Bienvenue dans coti</DialogTitle><DialogDescription>Ce prototype présente l’offre Premium avec des données fictives. Explorez les rubriques et changez de rôle pour découvrir l’espace membre. Aucun paiement ou enregistrement réel n’est effectué.</DialogDescription><Link to="/$section" params={{section:'guide'}} className="btn primary" onClick={() => setHelp(false)}>Consulter le guide</Link></DialogContent></Dialog>
  </div></DemoContext.Provider>;
}