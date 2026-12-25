import { annonceAOuverture, type EntreeJournal, type VersionFront } from './nouveautes';

const journal: EntreeJournal[] = [
  { date: '2026-12-24T10:00:00.000Z', textes: ['Trois', 'Quatre'] },
  { date: '2026-12-20T10:00:00.000Z', textes: ['Deux'] },
  { date: '2026-12-10T10:00:00.000Z', textes: ['Un'] },
];

function version(date: string | null): VersionFront {
  return { sha: 'abc', date, libelle: 'v' };
}

describe('annonceAOuverture', () => {
  it('ne montre rien à la toute première ouverture, mais retient la version', () => {
    expect(annonceAOuverture(null, version('2026-12-24T10:00:00.000Z'), journal)).toEqual({
      textes: [],
      vuLe: '2026-12-24T10:00:00.000Z',
    });
  });

  it('montre les nouveautés parues depuis la dernière version vue, les plus récentes en tête', () => {
    expect(
      annonceAOuverture('2026-12-15T00:00:00.000Z', version('2026-12-24T10:00:00.000Z'), journal),
    ).toEqual({ textes: ['Trois', 'Quatre', 'Deux'], vuLe: '2026-12-24T10:00:00.000Z' });
  });

  it('ne change rien quand la version a déjà été vue', () => {
    expect(
      annonceAOuverture('2026-12-24T10:00:00.000Z', version('2026-12-24T10:00:00.000Z'), journal),
    ).toEqual({ textes: [], vuLe: null });
  });

  it('retient une nouvelle version sans nouveautés (dépendances, correctif)', () => {
    expect(
      annonceAOuverture('2026-12-24T10:00:00.000Z', version('2026-12-26T10:00:00.000Z'), journal),
    ).toEqual({ textes: [], vuLe: '2026-12-26T10:00:00.000Z' });
  });

  it('ignore les entrées postérieures à la version (journal en avance)', () => {
    expect(
      annonceAOuverture('2026-12-15T00:00:00.000Z', version('2026-12-20T10:00:00.000Z'), journal)
        .textes,
    ).toEqual(['Deux']);
  });

  it('ne fait rien sans version datée (build sans git)', () => {
    expect(annonceAOuverture(null, version(null), journal)).toEqual({ textes: [], vuLe: null });
  });
});
