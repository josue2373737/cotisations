import { createFileRoute, notFound } from "@tanstack/react-router";
import { navigation } from "../components/coti-navigation";
import { SectionPage } from "../components/coti-sections";

export const Route = createFileRoute("/$section")({
  validateSearch: (s: Record<string, unknown>): { q?: string } =>
    typeof s["q"] === "string" ? { q: s["q"] } : {},
  beforeLoad: ({ params }) => {
    if (!navigation.some((n) => n.slug && n.slug === params.section)) throw notFound();
  },
  head: ({ params }) => {
    const page = navigation.find((n) => n.slug === params.section);
    return {
      meta: [
        { title: `${page?.name ?? "coti"} · coti` },
        { name: "description", content: page?.description ?? "" },
      ],
    };
  },
  component: Page,
});

function Page() {
  const { section } = Route.useParams();
  const { q } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <SectionPage
      section={section}
      recherche={q ?? ""}
      setRecherche={(v) => void navigate({ to: ".", search: v ? { q: v } : {}, replace: true })}
    />
  );
}
