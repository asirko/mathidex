import { describe, expect, it } from 'vitest';

import { parseCardNumber } from '../parsing/card-text-parser';
import { buildCardIndex } from './card-index';
import {
  FIXTURE_CARDS,
  FIXTURE_POCKET_SETS,
  FIXTURE_SETS,
  FIXTURE_WIZARDS_SETS,
} from './card-index.fixture';
import {
  findByCodeAndNumber,
  findByName,
  findByNumberAndTotal,
  totalMatch,
  withGallerySets,
} from './candidate-search';
import { toNameReading } from './fuzzy-text';

const index = buildCardIndex(FIXTURE_CARDS, FIXTURE_SETS, {
  excluded: FIXTURE_POCKET_SETS,
  wizardsEra: FIXTURE_WIZARDS_SETS,
});

/** Numéro tel que le parser le tire du texte OCR. */
function read(text: string) {
  const number = parseCardNumber(text);
  if (!number) throw new Error(`numéro illisible : ${text}`);
  return number;
}

const ids = (cards: { id: string }[]) => cards.map((c) => c.id);

describe('withGallerySets', () => {
  it('ajoute la galerie de dresseurs d’une extension', () => {
    expect(withGallerySets(index, ['swsh9'])).toEqual(['swsh9', 'swsh9tg']);
  });

  it('ignore les extensions inconnues ou exclues', () => {
    expect(withGallerySets(index, ['A1', 'nope', 'sv01'])).toEqual(['sv01']);
  });
});

describe('findByCodeAndNumber (E5-04)', () => {
  it('trouve la carte d’un code et d’un numéro lus proprement', () => {
    expect(ids(findByCodeAndNumber(index, ['sv01'], read('SVI FR 025/198')))).toEqual(['sv01-025']);
  });

  it('tolère les confusions O/0 et l/1 du numéro', () => {
    expect(ids(findByCodeAndNumber(index, ['sv01'], read('O25/l98')))).toEqual(['sv01-025']);
    expect(ids(findByCodeAndNumber(index, ['sv01'], read('l5O/198')))).toEqual(['sv01-150']);
  });

  it('compare les numéros sans les zéros de tête', () => {
    expect(ids(findByCodeAndNumber(index, ['sv01'], read('25/198')))).toEqual(['sv01-025']);
  });

  it('trouve une carte de galerie « TG » à partir du code de l’extension', () => {
    expect(ids(findByCodeAndNumber(index, ['swsh9'], read('BRS TG05/TG30')))).toEqual([
      'swsh9tg-TG05',
    ]);
  });

  it('accepte un total faux ou absent : le classement départagera', () => {
    expect(ids(findByCodeAndNumber(index, ['sv01'], read('025/196')))).toEqual(['sv01-025']);
  });

  it('ne renvoie rien sans extension pour le code, ou pour un numéro absent', () => {
    expect(findByCodeAndNumber(index, [], read('025/198'))).toEqual([]);
    expect(findByCodeAndNumber(index, ['sv01'], read('999/198'))).toEqual([]);
  });
});

describe('totalMatch', () => {
  const base1 = index.sets.get('base1');
  if (!base1) throw new Error('base1 absente');

  it('distingue total exact, à un chiffre près, ou faux', () => {
    expect(totalMatch(base1, read('4/102'))).toBe('exact');
    expect(totalMatch(base1, read('4/1O2'))).toBe('exact');
    expect(totalMatch(base1, read('4/162'))).toBe('near');
    expect(totalMatch(base1, read('4/62'))).toBeNull();
    expect(totalMatch(base1, read('4/165'))).toBeNull();
  });
});

describe('findByNumberAndTotal (E5-05)', () => {
  it('trouve la carte dans toutes les extensions de même total', () => {
    expect(ids(findByNumberAndTotal(index, read('4/102')))).toEqual(['base1-4', 'hgss4-4']);
  });

  it('tolère un chiffre du total mal lu', () => {
    expect(ids(findByNumberAndTotal(index, read('46/162')))).toEqual(['base1-46']);
  });

  it('cherche dans les extensions de même total, anciennes et récentes', () => {
    expect(ids(findByNumberAndTotal(index, read('1/64')))).toEqual([
      'base2-1',
      'neo3-1',
      'sv06.5-001',
    ]);
  });

  it('ne renvoie rien si aucune extension n’a ce total', () => {
    expect(findByNumberAndTotal(index, read('4/999'))).toEqual([]);
  });
});

describe('findByName (E5-05)', () => {
  const byName = (name: string | null, text = '') =>
    ids(findByName(index, toNameReading(name, text)));

  it('ignore accents et casse (« Salameche » pour « Salamèche »)', () => {
    expect(byName('Salameche')).toEqual(['base1-46', 'sv03.5-004']);
    expect(byName('EVOLI')).toEqual(['base2-51']);
  });

  it('tolère une lettre mal lue ou un chiffre parasite', () => {
    expect(byName('Ectop1asma')).toEqual(['base3-5', 'base3-20']);
    expect(byName('Ectoplasrna')).toEqual(['base3-5', 'base3-20']);
  });

  it('accepte un nom tronqué', () => {
    expect(byName('Bulbiza')).toEqual(['base1-44']);
  });

  it('trouve un nom long au milieu du bruit de la zone', () => {
    expect(byName(null, 'Stade 1 Nidorina de la Tearn Rocket PV 90')).toContain('sv10-115');
  });

  it('propose les noms proches : le classement départagera', () => {
    expect(byName('Dracaufeu ex')).toEqual(['base1-4', 'sv03.5-006']);
    expect(byName(null, 'Dracaufeu ex PV 330')).toEqual(['base1-4', 'sv03.5-006']);
  });

  it('ne renvoie rien sans lecture du nom', () => {
    expect(byName(null)).toEqual([]);
  });
});
