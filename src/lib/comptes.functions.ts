import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { emailDuCompte, motDePasseProvisoire } from "@/lib/coti-acces";

// Création des accès par l'administrateur. Ces fonctions s'exécutent sur le serveur, avec la clé
// de service (variable SUPABASE_SERVICE_ROLE_KEY du site) : elle n'est jamais envoyée au navigateur.

async function clientsAdmin(context: { supabase: unknown }) {
  const sb = context.supabase as SupabaseClient;
  const { data: ok } = await sb.rpc("est_admin");
  if (ok !== true) throw new Error("Réservé à l'administrateur.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as SupabaseClient;
}

function messageMdp(brut = "") {
  if (/SUPABASE_SERVICE_ROLE_KEY|Missing Supabase/i.test(brut))
    return "La clé de service n'est pas configurée sur le site.";
  if (/password/i.test(brut))
    return "Mot de passe refusé par Supabase : vérifiez la longueur minimale des mots de passe.";
  return "Le compte n'a pas pu être créé.";
}

async function idParEmail(admin: SupabaseClient, email: string): Promise<string | null> {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error("Lecture des comptes impossible.");
    const trouve = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (trouve) return trouve.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

/** Crée les accès des membres qui n'en ont pas. Les mots de passe provisoires ne sont affichés qu'une fois. */
export const creerAcces = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ ids: z.array(z.string().uuid()).min(1).max(100) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const admin = await clientsAdmin(context);
    const { data: lignes, error } = await admin
      .from("membres")
      .select("id, identifiant, nom_complet, user_id")
      .in("id", data.ids);
    if (error) throw new Error("Membres introuvables.");
    const resultats: {
      id: string;
      nom_complet: string;
      identifiant: string;
      mot_de_passe: string;
    }[] = [];
    const echecs: string[] = [];
    for (const m of lignes as {
      id: string;
      identifiant: string;
      nom_complet: string;
      user_id: string | null;
    }[]) {
      if (m.user_id) continue;
      const mdp = motDePasseProvisoire();
      try {
        const email = emailDuCompte(m.identifiant);
        const cree = await admin.auth.admin.createUser({
          email,
          password: mdp,
          email_confirm: true,
        });
        let uid = cree.data.user?.id ?? null;
        if (cree.error || !uid) {
          uid = await idParEmail(admin, email);
          if (!uid) throw new Error(messageMdp(cree.error?.message));
          const maj = await admin.auth.admin.updateUserById(uid, { password: mdp });
          if (maj.error) throw new Error(messageMdp(maj.error.message));
        }
        const lien = await admin
          .from("membres")
          .update({ user_id: uid, doit_changer_mdp: true })
          .eq("id", m.id);
        if (lien.error) throw new Error("Liaison du compte impossible.");
        resultats.push({
          id: m.id,
          nom_complet: m.nom_complet,
          identifiant: m.identifiant,
          mot_de_passe: mdp,
        });
      } catch (e) {
        echecs.push(`${m.nom_complet} : ${(e as Error).message}`);
      }
    }
    return { resultats, echecs };
  });

/** Nouveau mot de passe provisoire pour un membre qui a oublié le sien. */
export const reinitialiserMotDePasse = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await clientsAdmin(context);
    const { data: m } = await admin
      .from("membres")
      .select("identifiant, user_id")
      .eq("id", data.id)
      .maybeSingle();
    const ligne = m as { identifiant: string; user_id: string | null } | null;
    if (!ligne?.user_id) throw new Error("Ce membre n'a pas encore d'accès.");
    const mdp = motDePasseProvisoire();
    const { error } = await admin.auth.admin.updateUserById(ligne.user_id, { password: mdp });
    if (error) throw new Error(messageMdp(error.message));
    await admin.from("membres").update({ doit_changer_mdp: true }).eq("id", data.id);
    return { identifiant: ligne.identifiant, mot_de_passe: mdp };
  });
