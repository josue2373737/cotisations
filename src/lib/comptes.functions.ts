import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { emailDuCompte, identifiantSchema, motDePasseProvisoire } from "@/lib/coti-acces";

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

async function compteUtilise(admin: SupabaseClient, uid: string): Promise<boolean> {
  const [membre, administrateur] = await Promise.all([
    admin.from("membres").select("id").eq("user_id", uid).limit(1),
    admin.from("admins").select("user_id").eq("user_id", uid).limit(1),
  ]);
  if (membre.error || administrateur.error) throw new Error("Lecture des comptes impossible.");
  return membre.data.length > 0 || administrateur.data.length > 0;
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
          // L'adresse existe déjà : on la reprend seulement si personne ne s'en sert,
          // sinon on changerait le mot de passe de quelqu'un d'autre.
          uid = await idParEmail(admin, email);
          if (!uid) throw new Error(messageMdp(cree.error?.message));
          if (await compteUtilise(admin, uid))
            throw new Error("cet identifiant sert déjà au compte d'une autre personne.");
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

/**
 * Change l'identifiant d'un membre qui a déjà un accès : l'adresse interne du compte et la fiche
 * changent ensemble, sinon la personne ne pourrait plus se connecter.
 */
export const changerIdentifiant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), identifiant: identifiantSchema }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const admin = await clientsAdmin(context);
    const lecture = await admin
      .from("membres")
      .select("identifiant, user_id")
      .eq("id", data.id)
      .maybeSingle();
    const ligne = lecture.data as { identifiant: string; user_id: string | null } | null;
    if (!ligne?.user_id) throw new Error("Ce membre n'a pas encore d'accès.");
    const pris = await admin
      .from("membres")
      .select("id")
      .eq("identifiant", data.identifiant)
      .neq("id", data.id);
    if (pris.error) throw new Error("Lecture des comptes impossible.");
    if (pris.data.length) throw new Error("Cet identifiant est déjà pris.");

    const compte = await admin.auth.admin.getUserById(ligne.user_id);
    if (compte.error) throw new Error("Compte introuvable.");
    const ancienne = emailDuCompte(ligne.identifiant);
    // Une personne qui se connecte avec sa vraie adresse e-mail la garde.
    const interne = compte.data.user.email?.toLowerCase() === ancienne;
    if (interne) {
      const { error } = await admin.auth.admin.updateUserById(ligne.user_id, {
        email: emailDuCompte(data.identifiant),
        email_confirm: true,
      });
      if (error) throw new Error("Cet identifiant est déjà utilisé par un autre compte.");
    }
    const maj = await admin
      .from("membres")
      .update({ identifiant: data.identifiant })
      .eq("id", data.id);
    if (maj.error) {
      if (interne)
        await admin.auth.admin.updateUserById(ligne.user_id, {
          email: ancienne,
          email_confirm: true,
        });
      throw new Error("L'identifiant n'a pas pu être changé.");
    }
    return { identifiant: data.identifiant };
  });
