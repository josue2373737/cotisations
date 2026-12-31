import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  // Un client par requête : partagé, il mélangerait les données de deux personnes côté serveur.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // La fraîcheur des données est gérée par React Query.
    defaultPreloadStaleTime: 0,
  });

  return router;
};
