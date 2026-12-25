import { LayoutDashboard, Users, Wallet, HandCoins, CircleAlert, CalendarDays, FileChartColumn, ChartNoAxesCombined, Images, BellRing, ShieldCheck, Settings, BookOpen, Megaphone, Repeat2 } from 'lucide-react';

export const navigation = [
  { name: 'Tableau de bord', slug: '', icon: LayoutDashboard, group: 'principal' },
  { name: 'Membres', slug: 'membres', icon: Users, group: 'principal' },
  { name: 'Finances', slug: 'finances', icon: Wallet, group: 'principal' },
  { name: 'Demandes', slug: 'demandes', icon: HandCoins, group: 'principal', count: 5 },
  { name: 'Amendes', slug: 'amendes', icon: CircleAlert, group: 'principal' },
  { name: 'Tour de tontine', slug: 'tontine', icon: Repeat2, group: 'principal' },
  { name: 'Réunions & rapports', slug: 'reunions', icon: CalendarDays, group: 'association' },
  { name: 'Annonces', slug: 'annonces', icon: Megaphone, group: 'association' },
  { name: 'Bilans mensuels', slug: 'bilans', icon: FileChartColumn, group: 'association' },
  { name: 'Statistiques', slug: 'statistiques', icon: ChartNoAxesCombined, group: 'association' },
  { name: 'Souvenirs', slug: 'souvenirs', icon: Images, group: 'association' },
  { name: 'Notifications', slug: 'notifications', icon: BellRing, group: 'outils' },
  { name: 'Traçabilité', slug: 'tracabilite', icon: ShieldCheck, group: 'outils' },
  { name: 'Paramètres', slug: 'parametres', icon: Settings, group: 'outils' },
  { name: 'Guide & tutoriels', slug: 'guide', icon: BookOpen, group: 'outils' },
];
export const members = [
  { name: 'Marie Ngo Mbog', initials: 'MN', role: 'Membre', paid: 120000, status: 'À jour', tone: 'rose' },
  { name: 'Paul Atangana', initials: 'PA', role: 'Membre', paid: 100000, status: 'En retard', tone: 'blue' },
  { name: 'Estelle Mbarga', initials: 'EM', role: 'Secrétaire', paid: 120000, status: 'À jour', tone: 'gold' },
  { name: 'Jean Pierre Nkol', initials: 'JN', role: 'Trésorier', paid: 120000, status: 'À jour', tone: 'green' },
  { name: 'Aline Mvondo', initials: 'AM', role: 'Membre', paid: 110000, status: 'En retard', tone: 'rose' },
];
export const operations = [
  { name: 'Marie Ngo Mbog', initials: 'MN', type: 'Cotisation', date: '24 déc. 2026', amount: 10000, status: 'Validée', tone: 'rose' },
  { name: 'Paul Atangana', initials: 'PA', type: 'Remboursement', date: '24 déc. 2026', amount: 25000, status: 'Validée', tone: 'blue' },
  { name: 'Estelle Mbarga', initials: 'EM', type: 'Cotisation', date: '23 déc. 2026', amount: 10000, status: 'Validée', tone: 'gold' },
  { name: 'Jean Pierre Nkol', initials: 'JN', type: 'Prêt', date: '23 déc. 2026', amount: -75000, status: 'Validée', tone: 'green' },
];
export const requests = [
  { name: 'Paul Atangana', type: 'Prêt', amount: 150000, reason: 'Développement de mon activité commerciale', stage: 'Commissaire', initials: 'PA', tone: 'blue' },
  { name: 'Aline Mvondo', type: 'Secours', amount: 50000, reason: 'Prise en charge de frais médicaux', stage: 'Trésorier', initials: 'AM', tone: 'rose' },
  { name: 'Marie Ngo Mbog', type: 'Aide', amount: 30000, reason: 'Accompagnement familial', stage: 'Commissaire', initials: 'MN', tone: 'gold' },
];
export const money = (value: number) => new Intl.NumberFormat('fr-FR').format(value);