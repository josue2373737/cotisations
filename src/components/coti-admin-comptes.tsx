import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound, LoaderCircle, Plus, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { identifiantSchema, LIBELLE_ROLE, messageServeur, type RoleBase } from "@/lib/coti-acces";
import { creerAcces, reinitialiserMotDePasse } from "@/lib/comptes.functions";

type Fiche = {
  id: string;
  identifiant: string;
  nom_complet: string;
  telephone: string | null;
  roles: RoleBase[];
  actif: boolean;
  user_id: string | null;
};
type Acces = { nom_complet: string; identifiant: string; mot_de_passe: string };

const ROLES = Object.keys(LIBELLE_ROLE) as RoleBase[];

/** Écran de l'administrateur : fiches des membres et accès de connexion. Aucun chiffre financier ici. */
export function AdminComptes() {
  const client = useQueryClient();
  const [edition, setEdition] = useState<Fiche | "nouveau" | null>(null);
  const [acces, setAcces] = useState<Acces[] | null>(null);
  const creer = useServerFn(creerAcces);
  const reinit = useServerFn(reinitialiserMotDePasse);

  const fiches = useQuery({
    queryKey: ["admin_membres"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("membres")
        .select("id, identifiant, nom_complet, telephone, roles, actif, user_id")
        .order("nom_complet");
      if (error) throw error;
      return data as Fiche[];
    },
  });

  const creation = useMutation({
    mutationFn: (ids: string[]) => creer({ data: { ids } }),
    onSuccess: (r) => {
      if (r.resultats.length) setAcces(r.resultats);
      for (const e of r.echecs) toast.error(e);
      void client.invalidateQueries({ queryKey: ["admin_membres"] });
    },
    onError: (e: Error) => toast.error(messageServeur(e.message)),
  });
  const reinitialisation = useMutation({
    mutationFn: (f: Fiche) =>
      reinit({ data: { id: f.id } }).then((r) => ({ ...r, nom_complet: f.nom_complet })),
    onSuccess: (r) => setAcces([r]),
    onError: (e: Error) => toast.error(messageServeur(e.message)),
  });

  const sansAcces = (fiches.data ?? []).filter((f) => !f.user_id && f.actif);

  return (
    <>
      <section className="panel admin-panel">
        <div className="panel-heading">
          <div>
            <h2>
              Comptes des membres <span className="count-badge">{fiches.data?.length ?? "…"}</span>
            </h2>
            <p>
              Créez les fiches, puis les accès. Chaque mot de passe provisoire n'est affiché qu'une
              fois.
            </p>
          </div>
          <div className="admin-actions">
            {sansAcces.length > 0 && (
              <button
                className="btn outline"
                disabled={creation.isPending}
                onClick={() => creation.mutate(sansAcces.map((f) => f.id))}
              >
                {creation.isPending ? (
                  <LoaderCircle size={15} className="spin" />
                ) : (
                  <KeyRound size={15} />
                )}
                Créer {sansAcces.length} accès
              </button>
            )}
            <button className="btn primary" onClick={() => setEdition("nouveau")}>
              <Plus size={15} />
              Nouvelle fiche
            </button>
          </div>
        </div>
        {fiches.isPending ? (
          <p className="empty-inline">Chargement…</p>
        ) : fiches.error ? (
          <p className="empty-inline">Les fiches n'ont pas pu être chargées.</p>
        ) : (
          <div className="table-scroll">
            <table className="operations-table">
              <thead>
                <tr>
                  <th>Membre</th>
                  <th>Identifiant</th>
                  <th>Rôles</th>
                  <th>Accès</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {fiches.data.map((f) => (
                  <tr key={f.id} className={f.actif ? "" : "inactive-row"}>
                    <td>
                      <strong>{f.nom_complet}</strong>
                      {f.telephone && <div className="muted">{f.telephone}</div>}
                    </td>
                    <td className="muted">{f.identifiant}</td>
                    <td>
                      {f.roles.length ? f.roles.map((r) => LIBELLE_ROLE[r]).join(", ") : "Membre"}
                      {!f.actif && " · inactif"}
                    </td>
                    <td>
                      {f.user_id ? (
                        <span className="status">
                          <span />
                          Actif
                        </span>
                      ) : (
                        <span className="status warning">À créer</span>
                      )}
                    </td>
                    <td className="align-right">
                      <button className="text-link" onClick={() => setEdition(f)}>
                        Modifier
                      </button>
                      {f.user_id && (
                        <button
                          className="text-link"
                          disabled={reinitialisation.isPending}
                          onClick={() => reinitialisation.mutate(f)}
                        >
                          Nouveau mot de passe
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {fiches.data.length === 0 && (
                  <tr>
                    <td colSpan={5} className="empty-inline">
                      Aucune fiche pour l'instant.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {edition && (
        <FormulaireFiche
          fiche={edition === "nouveau" ? null : edition}
          onClose={() => setEdition(null)}
        />
      )}
      <Dialog open={!!acces} onOpenChange={(o) => !o && setAcces(null)}>
        <DialogContent>
          <DialogTitle>Accès à remettre</DialogTitle>
          <DialogDescription>
            Notez ou envoyez ces mots de passe maintenant : ils ne seront plus affichés. Chaque
            membre en choisira un nouveau à sa première connexion.
          </DialogDescription>
          <div className="access-list">
            {acces?.map((a) => (
              <div key={a.identifiant}>
                <strong>{a.nom_complet}</strong>
                <span>
                  Identifiant : <code>{a.identifiant}</code>
                </span>
                <span>
                  Mot de passe : <code>{a.mot_de_passe}</code>
                </span>
              </div>
            ))}
          </div>
          <button className="btn primary" onClick={() => setAcces(null)}>
            J'ai noté les accès
          </button>
        </DialogContent>
      </Dialog>
    </>
  );
}

function FormulaireFiche({ fiche, onClose }: { fiche: Fiche | null; onClose: () => void }) {
  const client = useQueryClient();
  const [identifiant, setIdentifiant] = useState(fiche?.identifiant ?? "");
  const [nom, setNom] = useState(fiche?.nom_complet ?? "");
  const [telephone, setTelephone] = useState(fiche?.telephone ?? "");
  const [roles, setRoles] = useState<RoleBase[]>(fiche?.roles ?? []);
  const [actif, setActif] = useState(fiche?.actif ?? true);
  const [erreur, setErreur] = useState<string | null>(null);
  const enregistrement = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("admin_enregistrer_membre", {
        p_id: fiche?.id ?? null,
        p_identifiant: identifiant,
        p_nom: nom,
        p_telephone: telephone,
        p_roles: roles,
        p_actif: actif,
      });
      if (error)
        throw new Error(
          /duplicate|unique/i.test(error.message)
            ? "Cet identifiant est déjà pris."
            : messageServeur(error.message),
        );
    },
    onSuccess: () => {
      toast.success("Fiche enregistrée.");
      void client.invalidateQueries({ queryKey: ["admin_membres"] });
      onClose();
    },
    onError: (e: Error) => setErreur(e.message),
  });

  function envoyer(e: FormEvent) {
    e.preventDefault();
    setErreur(null);
    const id = identifiantSchema.safeParse(identifiant);
    if (!id.success) return setErreur(id.error.issues[0]?.message ?? "Identifiant invalide.");
    if (nom.trim().length < 2) return setErreur("Indiquez le nom complet.");
    enregistrement.mutate();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogTitle>{fiche ? "Modifier la fiche" : "Nouvelle fiche membre"}</DialogTitle>
        <DialogDescription>
          L'identifiant sert à se connecter. Les rôles donnent les droits du bureau.
        </DialogDescription>
        <form className="demo-form" onSubmit={envoyer}>
          <label>
            Nom complet
            <input required value={nom} onChange={(e) => setNom(e.target.value)} />
          </label>
          <label>
            Identifiant
            <input
              required
              autoCapitalize="none"
              value={identifiant}
              onChange={(e) => setIdentifiant(e.target.value)}
              placeholder="ex. aminou"
            />
          </label>
          <label>
            Téléphone
            <input
              inputMode="tel"
              value={telephone}
              onChange={(e) => setTelephone(e.target.value)}
            />
          </label>
          <fieldset className="role-checks">
            <legend>Rôles au bureau</legend>
            {ROLES.map((r) => (
              <label key={r}>
                <input
                  type="checkbox"
                  checked={roles.includes(r)}
                  onChange={(e) =>
                    setRoles(e.target.checked ? [...roles, r] : roles.filter((x) => x !== r))
                  }
                />
                {LIBELLE_ROLE[r]}
              </label>
            ))}
          </fieldset>
          {fiche && (
            <label className="inline-check">
              <input type="checkbox" checked={actif} onChange={(e) => setActif(e.target.checked)} />
              Membre actif
            </label>
          )}
          {erreur && (
            <p className="auth-error" role="alert">
              {erreur}
            </p>
          )}
          <div className="form-note">
            <ShieldCheck size={16} />
            Désactiver un membre bloque sa connexion sans effacer son historique.
          </div>
          <button className="btn primary" type="submit" disabled={enregistrement.isPending}>
            {enregistrement.isPending ? (
              <LoaderCircle size={16} className="spin" />
            ) : (
              <UserPlus size={16} />
            )}
            Enregistrer
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
