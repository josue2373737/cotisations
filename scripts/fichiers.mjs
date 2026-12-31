// Sauvegarde ou remet les photos et pièces jointes de coti (stockage Supabase).
//   node scripts/fichiers.mjs sauvegarder <dossier>
//   node scripts/fichiers.mjs restaurer <dossier>
// Variables : SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY (clé secrète, jamais dans le dépôt).
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const ESPACES = ["pieces-jointes", "souvenirs"];
const TYPES = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
  pdf: "application/pdf",
};
const [action, dossier] = process.argv.slice(2);
const url = process.env["SUPABASE_URL"];
const cle = process.env["SUPABASE_SERVICE_ROLE_KEY"];
if (!["sauvegarder", "restaurer"].includes(action) || !dossier || !url || !cle) {
  console.error("Usage : node scripts/fichiers.mjs sauvegarder|restaurer <dossier>");
  console.error("Il faut aussi SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}
/** Les nouvelles clés « sb_secret_… » ne sont pas des jetons : Supabase les veut seulement dans « apikey ». */
const requete = (adresse, options = {}) => {
  const entetes = new Headers(options.headers);
  if (cle.startsWith("sb_")) entetes.delete("Authorization");
  entetes.set("apikey", cle);
  return fetch(adresse, { ...options, headers: entetes });
};
const { storage } = createClient(url, cle, {
  auth: { persistSession: false },
  global: { fetch: requete },
});

/** Lève l'erreur de Supabase au lieu de continuer avec une sauvegarde incomplète. */
const ok = ({ data, error }, quoi) => {
  if (error) throw new Error(`${quoi} : ${error.message}`);
  return data;
};

async function liste(espace) {
  const noms = [];
  for (let offset = 0; ; offset += 1000) {
    const page = ok(await storage.from(espace).list("", { limit: 1000, offset }), espace);
    noms.push(...page.filter((f) => f.id).map((f) => f.name));
    if (page.length < 1000) return noms;
  }
}

for (const espace of ESPACES) {
  const local = path.join(dossier, espace);
  if (action === "sauvegarder") {
    await mkdir(local, { recursive: true });
    const noms = await liste(espace);
    for (const nom of noms) {
      const contenu = ok(await storage.from(espace).download(nom), nom);
      await writeFile(
        path.join(local, path.basename(nom)),
        Buffer.from(await contenu.arrayBuffer()),
      );
    }
    console.log(`${espace} : ${noms.length} fichiers sauvegardés`);
  } else {
    const noms = await readdir(local);
    for (const nom of noms) {
      const contentType = TYPES[nom.split(".").pop()] ?? "application/octet-stream";
      const contenu = await readFile(path.join(local, nom));
      ok(await storage.from(espace).upload(nom, contenu, { contentType, upsert: true }), nom);
    }
    console.log(`${espace} : ${noms.length} fichiers remis`);
  }
}
