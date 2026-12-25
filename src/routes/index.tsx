import { createFileRoute } from '@tanstack/react-router';
import { Dashboard } from '../components/coti-dashboard';

export const Route = createFileRoute('/')({
  head: () => ({ meta: [
    { title: 'Tableau de bord · coti' },
    { name: 'description', content: 'Vue d’ensemble de votre association : caisse, cotisations, demandes et prochaines réunions.' },
    { property: 'og:title', content: 'Tableau de bord · coti' },
    { property: 'og:description', content: 'Ensemble, on avance. Découvrez la conception Premium de coti.' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: Dashboard,
});