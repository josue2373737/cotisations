import { useState } from "react";
import { Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  BoutonEnvoi,
  Champ,
  Confirmation,
  Etat,
  Fenetre,
  PageVide,
  Personne,
} from "../coti-commun";
import { useVue } from "../coti-vue";
import { dateLongue, majuscule } from "@/lib/coti-format";
import { ecrire, useAnnonces, useEcriture, useNoms, type Annonce } from "@/lib/coti-donnees";

export function Annonces() {
  const { peut } = useVue();
  const annonces = useAnnonces();
  const nom = useNoms();
  const [edition, setEdition] = useState<Annonce | "nouvelle" | null>(null);
  const [suppression, setSuppression] = useState<Annonce | null>(null);
  const supprimer = useEcriture(
    () => ecrire(supabase.from("annonces").delete().eq("id", suppression!.id).select("id")),
    { succes: "Annonce supprimée.", fini: () => setSuppression(null) },
  );
  return (
    <>
      {peut("secretariat") && (
        <div className="section-bar">
          <span />
          <button className="btn primary" onClick={() => setEdition("nouvelle")}>
            <Plus size={16} />
            Nouvelle annonce
          </button>
        </div>
      )}
      <Etat requete={annonces}>
        {annonces.data?.length ? (
          <div className="section-grid">
            {annonces.data.map((a) => (
              <section className="panel announcement" key={a.id}>
                <span className="eyebrow">{majuscule(dateLongue(a.publie_le))}</span>
                <h2>{a.titre}</h2>
                {a.contenu && <p className="long-text">{a.contenu}</p>}
                <Personne nom={nom(a.auteur_id)} />
                {peut("secretariat") && (
                  <div className="row-actions">
                    <button className="btn outline" onClick={() => setEdition(a)}>
                      <Pencil size={15} />
                      Modifier
                    </button>
                    <button className="btn outline" onClick={() => setSuppression(a)}>
                      <Trash2 size={15} />
                      Supprimer
                    </button>
                  </div>
                )}
              </section>
            ))}
          </div>
        ) : (
          <PageVide icone={Megaphone} titre="Aucune annonce">
            <p>Les nouvelles publiées par le secrétaire apparaîtront ici.</p>
          </PageVide>
        )}
      </Etat>
      {edition && (
        <FormulaireAnnonce
          annonce={edition === "nouvelle" ? null : edition}
          onClose={() => setEdition(null)}
        />
      )}
      {suppression && (
        <Confirmation
          danger
          titre="Supprimer cette annonce ?"
          message={`« ${suppression.titre} » disparaîtra pour tout le monde.`}
          bouton="Supprimer"
          enCours={supprimer.isPending}
          onConfirmer={() => supprimer.mutate(undefined)}
          onClose={() => setSuppression(null)}
        />
      )}
    </>
  );
}

function FormulaireAnnonce({ annonce, onClose }: { annonce: Annonce | null; onClose: () => void }) {
  const { moi } = useVue();
  const [titre, setTitre] = useState(annonce?.titre ?? "");
  const [contenu, setContenu] = useState(annonce?.contenu ?? "");
  const publier = useEcriture(
    () => {
      const valeurs = { titre, contenu, auteur_id: moi };
      return ecrire(
        annonce
          ? supabase.from("annonces").update(valeurs).eq("id", annonce.id).select("id")
          : supabase.from("annonces").insert(valeurs).select("id"),
      );
    },
    {
      succes: annonce ? "Annonce modifiée." : "Annonce publiée. Les membres sont prévenus.",
      fini: onClose,
    },
  );
  return (
    <Fenetre
      titre={annonce ? "Modifier l'annonce" : "Nouvelle annonce"}
      description="Tous les membres peuvent la lire."
      onClose={onClose}
    >
      <form
        className="demo-form"
        onSubmit={(e) => {
          e.preventDefault();
          publier.mutate(undefined);
        }}
      >
        <Champ titre="Titre">
          <input required value={titre} onChange={(e) => setTitre(e.target.value)} />
        </Champ>
        <Champ titre="Texte">
          <textarea rows={6} value={contenu} onChange={(e) => setContenu(e.target.value)} />
        </Champ>
        <BoutonEnvoi enCours={publier.isPending} icone={Megaphone}>
          {annonce ? "Enregistrer" : "Publier"}
        </BoutonEnvoi>
      </form>
    </Fenetre>
  );
}
