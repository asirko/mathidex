/**
 * Journal des nouveautés (ADR 0037) : types du module généré `journal.ts` et choix de ce
 * qu'il faut montrer à l'ouverture.
 */

/** Version du front : dernier commit qui change l'app servie. `date` nulle sans git. */
export interface VersionFront {
  readonly sha: string;
  /** ISO UTC. */
  readonly date: string | null;
  readonly libelle: string;
}

/** Nouveautés d'un commit de `main` (lignes `Nouveauté :`). */
export interface EntreeJournal {
  /** ISO UTC. */
  readonly date: string;
  readonly textes: readonly string[];
}

export interface Annonce {
  /** Nouveautés à montrer, de la plus récente à la plus ancienne. */
  readonly textes: readonly string[];
  /** Date à mémoriser comme « dernière version vue », ou `null` s'il n'y a rien à changer. */
  readonly vuLe: string | null;
}

/**
 * Nouveautés parues depuis la dernière version vue sur cet appareil. À la toute première
 * ouverture (`vuLe` nul), rien à montrer : on retient seulement la version.
 */
export function annonceAOuverture(
  vuLe: string | null,
  version: VersionFront,
  journal: readonly EntreeJournal[],
): Annonce {
  const date = version.date;
  if (!date || date === vuLe) return { textes: [], vuLe: null };
  if (!vuLe) return { textes: [], vuLe: date };
  const textes = journal
    .filter((e) => e.date > vuLe && e.date <= date)
    .sort((a, b) => b.date.localeCompare(a.date))
    .flatMap((e) => e.textes);
  return { textes, vuLe: date };
}
