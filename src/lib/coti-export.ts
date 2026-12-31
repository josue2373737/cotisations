// Export Excel (.xlsx) fabriqué dans le navigateur : aucune donnée n'est envoyée ailleurs.
export type Colonne<T> = {
  titre: string;
  valeur: (ligne: T) => string | number | Date | null | undefined;
  largeur?: number;
};

const cellule = (v: string | number | Date | null | undefined) => {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return { value: v, type: Number, format: "#,##0" };
  if (v instanceof Date) return { value: v, type: Date, format: "dd/mm/yyyy" };
  return { value: v, type: String };
};

export function feuille<T>(lignes: T[], colonnes: Colonne<T>[]) {
  return [
    colonnes.map((c) => ({ value: c.titre, type: String, fontWeight: "bold" as const })),
    ...lignes.map((l) => colonnes.map((c) => cellule(c.valeur(l)))),
  ];
}

export async function exporterExcel<T>(
  fichier: string,
  nomFeuille: string,
  lignes: T[],
  colonnes: Colonne<T>[],
) {
  // Chargé seulement au premier export, pour ne pas alourdir l'application.
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  await writeExcelFile(feuille(lignes, colonnes), {
    sheet: nomFeuille,
    columns: colonnes.map((c) => ({ width: c.largeur ?? 18 })),
    stickyRowsCount: 1,
  }).toFile(`${fichier}.xlsx`);
}
