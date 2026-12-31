import { createFileRoute } from "@tanstack/react-router";
import { Dashboard } from "../components/coti-dashboard";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Tableau de bord · coti" },
      { name: "description", content: "Votre association, en un coup d'œil." },
    ],
  }),
  component: Dashboard,
});
