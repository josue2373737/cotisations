import { createFileRoute, notFound } from '@tanstack/react-router';
import { navigation } from '../components/coti-data';
import { SectionPage } from '../components/coti-sections';
export const Route = createFileRoute('/$section')({
  validateSearch: (s: Record<string, unknown>): { q?: string } => typeof s['q'] === 'string' ? { q:s['q'] } : {},
  beforeLoad: ({params}) => { if(!navigation.some(n => n.slug === params.section && n.slug)) throw notFound(); },
  head: ({params}) => { const title = navigation.find(n => n.slug === params.section)?.name ?? 'coti'; const description = `Découvrez ${title.toLowerCase()} dans la conception Premium de coti.`; return {meta:[{title:`${title} · coti`},{name:'description',content:description},{property:'og:title',content:`${title} · coti`},{property:'og:description',content:description},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}; },
  component: Page,
});
function Page() { const {section} = Route.useParams(); const {q} = Route.useSearch(); const navigate = Route.useNavigate(); return <SectionPage section={section} query={q ?? ''} setQuery={q => navigate({to:'.',search:q ? {q} : {}})}/>; }
