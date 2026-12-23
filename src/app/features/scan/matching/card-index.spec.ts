import { describe, expect, it } from 'vitest';

import { buildCardIndex, normalizeLocalId, setIdOf } from './card-index';
import {
  FIXTURE_CARDS,
  FIXTURE_POCKET_SETS,
  FIXTURE_SETS,
  FIXTURE_WIZARDS_SETS,
} from './card-index.fixture';

describe('normalizeLocalId', () => {
  it('retire les zéros de tête et met le préfixe en majuscules', () => {
    expect(normalizeLocalId('025')).toBe('25');
    expect(normalizeLocalId('4')).toBe('4');
    expect(normalizeLocalId('TG05')).toBe('TG5');
    expect(normalizeLocalId('sv001')).toBe('SV1');
    expect(normalizeLocalId('000')).toBe('0');
  });

  it('garde tel quel un numéro atypique', () => {
    expect(normalizeLocalId('ONE')).toBe('ONE');
  });
});

describe('setIdOf', () => {
  it('retire le numéro de l’id, même si l’extension contient des tirets ou des points', () => {
    expect(setIdOf({ id: 'sv03.5-025', localId: '025' })).toBe('sv03.5');
    expect(setIdOf({ id: 'tk-ex-m-2', localId: '2' })).toBe('tk-ex-m');
    expect(setIdOf({ id: 'swsh9tg-TG05', localId: 'TG05' })).toBe('swsh9tg');
  });

  it('se rabat sur le dernier tiret si le numéro ne termine pas l’id', () => {
    expect(setIdOf({ id: 'pl4-AR1', localId: 'X' })).toBe('pl4');
  });
});

describe('buildCardIndex', () => {
  const index = buildCardIndex(FIXTURE_CARDS, FIXTURE_SETS, {
    excluded: FIXTURE_POCKET_SETS,
    wizardsEra: FIXTURE_WIZARDS_SETS,
  });

  it('exclut les extensions TCG Pocket et leurs cartes', () => {
    expect(index.sets.has('A1')).toBe(false);
    expect(index.cards.some((c) => c.setId === 'A1')).toBe(false);
  });

  it('retient les extensions de l’époque Wizards connues de l’index', () => {
    expect([...index.wizardsSets]).toEqual(FIXTURE_WIZARDS_SETS);
  });

  it('ignore les cartes d’une extension inconnue', () => {
    const other = buildCardIndex([{ id: 'zz-1', localId: '1', name: 'Mew' }], FIXTURE_SETS);
    expect(other.cards).toEqual([]);
  });

  it('range les cartes par extension et par nom normalisé', () => {
    expect(index.bySet.get('base1')?.map((c) => c.id)).toContain('base1-46');
    expect(index.byKey.get('salameche')?.map((c) => c.id)).toEqual(['base1-46', 'sv03.5-004']);
    expect(index.byKey.get('dracaufeuex')?.map((c) => c.id)).toEqual(['sv03.5-006']);
  });

  it('garde l’ordre chronologique des extensions et leur total imprimé', () => {
    expect(index.sets.get('sv01')).toEqual({
      id: 'sv01',
      name: 'Écarlate et Violet',
      official: 198,
      order: 8,
    });
    expect(index.sets.get('base1')?.order).toBe(0);
  });
});
