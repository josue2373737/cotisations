import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";

// Configuration complète et autonome : aucun outil tiers n'intervient dans le build.
// - tanstackStart : routes, rendu serveur et fonctions serveur (entrée : src/server.ts) ;
// - nitro : au moment du build, prépare le Worker Cloudflare dans .output/ (voir wrangler.jsonc).
// Ne pas ajouter de compression : Cloudflare compresse déjà les réponses.
export default defineConfig(({ command }) => ({
  plugins: [
    tailwindcss(),
    tanstackStart({
      server: { entry: "server" },
      importProtection: {
        behavior: "error",
        client: { files: ["**/*.server.*", "**/server/**"], specifiers: ["server-only"] },
      },
    }),
    ...(command === "build" ? [nitro({ preset: "cloudflare-module" })] : []),
    viteReact(),
  ],
  css: { transformer: "lightningcss" },
  resolve: {
    tsconfigPaths: true,
    dedupe: ["react", "react-dom", "@tanstack/react-query", "@tanstack/query-core"],
  },
  server: { port: 8080 },
}));
