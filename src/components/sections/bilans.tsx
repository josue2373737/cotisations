import { useState } from "react";
import { ArrowRight, Check, FileChartColumn, Plus, Printer } from "lucide-react";
import {
  BoutonEnvoi,
  Champ,
  Confirmation,
  Etat,
  Fenetre,
  Note,
  PageVide,
  Statut,
} from "../coti-commun";
import { useVue } from "../coti-vue";
import {
  dateCourte,
  debutMois,
  fcfa,
  LIBELLE_OPERATION,
  majuscule,
  moisLong,
} from "@/lib/coti-format";
import { appeler, useBilans, useEcriture, useNoms, type Bilan } from "@/lib/coti-donnees";

const STATUT = {
  brouillon: { texte: "Brouillon", ton: "attention" },
  valide: { texte: "Validé · figé", ton: "bon" },
} as const;

export function Bilans() {
  const { peut } = useVue();
  const bilans = useBilans();
  const [preparation, setPreparation] = useState<Bilan | "nouveau" | null>(null);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const detail = bilans.data?.find((b) => b.id === ouvert);
  return (
    <>
      {peut("examiner") && (
        <div className="section-bar">
          <span />
          <button className="btn primary" onClick={() => setPreparation("nouveau")}>
            <Plus size={16} />
            Préparer un bilan
          </button>
        </div>
      )}
      <Etat requete={bilans}>
        {bilans.data?.length ? (
          <div className="section-grid">
            {bilans.data.map((b) => (
              <section className="panel report-card" key={b.id}>
                <FileChartColumn size={30} />
                <Statut {...STATUT[b.statut]} />
                <h2>{majuscule(moisLong(b.mois))}</h2>
                <dl className="figures">
                  <Ligne titre="Entrées" valeur={b.chiffres.entrees} />
                  <Ligne titre="Sorties" valeur={b.chiffres.sorties} />
                  <Ligne titre="Caisse en fin de mois" valeur={b.chiffres.caisse_fin_de_mois} />
                </dl>
                <button className="btn outline" onClick={() => setOuvert(b.id)}>
                  Consulter le bilan
                  <ArrowRight size={15} />
                </button>
              </section>
            ))}
          </div>
        ) : (
          <PageVide icone={FileChartColumn} titre="Aucun bilan">
            <p>Le commissaire aux comptes prépare un bilan à la fin de chaque mois.</p>
          </PageVide>
        )}
      </Etat>
      {preparation && (
        <PreparerBilan
          bilan={preparation === "nouveau" ? null : preparation}
          existants={bilans.data ?? []}
          onClose={() => setPreparation(null)}
        />
      )}
      {detail && (
        <DetailBilan
          bilan={detail}
          onClose={() => setOuvert(null)}
          onModifier={() => {
            setPreparation(detail);
            setOuvert(null);
          }}
        />
      )}
    </>
  );
}

const Ligne = ({ titre, valeur }: { titre: string; valeur: number | undefined }) => (
  <div>
    <dt>{titre}</dt>
    <dd>{fcfa(valeur)}</dd>
  </div>
);

function PreparerBilan({
  bilan,
  existants,
  onClose,
}: {
  bilan: Bilan | null;
  existants: Bilan[];
  onClose: () => void;
}) {
  const figes = new Set(existants.filter((b) => b.statut === "valide").map((b) => b.mois));
  const mois = Array.from({ length: 24 }, (_, i) => debutMois(-i)).filter((m) => !figes.has(m));
  const [choix, setChoix] = useState(
    bilan?.mois ?? mois.find((m) => m < debutMois(0)) ?? debutMois(0),
  );
  const [commentaire, setCommentaire] = useState(bilan?.commentaire ?? "");
  const preparer = useEcriture(
    () => appeler("preparer_bilan", { p_mois: choix, p_commentaire: commentaire }),
    { succes: "Bilan préparé. Relisez-le, puis validez-le.", fini: onClose },
  );
  return (
    <Fenetre
      titre="Préparer un bilan"
      description="Les chiffres sont calculés à partir des opérations du mois."
      onClose={onClose}
    >
      <form
        className="demo-form"
        onSubmit={(e) => {
          e.preventDefault();
          preparer.mutate(undefined);
        }}
      >
        <Champ titre="Mois">
          <select value={choix} disabled={!!bilan} onChange={(e) => setChoix(e.target.value)}>
            {(bilan ? [bilan.mois] : mois).map((m) => (
              <option key={m} value={m}>
                {majuscule(moisLong(m))}
              </option>
            ))}
          </select>
        </Champ>
        <Champ titre="Commentaire (facultatif)">
          <textarea value={commentaire} onChange={(e) => setCommentaire(e.target.value)} />
        </Champ>
        {choix >= debutMois(0) && (
          <Note>
            Ce mois n'est pas terminé : les opérations à venir ne seront pas dans ce bilan si vous
            le validez trop tôt.
          </Note>
        )}
        <BoutonEnvoi enCours={preparer.isPending} icone={FileChartColumn}>
          Calculer le bilan
        </BoutonEnvoi>
      </form>
    </Fenetre>
  );
}

function DetailBilan({
  bilan: b,
  onClose,
  onModifier,
}: {
  bilan: Bilan;
  onClose: () => void;
  onModifier: () => void;
}) {
  const { peut } = useVue();
  const nom = useNoms();
  const [validation, setValidation] = useState(false);
  const valider = useEcriture(() => appeler("valider_bilan", { p_bilan: b.id }), {
    succes: "Bilan validé. Le bureau est prévenu.",
    fini: () => setValidation(false),
  });
  const mois = majuscule(moisLong(b.mois));
  if (validation)
    return (
      <Confirmation
        titre={`Valider le bilan de ${moisLong(b.mois)} ?`}
        message={
          b.mois >= debutMois(0)
            ? "Attention, ce mois n'est pas terminé. Une fois validé, le bilan est figé pour toujours."
            : "Une fois validé, le bilan est figé pour toujours. Les chiffres sont recalculés une dernière fois."
        }
        bouton="Valider le bilan"
        enCours={valider.isPending}
        onConfirmer={() => valider.mutate(undefined)}
        onClose={() => setValidation(false)}
      />
    );
  const c = b.chiffres;
  return (
    <Fenetre
      titre={`Bilan de ${moisLong(b.mois)}`}
      description={
        b.statut === "valide"
          ? `Validé par ${nom(b.valide_par)} le ${dateCourte(b.valide_le)}`
          : `Brouillon préparé par ${nom(b.prepare_par)}`
      }
      onClose={onClose}
    >
      <div className="detail-body printable">
        <h3 className="print-only">Bilan · {mois}</h3>
        <dl className="figures">
          <Ligne titre="Total des entrées" valeur={c.entrees} />
          <Ligne titre="Total des sorties" valeur={c.sorties} />
          {Object.entries(c.par_type ?? {}).map(([type, valeur]) => (
            <Ligne key={type} titre={`· ${LIBELLE_OPERATION[type] ?? type}`} valeur={valeur} />
          ))}
          <Ligne titre="Caisse en fin de mois" valeur={c.caisse_fin_de_mois} />
          <Ligne titre="Amendes impayées" valeur={c.amendes_impayees} />
          <div>
            <dt>Prêts en cours</dt>
            <dd>{c.prets_en_cours ?? 0}</dd>
          </div>
        </dl>
        {b.commentaire && <p className="long-text">{b.commentaire}</p>}
        <div className="form-actions">
          <button className="btn outline" onClick={() => window.print()}>
            <Printer size={15} />
            Imprimer ou PDF
          </button>
          {b.statut === "brouillon" && peut("examiner") && (
            <>
              <button className="btn outline" onClick={onModifier}>
                Recalculer
              </button>
              <button className="btn primary" onClick={() => setValidation(true)}>
                <Check size={16} />
                Valider
              </button>
            </>
          )}
        </div>
      </div>
    </Fenetre>
  );
}
