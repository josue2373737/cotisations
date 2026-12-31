import { useState } from "react";
import { Camera, Images, LoaderCircle, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BoutonEnvoi, Champ, Confirmation, Etat, Fenetre, PageVide } from "../coti-commun";
import { useVue } from "../coti-vue";
import { dateCourte } from "@/lib/coti-format";
import {
  ecrire,
  envoyerFichier,
  supprimerFichiers,
  useEcriture,
  useSeances,
  useSouvenirs,
  type Souvenir,
} from "@/lib/coti-donnees";

export function Souvenirs() {
  const { peut } = useVue();
  const souvenirs = useSouvenirs();
  const seances = useSeances();
  const [ajout, setAjout] = useState(false);
  const [ouvert, setOuvert] = useState<Souvenir | null>(null);
  const [suppression, setSuppression] = useState<Souvenir | null>(null);
  const supprimer = useEcriture(
    async () => {
      const s = suppression!;
      await ecrire(supabase.from("souvenirs").delete().eq("id", s.id).select("id"));
      await supprimerFichiers("souvenirs", [s.chemin]);
    },
    { succes: "Souvenir supprimé.", fini: () => setSuppression(null) },
  );
  const jour = (id: string | null) => seances.data?.find((s) => s.id === id)?.date_seance;
  const titre = (s: Souvenir) =>
    s.legende ||
    (jour(s.seance_id) ? `Réunion du ${dateCourte(jour(s.seance_id))}` : dateCourte(s.cree_le));

  return (
    <>
      {peut("secretariat") && (
        <div className="section-bar">
          <span />
          <button className="btn primary" onClick={() => setAjout(true)}>
            <Camera size={16} />
            Ajouter des photos
          </button>
        </div>
      )}
      <Etat requete={souvenirs}>
        {souvenirs.data?.length ? (
          <div className="gallery">
            {souvenirs.data.map((s) => (
              <figure key={s.id} className="panel">
                {!s.url ? (
                  <div className="gallery-missing">Fichier indisponible</div>
                ) : s.type_mime === "video/mp4" ? (
                  <video src={s.url} controls preload="metadata" aria-label={titre(s)} />
                ) : (
                  <button onClick={() => setOuvert(s)} aria-label={`Agrandir : ${titre(s)}`}>
                    <img src={s.url} alt={titre(s)} loading="lazy" />
                  </button>
                )}
                <figcaption>
                  <span>{titre(s)}</span>
                  {peut("secretariat") && (
                    <button
                      className="icon-button"
                      aria-label={`Supprimer : ${titre(s)}`}
                      onClick={() => setSuppression(s)}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </figcaption>
              </figure>
            ))}
          </div>
        ) : (
          <PageVide icone={Images} titre="Pas encore de souvenirs">
            <p>Les photos et vidéos ajoutées par le secrétaire apparaîtront ici.</p>
          </PageVide>
        )}
      </Etat>
      {ajout && <AjouterSouvenirs onClose={() => setAjout(false)} />}
      {ouvert && (
        <Fenetre
          large
          titre={titre(ouvert)}
          description={dateCourte(ouvert.cree_le)}
          onClose={() => setOuvert(null)}
        >
          <img className="photo-large" src={ouvert.url} alt={titre(ouvert)} />
        </Fenetre>
      )}
      {suppression && (
        <Confirmation
          danger
          titre="Supprimer ce souvenir ?"
          message={`« ${titre(suppression)} » sera effacé pour tout le monde.`}
          bouton="Supprimer"
          enCours={supprimer.isPending}
          onConfirmer={() => supprimer.mutate(undefined)}
          onClose={() => setSuppression(null)}
        />
      )}
    </>
  );
}

function AjouterSouvenirs({ onClose }: { onClose: () => void }) {
  const { moi } = useVue();
  const seances = useSeances();
  const [fichiers, setFichiers] = useState<File[]>([]);
  const [seance, setSeance] = useState("");
  const [legende, setLegende] = useState("");
  const [envoyes, setEnvoyes] = useState(0);
  const ajouter = useEcriture(
    async () => {
      // Une photo à la fois : si le réseau coupe, celles déjà envoyées sont gardées.
      for (const f of fichiers.slice(envoyes)) {
        const { chemin, type_mime } = await envoyerFichier("souvenirs", f);
        await ecrire(
          supabase
            .from("souvenirs")
            .insert({
              chemin,
              type_mime,
              seance_id: seance || null,
              legende: legende.trim() || null,
              ajoute_par: moi,
            })
            .select("id"),
        );
        setEnvoyes((n) => n + 1);
      }
    },
    { succes: "Souvenirs ajoutés.", fini: onClose },
  );
  return (
    <Fenetre
      titre="Ajouter des souvenirs"
      description="Visibles par les membres de l'association seulement."
      onClose={onClose}
    >
      <form
        className="demo-form"
        onSubmit={(e) => {
          e.preventDefault();
          ajouter.mutate(undefined);
        }}
      >
        <Champ
          titre="Photos ou vidéos"
          aide="Photos JPEG, PNG ou WebP, vidéos MP4 de 50 Mo au maximum. Les photos sont allégées avant l'envoi."
        >
          <input
            type="file"
            required
            multiple
            accept="image/jpeg,image/png,image/webp,video/mp4"
            onChange={(e) => {
              setFichiers([...(e.target.files ?? [])]);
              setEnvoyes(0);
            }}
          />
        </Champ>
        <Champ titre="Réunion (facultatif)">
          <select value={seance} onChange={(e) => setSeance(e.target.value)}>
            <option value="">Aucune</option>
            {(seances.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {dateCourte(s.date_seance)}
                {s.lieu ? ` · ${s.lieu}` : ""}
              </option>
            ))}
          </select>
        </Champ>
        <Champ titre="Légende (facultatif)">
          <input value={legende} onChange={(e) => setLegende(e.target.value)} />
        </Champ>
        {ajouter.isPending && (
          <p className="muted" role="status">
            <LoaderCircle size={15} className="spin inline-icon" /> Envoi {envoyes + 1} sur{" "}
            {fichiers.length}…
          </p>
        )}
        <BoutonEnvoi enCours={ajouter.isPending} icone={Camera} desactive={!fichiers.length}>
          Ajouter
        </BoutonEnvoi>
      </form>
    </Fenetre>
  );
}
