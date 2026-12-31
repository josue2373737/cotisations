import { useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  FileText,
  MapPin,
  Paperclip,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  BoutonEnvoi,
  Champ,
  Confirmation,
  Etat,
  Fenetre,
  PageVide,
  Personne,
  Statut,
} from "../coti-commun";
import { useVue } from "../coti-vue";
import {
  aujourdhui,
  dansCombien,
  dateCourte,
  dateLongue,
  heure,
  LIBELLE_PRESENCE,
  majuscule,
  STATUT_SEANCE,
} from "@/lib/coti-format";
import { prochaineSeance } from "@/lib/coti-calculs";
import {
  ecrire,
  envoyerFichier,
  lienPieceJointe,
  supprimerFichiers,
  useEcriture,
  useMembres,
  useNoms,
  usePresences,
  useRapports,
  useSeances,
  type Rapport,
  type Seance,
  type StatutPresence,
} from "@/lib/coti-donnees";

export function InfosSeance({ seance }: { seance: Seance }) {
  const nom = useNoms();
  return (
    <>
      <div className="meeting-info">
        <Clock3 size={16} />
        {majuscule(dateLongue(seance.date_seance))}
        {seance.heure ? ` · ${heure(seance.heure)}` : ""}
      </div>
      {(seance.lieu || seance.hote_id) && (
        <div className="meeting-info">
          <MapPin size={16} />
          {[seance.lieu, seance.hote_id && `Hôte : ${nom(seance.hote_id)}`]
            .filter(Boolean)
            .join(" · ")}
        </div>
      )}
    </>
  );
}

export function Reunions() {
  const { peut } = useVue();
  const seances = useSeances();
  const rapports = useRapports();
  const [edition, setEdition] = useState<Seance | "nouvelle" | null>(null);
  const [presences, setPresences] = useState<Seance | null>(null);
  const [redaction, setRedaction] = useState<Rapport | "nouveau" | null>(null);
  const [lecture, setLecture] = useState<Rapport | null>(null);
  const prochaine = prochaineSeance(seances.data);
  const autres = (seances.data ?? []).filter((s) => s.id !== prochaine?.id);

  return (
    <>
      {peut("secretariat") && (
        <div className="section-bar">
          <span />
          <div className="row-actions">
            <button className="btn outline" onClick={() => setRedaction("nouveau")}>
              <FileText size={16} />
              Nouveau rapport
            </button>
            <button className="btn primary" onClick={() => setEdition("nouvelle")}>
              <Plus size={16} />
              Planifier une réunion
            </button>
          </div>
        </div>
      )}
      <Etat requete={seances}>
        {!seances.data?.length ? (
          <PageVide icone={CalendarDays} titre="Aucune réunion planifiée">
            <p>Le secrétaire planifie les réunions. Chaque membre est prévenu.</p>
          </PageVide>
        ) : (
          <div className="section-grid">
            {prochaine && (
              <section className="panel large-meeting">
                <span className="type-tag">PROCHAINE RÉUNION</span>
                <Statut texte={dansCombien(prochaine.date_seance)} ton="attention" />
                <h2>{prochaine.titre || "Réunion de l'association"}</h2>
                <InfosSeance seance={prochaine} />
                <ActionsSeance
                  seance={prochaine}
                  onModifier={() => setEdition(prochaine)}
                  onPresences={() => setPresences(prochaine)}
                />
              </section>
            )}
            <section className="panel">
              <div className="panel-heading">
                <h2>{prochaine ? "Autres réunions" : "Réunions"}</h2>
              </div>
              {autres.length ? (
                autres.map((s) => (
                  <div className="list-row" key={s.id}>
                    <div>
                      <strong>{majuscule(dateLongue(s.date_seance))}</strong>
                      <p>
                        {[s.titre, s.lieu, heure(s.heure)].filter(Boolean).join(" · ") ||
                          "Sans précision"}
                      </p>
                    </div>
                    <Statut {...STATUT_SEANCE[s.statut]!} />
                    <ActionsSeance
                      seance={s}
                      onModifier={() => setEdition(s)}
                      onPresences={() => setPresences(s)}
                    />
                  </div>
                ))
              ) : (
                <p className="empty-inline">Aucune autre réunion.</p>
              )}
            </section>
          </div>
        )}
      </Etat>
      <section className="panel spaced">
        <div className="panel-heading">
          <h2>Rapports</h2>
        </div>
        <Etat
          requete={rapports}
          vide={!rapports.data?.length}
          messageVide="Aucun rapport publié pour l'instant."
        >
          {rapports.data?.map((r) => (
            <button key={r.id} className="document-row" onClick={() => setLecture(r)}>
              <FileText size={21} />
              <div>
                <strong>{r.titre}</strong>
                <p>
                  {dateCourte(r.publie_le)}
                  {r.type === "bureau" && " · Réservé au bureau"}
                  {r.pieces_jointes.length > 0 &&
                    ` · ${r.pieces_jointes.length} pièce${r.pieces_jointes.length > 1 ? "s" : ""} jointe${r.pieces_jointes.length > 1 ? "s" : ""}`}
                </p>
              </div>
              <ArrowRight size={17} />
            </button>
          ))}
        </Etat>
      </section>
      {edition && (
        <FormulaireSeance
          seance={edition === "nouvelle" ? null : edition}
          onClose={() => setEdition(null)}
        />
      )}
      {presences && <Presences seance={presences} onClose={() => setPresences(null)} />}
      {redaction && (
        <FormulaireRapport
          rapport={redaction === "nouveau" ? null : redaction}
          onClose={() => setRedaction(null)}
        />
      )}
      {lecture && (
        <LectureRapport
          rapport={lecture}
          onClose={() => setLecture(null)}
          onModifier={() => {
            setRedaction(lecture);
            setLecture(null);
          }}
        />
      )}
    </>
  );
}

function ActionsSeance({
  seance,
  onModifier,
  onPresences,
}: {
  seance: Seance;
  onModifier: () => void;
  onPresences: () => void;
}) {
  const { peut } = useVue();
  return (
    <div className="row-actions">
      {seance.statut !== "annulee" && (
        <button className="btn outline" onClick={onPresences}>
          <Users size={15} />
          Présences
        </button>
      )}
      {peut("secretariat") && (
        <button className="btn outline" onClick={onModifier}>
          <Pencil size={15} />
          Modifier
        </button>
      )}
    </div>
  );
}

function FormulaireSeance({ seance, onClose }: { seance: Seance | null; onClose: () => void }) {
  const membres = useMembres();
  const [jour, setJour] = useState(seance?.date_seance ?? "");
  const [h, setH] = useState(seance?.heure?.slice(0, 5) ?? "15:00");
  const [lieu, setLieu] = useState(seance?.lieu ?? "");
  const [hote, setHote] = useState(seance?.hote_id ?? "");
  const [titre, setTitre] = useState(seance?.titre ?? "");
  const [statut, setStatut] = useState<Seance["statut"]>(seance?.statut ?? "prevue");
  const passee = !!jour && jour < aujourdhui();
  const enregistrer = useEcriture(
    () => {
      const valeurs = {
        date_seance: jour,
        heure: h || null,
        lieu: lieu.trim() || null,
        hote_id: hote || null,
        titre: titre.trim() || null,
        statut,
      };
      return ecrire(
        seance
          ? supabase.from("seances").update(valeurs).eq("id", seance.id).select("id")
          : supabase.from("seances").insert(valeurs).select("id"),
      );
    },
    {
      succes: seance
        ? "Réunion modifiée."
        : passee
          ? "Réunion enregistrée."
          : "Réunion planifiée. Les membres sont prévenus.",
      fini: onClose,
    },
  );
  return (
    <Fenetre
      titre={seance ? "Modifier la réunion" : "Planifier une réunion"}
      description="Les membres sont prévenus d'une nouvelle réunion, d'un changement ou d'une annulation, puis la veille."
      onClose={onClose}
    >
      <form
        className="demo-form"
        onSubmit={(e) => {
          e.preventDefault();
          enregistrer.mutate(undefined);
        }}
      >
        <div className="form-pair">
          <Champ titre="Date">
            <input
              type="date"
              required
              value={jour}
              onChange={(e) => {
                setJour(e.target.value);
                if (!seance)
                  setStatut(e.target.value && e.target.value < aujourdhui() ? "tenue" : "prevue");
              }}
            />
          </Champ>
          <Champ titre="Heure">
            <input type="time" value={h} onChange={(e) => setH(e.target.value)} />
          </Champ>
        </div>
        <Champ titre="Lieu">
          <input value={lieu} onChange={(e) => setLieu(e.target.value)} />
        </Champ>
        <Champ titre="Hôte (facultatif)">
          <select value={hote} onChange={(e) => setHote(e.target.value)}>
            <option value="">Aucun</option>
            {(membres.data ?? [])
              .filter((m) => m.actif || m.id === hote)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nom_complet}
                </option>
              ))}
          </select>
        </Champ>
        <Champ titre="Titre (facultatif)">
          <input
            value={titre}
            placeholder="ex. Réunion de clôture de l'année"
            onChange={(e) => setTitre(e.target.value)}
          />
        </Champ>
        {(seance || passee) && (
          <Champ
            titre="État"
            aide="Une réunion « tenue » compte dans ce que chaque membre doit cotiser. Son montant est alors figé."
          >
            <select value={statut} onChange={(e) => setStatut(e.target.value as Seance["statut"])}>
              <option value="prevue">Prévue</option>
              <option value="tenue">Tenue</option>
              <option value="annulee">Annulée</option>
            </select>
          </Champ>
        )}
        <BoutonEnvoi enCours={enregistrer.isPending} icone={Check}>
          Enregistrer
        </BoutonEnvoi>
      </form>
    </Fenetre>
  );
}

const CHOIX_PRESENCE = Object.entries(LIBELLE_PRESENCE) as [StatutPresence, string][];

function Presences({ seance, onClose }: { seance: Seance; onClose: () => void }) {
  const { peut } = useVue();
  const modifiable = peut("presences");
  const membres = useMembres();
  const presences = usePresences(seance.id);
  const [modifs, setModifs] = useState<Record<string, StatutPresence>>({});
  const statut = (id: string) =>
    modifs[id] ?? presences.data?.find((p) => p.membre_id === id)?.statut;
  const lignes = (membres.data ?? []).filter((m) => m.actif || statut(m.id));
  const enregistrer = useEcriture(
    () =>
      ecrire<{ membre_id: string }>(
        supabase
          .from("presences")
          .upsert(
            Object.entries(modifs).map(([membre_id, s]) => ({
              seance_id: seance.id,
              membre_id,
              statut: s,
            })),
          )
          .select("membre_id"),
      ),
    { succes: "Présences enregistrées.", fini: onClose },
  );
  const total = (s: StatutPresence) => lignes.filter((m) => statut(m.id) === s).length;

  return (
    <Fenetre
      titre="Présences"
      description={`${majuscule(dateLongue(seance.date_seance))}${seance.lieu ? ` · ${seance.lieu}` : ""}`}
      onClose={onClose}
    >
      <p className="muted">
        {CHOIX_PRESENCE.map(([s, texte]) => `${texte} : ${total(s)}`).join(" · ")}
      </p>
      <Etat requete={presences} vide={!lignes.length}>
        <ul className="mini-list presence-list">
          {lignes.map((m) => (
            <li key={m.id}>
              <span>{m.nom_complet}</span>
              {modifiable ? (
                <select
                  aria-label={`Présence de ${m.nom_complet}`}
                  value={statut(m.id) ?? ""}
                  onChange={(e) =>
                    setModifs({ ...modifs, [m.id]: e.target.value as StatutPresence })
                  }
                >
                  <option value="" disabled>
                    À noter
                  </option>
                  {CHOIX_PRESENCE.map(([s, texte]) => (
                    <option key={s} value={s}>
                      {texte}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="muted">
                  {statut(m.id) ? LIBELLE_PRESENCE[statut(m.id)!] : "Non noté"}
                </span>
              )}
            </li>
          ))}
        </ul>
      </Etat>
      {modifiable && (
        <div className="form-actions">
          <button
            className="btn outline"
            onClick={() =>
              setModifs((m) => ({
                ...Object.fromEntries(
                  lignes.filter((l) => !statut(l.id)).map((l) => [l.id, "present" as const]),
                ),
                ...m,
              }))
            }
          >
            Les autres présents
          </button>
          <button
            className="btn primary"
            disabled={!Object.keys(modifs).length || enregistrer.isPending}
            onClick={() => enregistrer.mutate(undefined)}
          >
            <Check size={16} />
            Enregistrer
          </button>
        </div>
      )}
    </Fenetre>
  );
}

function FormulaireRapport({ rapport, onClose }: { rapport: Rapport | null; onClose: () => void }) {
  const { moi } = useVue();
  const seances = useSeances();
  const [type, setType] = useState<Rapport["type"]>(rapport?.type ?? "reunion");
  const [seance, setSeance] = useState(rapport?.seance_id ?? "");
  const [titre, setTitre] = useState(rapport?.titre ?? "");
  const [contenu, setContenu] = useState(rapport?.contenu ?? "");
  const [fichiers, setFichiers] = useState<File[]>([]);
  const enregistrer = useEcriture(
    async () => {
      // Les fichiers d'abord : si un envoi échoue, rien n'est publié.
      const envoyes = [];
      for (const f of fichiers) envoyes.push(await envoyerFichier("pieces-jointes", f));
      const valeurs = { type, seance_id: seance || null, titre, contenu, auteur_id: moi };
      const [ligne] = await ecrire(
        rapport
          ? supabase.from("rapports").update(valeurs).eq("id", rapport.id).select("id")
          : supabase.from("rapports").insert(valeurs).select("id"),
      );
      if (envoyes.length)
        await ecrire(
          supabase
            .from("pieces_jointes")
            .insert(envoyes.map((f) => ({ ...f, rapport_id: ligne!.id })))
            .select("id"),
        );
    },
    { succes: rapport ? "Rapport modifié." : "Rapport publié.", fini: onClose },
  );
  return (
    <Fenetre
      titre={rapport ? "Modifier le rapport" : "Nouveau rapport"}
      description="Un rapport du bureau n'est visible que par les membres du bureau."
      onClose={onClose}
    >
      <form
        className="demo-form"
        onSubmit={(e) => {
          e.preventDefault();
          enregistrer.mutate(undefined);
        }}
      >
        <Champ titre="Qui peut le lire ?">
          <select value={type} onChange={(e) => setType(e.target.value as Rapport["type"])}>
            <option value="reunion">Tous les membres</option>
            <option value="bureau">Le bureau seulement</option>
          </select>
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
        <Champ titre="Titre">
          <input required value={titre} onChange={(e) => setTitre(e.target.value)} />
        </Champ>
        <Champ titre="Texte">
          <textarea rows={8} value={contenu} onChange={(e) => setContenu(e.target.value)} />
        </Champ>
        <Champ titre="Pièces jointes" aide="Photos ou PDF, 10 Mo au maximum par fichier.">
          <input
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,application/pdf"
            onChange={(e) => setFichiers([...(e.target.files ?? [])])}
          />
        </Champ>
        <BoutonEnvoi enCours={enregistrer.isPending} icone={Check}>
          {rapport ? "Enregistrer" : "Publier"}
        </BoutonEnvoi>
      </form>
    </Fenetre>
  );
}

function LectureRapport({
  rapport: r,
  onClose,
  onModifier,
}: {
  rapport: Rapport;
  onClose: () => void;
  onModifier: () => void;
}) {
  const { peut } = useVue();
  const nom = useNoms();
  const [suppression, setSuppression] = useState(false);
  const supprimer = useEcriture(
    async () => {
      // Les fichiers d'abord : sans la ligne du rapport, la base ne les laisse plus voir ni effacer.
      if (r.pieces_jointes.length)
        await supprimerFichiers(
          "pieces-jointes",
          r.pieces_jointes.map((p) => p.chemin),
        );
      await ecrire(supabase.from("rapports").delete().eq("id", r.id).select("id"));
    },
    { succes: "Rapport supprimé.", fini: onClose },
  );
  async function ouvrir(chemin: string) {
    // La fenêtre s'ouvre tout de suite : après une attente, le téléphone la bloquerait.
    const page = window.open("", "_blank");
    try {
      const lien = await lienPieceJointe(chemin);
      if (page) page.location.href = lien;
      else window.location.href = lien;
    } catch (e) {
      page?.close();
      toast.error((e as Error).message);
    }
  }
  if (suppression)
    return (
      <Confirmation
        danger
        titre="Supprimer ce rapport ?"
        message={`« ${r.titre} » et ses pièces jointes seront effacés pour tout le monde.`}
        bouton="Supprimer"
        enCours={supprimer.isPending}
        onConfirmer={() => supprimer.mutate(undefined)}
        onClose={() => setSuppression(false)}
      />
    );
  return (
    <Fenetre
      large
      titre={r.titre}
      description={`${r.type === "bureau" ? "Rapport du bureau" : "Rapport de réunion"} · ${dateLongue(r.publie_le)}`}
      onClose={onClose}
    >
      <div className="detail-body">
        <Personne nom={nom(r.auteur_id)} />
        {r.contenu && <p className="long-text">{r.contenu}</p>}
        {r.pieces_jointes.map((p, i) => (
          <button key={p.id} className="btn outline" onClick={() => void ouvrir(p.chemin)}>
            <Paperclip size={15} />
            Pièce jointe {i + 1} ({p.type_mime === "application/pdf" ? "PDF" : "photo"},{" "}
            {Math.max(1, Math.round(p.taille / 1024))} Ko)
          </button>
        ))}
        {peut("secretariat") && (
          <div className="form-actions">
            <button className="btn outline" onClick={() => setSuppression(true)}>
              <Trash2 size={15} />
              Supprimer
            </button>
            <button className="btn primary" onClick={onModifier}>
              <Pencil size={15} />
              Modifier
            </button>
          </div>
        )}
      </div>
    </Fenetre>
  );
}
