import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { graduations, type PointMois } from "@/lib/coti-calculs";
import { fcfa, majuscule, moisCourt, moisLong, montantCourt } from "@/lib/coti-format";

type Serie = { cle: "solde" | "entrees" | "sorties"; nom: string; couleur: string };
const CAISSE: Serie[] = [{ cle: "solde", nom: "Caisse", couleur: "var(--serie-entrees)" }];
const FLUX: Serie[] = [
  { cle: "entrees", nom: "Entrées", couleur: "var(--serie-entrees)" },
  { cle: "sorties", nom: "Sorties", couleur: "var(--serie-sorties)" },
];

const HAUTEUR = 210;
const MARGE = { haut: 18, droite: 14, bas: 26, gauche: 48 };

/** Colonne à bout arrondi (4 px), carrée à la base. */
function colonne(x: number, y: number, l: number, h: number) {
  const r = Math.min(4, l / 2, h);
  return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + l - r}Q${x + l} ${y} ${x + l} ${y + r}V${y + h}Z`;
}

/**
 * Graphique par mois. « caisse » : courbe du solde en fin de mois. « flux » : entrées et sorties.
 * Les mêmes chiffres sont lisibles au survol, au clavier (flèches) et dans le tableau dessous.
 */
export function GraphiqueMois({ points, type }: { points: PointMois[]; type: "caisse" | "flux" }) {
  const boite = useRef<HTMLDivElement>(null);
  const [largeur, setLargeur] = useState(600);
  const [actif, setActif] = useState<number | null>(null);
  const degrade = useId();
  const series = type === "caisse" ? CAISSE : FLUX;

  useEffect(() => {
    if (!boite.current) return;
    const o = new ResizeObserver(([e]) => e && setLargeur(Math.max(240, e.contentRect.width)));
    o.observe(boite.current);
    return () => o.disconnect();
  }, []);

  const max = Math.max(0, ...points.flatMap((p) => series.map((s) => p[s.cle])));
  const lignes = graduations(max);
  const haut = lignes.at(-1)!;
  const zoneL = largeur - MARGE.gauche - MARGE.droite;
  const zoneH = HAUTEUR - MARGE.haut - MARGE.bas;
  const pas = zoneL / points.length;
  const x = (i: number) => MARGE.gauche + pas * (i + 0.5);
  const y = (v: number) => MARGE.haut + zoneH * (1 - Math.max(0, v) / haut);
  // Un mois sur n en abscisse, pour que les noms ne se touchent pas.
  const saut = Math.max(1, Math.ceil(44 / pas));
  const barre = Math.min(24, (pas * 0.62 - 2) / 2);

  const viser = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.floor((e.clientX - r.left - MARGE.gauche) / pas);
    setActif(Math.min(points.length - 1, Math.max(0, i)));
  };
  const clavier = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    setActif((a) =>
      Math.min(
        points.length - 1,
        Math.max(0, (a ?? points.length) + (e.key === "ArrowLeft" ? -1 : 1)),
      ),
    );
  };

  const trace = points.map((p, i) => `${i ? "L" : "M"}${x(i)} ${y(p.solde)}`).join("");
  const dernier = points.length - 1;
  const point = actif === null ? undefined : points[actif];

  return (
    <div className="chart">
      {series.length > 1 && (
        <div className="chart-keys">
          {series.map((s) => (
            <span key={s.cle}>
              <i style={{ background: s.couleur }} />
              {s.nom}
            </span>
          ))}
        </div>
      )}
      <div className="chart-box" ref={boite}>
        <svg
          width={largeur}
          height={HAUTEUR}
          role="img"
          tabIndex={0}
          aria-label={
            type === "caisse"
              ? `Solde de la caisse par mois, de ${moisLong(points[0]!.mois)} à ${moisLong(points[dernier]!.mois)}. Dernier solde : ${fcfa(points[dernier]!.solde)}.`
              : "Entrées et sorties d'argent par mois."
          }
          onPointerMove={viser}
          onPointerDown={viser}
          onPointerLeave={() => setActif(null)}
          onBlur={() => setActif(null)}
          onKeyDown={clavier}
        >
          {lignes.map((v) => (
            <g key={v}>
              <line
                x1={MARGE.gauche}
                x2={largeur - MARGE.droite}
                y1={y(v)}
                y2={y(v)}
                className="chart-line"
              />
              <text x={MARGE.gauche - 8} y={y(v) + 4} textAnchor="end" className="chart-text">
                {montantCourt(v)}
              </text>
            </g>
          ))}
          {points.map(
            (p, i) =>
              (dernier - i) % saut === 0 && (
                <text
                  key={p.mois}
                  x={x(i)}
                  y={HAUTEUR - 6}
                  textAnchor="middle"
                  className="chart-text"
                >
                  {majuscule(moisCourt(p.mois))}
                </text>
              ),
          )}
          {type === "caisse" ? (
            <>
              <defs>
                <linearGradient id={degrade} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--serie-entrees)" stopOpacity=".16" />
                  <stop offset="100%" stopColor="var(--serie-entrees)" stopOpacity=".02" />
                </linearGradient>
              </defs>
              <path
                d={`${trace}L${x(dernier)} ${y(0)}L${x(0)} ${y(0)}Z`}
                fill={`url(#${degrade})`}
              />
              <path
                d={trace}
                fill="none"
                stroke="var(--serie-entrees)"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {actif !== null && (
                <line
                  x1={x(actif)}
                  x2={x(actif)}
                  y1={MARGE.haut}
                  y2={y(0)}
                  className="chart-cursor"
                />
              )}
              <circle
                cx={x(actif ?? dernier)}
                cy={y(points[actif ?? dernier]!.solde)}
                r={5}
                fill="var(--serie-entrees)"
                stroke="var(--card)"
                strokeWidth={2}
              />
            </>
          ) : (
            points.map((p, i) => (
              <g key={p.mois} opacity={actif === null || actif === i ? 1 : 0.45}>
                {p.entrees > 0 && (
                  <path
                    d={colonne(x(i) - barre - 1, y(p.entrees), barre, y(0) - y(p.entrees))}
                    fill="var(--serie-entrees)"
                  />
                )}
                {p.sorties > 0 && (
                  <path
                    d={colonne(x(i) + 1, y(p.sorties), barre, y(0) - y(p.sorties))}
                    fill="var(--serie-sorties)"
                  />
                )}
              </g>
            ))
          )}
        </svg>
        {point && actif !== null && (
          <div
            className="chart-tip"
            role="status"
            style={
              x(actif) > largeur / 2 ? { right: largeur - x(actif) + 10 } : { left: x(actif) + 10 }
            }
          >
            <span>{majuscule(moisLong(point.mois))}</span>
            {series.map((s) => (
              <p key={s.cle}>
                <i style={{ background: s.couleur }} />
                <strong>{fcfa(point[s.cle])}</strong> {s.nom}
              </p>
            ))}
          </div>
        )}
      </div>
      <details className="chart-data">
        <summary>Voir les chiffres</summary>
        <div className="table-scroll">
          <table className="operations-table">
            <thead>
              <tr>
                <th>Mois</th>
                {series.map((s) => (
                  <th key={s.cle} className="align-right">
                    {s.nom}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.mois}>
                  <td>{majuscule(moisLong(p.mois))}</td>
                  {series.map((s) => (
                    <td key={s.cle} className="align-right">
                      {fcfa(p[s.cle])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
