import { useId, useState, type FormEvent, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { LoaderCircle, ShieldCheck, TriangleAlert } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import { initiales } from "@/lib/coti-acces";
import { montant, type Ton } from "@/lib/coti-format";

const TONS = ["green", "blue", "gold", "rose"] as const;

/** La couleur d'une personne vient de son nom : elle reste la même partout. */
export function Avatar({ nom }: { nom: string }) {
  let somme = 0;
  for (const c of nom) somme += c.charCodeAt(0);
  return (
    <span className={`avatar avatar-${TONS[somme % TONS.length]}`} aria-hidden="true">
      {initiales(nom)}
    </span>
  );
}

export function Personne({ nom, detail }: { nom: string; detail?: ReactNode }) {
  return (
    <div className="person">
      <Avatar nom={nom} />
      <div>
        <strong>{nom}</strong>
        {detail && <p>{detail}</p>}
      </div>
    </div>
  );
}

const CLASSE_TON: Record<Ton, string> = {
  bon: "",
  attention: "warning",
  neutre: "neutral",
  refus: "refused",
};
export const Statut = ({ texte, ton }: { texte: string; ton: Ton }) => (
  <span className={`status ${CLASSE_TON[ton]}`}>{texte}</span>
);

/** « + 10 000 FCFA » en vert, « − 10 000 FCFA » pour une sortie. */
export const Mouvement = ({ sens, valeur }: { sens: number; valeur: number }) => (
  <span className={`amount ${sens < 0 ? "negative" : ""}`}>
    {sens < 0 ? "−" : "+"} {montant(valeur)} <small>FCFA</small>
  </span>
);

type Requete = { isPending: boolean; error: Error | null; refetch?: () => unknown };

/** Attente, erreur ou liste vide : le contenu ne s'affiche qu'une fois les données arrivées. */
export function Etat({
  requete,
  vide,
  messageVide,
  children,
}: {
  requete: Requete;
  vide?: boolean;
  messageVide?: ReactNode;
  children: ReactNode;
}) {
  if (requete.isPending)
    return (
      <p className="empty-inline" role="status">
        <LoaderCircle size={16} className="spin inline-icon" /> Chargement…
      </p>
    );
  if (requete.error)
    return (
      <div className="empty-inline" role="alert">
        <p>
          <TriangleAlert size={16} className="inline-icon" /> {requete.error.message}
        </p>
        <button className="btn outline" onClick={() => void requete.refetch?.()}>
          Réessayer
        </button>
      </div>
    );
  if (vide) return <div className="empty-inline">{messageVide ?? "Rien pour l'instant."}</div>;
  return <>{children}</>;
}

export function PageVide({
  icone: Icone,
  titre,
  children,
}: {
  icone: LucideIcon;
  titre: string;
  children: ReactNode;
}) {
  return (
    <section className="panel empty-panel">
      <Icone size={40} />
      <h2>{titre}</h2>
      {children}
    </section>
  );
}

export function Fenetre({
  titre,
  description,
  large,
  onClose,
  children,
}: {
  titre: string;
  description: string;
  large?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={large ? "sm:max-w-2xl" : ""}>
        <DialogTitle>{titre}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function Champ({
  titre,
  aide,
  children,
}: {
  titre: string;
  aide?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label>
      {titre}
      {children}
      {aide && <span className="field-help">{aide}</span>}
    </label>
  );
}

/** Montant en FCFA : nombre entier positif, clavier numérique sur téléphone. */
export function ChampMontant({
  titre = "Montant (FCFA)",
  aide,
  valeur,
  onChange,
  zero = false,
}: {
  titre?: string;
  aide?: ReactNode;
  valeur: string;
  onChange: (v: string) => void;
  zero?: boolean;
}) {
  return (
    <Champ titre={titre} aide={aide}>
      <input
        required
        type="number"
        inputMode="numeric"
        min={zero ? 0 : 1}
        step={1}
        value={valeur}
        onChange={(e) => onChange(e.target.value)}
      />
    </Champ>
  );
}

export function BoutonEnvoi({
  enCours,
  icone: Icone,
  children,
  desactive,
}: {
  enCours: boolean;
  icone: LucideIcon;
  children: ReactNode;
  desactive?: boolean;
}) {
  return (
    <button className="btn primary" type="submit" disabled={enCours || desactive}>
      {enCours ? <LoaderCircle size={16} className="spin" /> : <Icone size={16} />}
      {children}
    </button>
  );
}

export const Note = ({ children }: { children: ReactNode }) => (
  <div className="form-note">
    <ShieldCheck size={16} />
    <span>{children}</span>
  </div>
);

export const Avis = ({ children }: { children: ReactNode }) => (
  <div className="inline-notice">
    <ShieldCheck size={18} />
    <span>{children}</span>
  </div>
);

/** Confirmation d'une action importante, avec un motif si la base en exige un. */
export function Confirmation({
  titre,
  message,
  bouton,
  motif,
  danger,
  enCours,
  onConfirmer,
  onClose,
}: {
  titre: string;
  message: string;
  bouton: string;
  motif?: string;
  danger?: boolean;
  enCours: boolean;
  onConfirmer: (motif: string) => void;
  onClose: () => void;
}) {
  const [texte, setTexte] = useState("");
  function envoyer(e: FormEvent) {
    e.preventDefault();
    onConfirmer(texte.trim());
  }
  return (
    <Fenetre titre={titre} description={message} onClose={onClose}>
      <form className="demo-form" onSubmit={envoyer}>
        {motif && (
          <Champ titre={motif}>
            <textarea required value={texte} onChange={(e) => setTexte(e.target.value)} />
          </Champ>
        )}
        <div className="form-actions">
          <button type="button" className="btn outline" onClick={onClose}>
            Retour
          </button>
          <button className={`btn ${danger ? "danger" : "primary"}`} disabled={enCours}>
            {enCours && <LoaderCircle size={16} className="spin" />}
            {bouton}
          </button>
        </div>
      </form>
    </Fenetre>
  );
}

export function Filtre({
  titre,
  valeur,
  onChange,
  options,
}: {
  titre: string;
  valeur: string;
  onChange: (v: string) => void;
  options: { valeur: string; texte: string }[];
}) {
  const id = useId();
  return (
    <div className="filter-field">
      <label htmlFor={id}>{titre}</label>
      <select id={id} value={valeur} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.valeur} value={o.valeur}>
            {o.texte}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Onglets({
  valeur,
  onChange,
  options,
}: {
  valeur: string;
  onChange: (v: string) => void;
  options: { valeur: string; texte: string; nombre?: number }[];
}) {
  return (
    <div className="tabs" role="group">
      {options.map((o) => (
        <button
          key={o.valeur}
          aria-pressed={valeur === o.valeur}
          className={valeur === o.valeur ? "active" : ""}
          onClick={() => onChange(o.valeur)}
        >
          {o.texte}
          {!!o.nombre && <span className="count-badge">{o.nombre}</span>}
        </button>
      ))}
    </div>
  );
}

export const VoirPlus = ({
  requete,
}: {
  requete: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown };
}) =>
  requete.hasNextPage ? (
    <div className="load-more">
      <button
        className="btn outline"
        disabled={requete.isFetchingNextPage}
        onClick={() => void requete.fetchNextPage()}
      >
        {requete.isFetchingNextPage ? "Chargement…" : "Voir plus"}
      </button>
    </div>
  ) : null;
