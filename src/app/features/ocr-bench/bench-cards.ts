/**
 * Cartes de référence du banc d'essai OCR (identifiants TCGdex, langue fr).
 * Les valeurs attendues (nom, numéro, total, code) sont lues dans l'API TCGdex.
 * Liste fixe pour que les scores restent comparables d'un réglage à l'autre.
 */
export interface BenchCard {
  id: string;
  era: 'récente' | 'ancienne';
}

const RECENT = [
  'sv01-025',
  'sv01-150',
  'sv02-004',
  'sv02-120',
  'sv03-050',
  'sv03-125',
  'sv03.5-025',
  'sv03.5-150',
  'sv04-010',
  'sv04-100',
  'sv05-020',
  'sv06-060',
  'sv06.5-030',
  'sv07-080',
  'sv08-057',
  'sv09-040',
  'sv10-100',
  'me01-010',
  'me02-050',
  'swsh9-001',
  'swsh12-100',
];

const OLD = [
  'base1-4',
  'base1-15',
  'base1-25',
  'base1-44',
  'base1-58',
  'base1-63',
  'base1-70',
  'base1-92',
  'base2-1',
  'base2-33',
  'base2-51',
  'base2-60',
  'base3-5',
  'base3-20',
  'base3-40',
  'base3-55',
  'base5-4',
  'base5-50',
  'neo1-9',
  'neo1-60',
];

export const BENCH_CARDS: BenchCard[] = [
  ...RECENT.map((id) => ({ id, era: 'récente' as const })),
  ...OLD.map((id) => ({ id, era: 'ancienne' as const })),
];
