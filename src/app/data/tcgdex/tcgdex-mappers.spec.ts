import { TcgdexApiCard, TcgdexApiSet } from './tcgdex-api.types';
import {
  toCard,
  toCardmarketPrices,
  toRatioEdition1,
  toSet,
  toSetSummary,
  toVariants,
} from './tcgdex-mappers';

/** Extraits réels de https://api.tcgdex.net/v2/fr (2026-12-20). */
const SV01_001: TcgdexApiCard = {
  category: 'Pokémon',
  id: 'sv01-001',
  illustrator: 'Shigenori Negishi',
  image: 'https://assets.tcgdex.net/fr/sv/sv01/001',
  localId: '001',
  name: 'Pomdepik',
  rarity: 'Commune',
  set: {
    cardCount: { official: 198, total: 258 },
    id: 'sv01',
    logo: 'https://assets.tcgdex.net/fr/sv/sv01/logo',
    name: 'Écarlate et Violet',
    symbol: 'https://assets.tcgdex.net/univ/sv/sv01/symbol',
  },
  variants: { firstEdition: false, holo: false, normal: true, reverse: true, wPromo: false },
  dexId: [204],
  hp: 60,
  types: ['Plante'],
  pricing: {
    cardmarket: {
      updated: '2026-12-20T12:30:01.269Z',
      unit: 'EUR',
      idProduct: 702298,
      avg: 0.03,
      low: 0.02,
      trend: 0.04,
      avg1: 0.03,
      avg7: 0.03,
      avg30: 0.04,
      'avg-holo': 0.15,
      'low-holo': 0.02,
      'trend-holo': 0.12,
      'avg1-holo': 0.18,
      'avg7-holo': 0.13,
      'avg30-holo': 0.15,
    },
  },
};

describe('toSetSummary', () => {
  it('garde id, nom, logo, symbole et nombre de cartes', () => {
    expect(
      toSetSummary({
        id: 'sv01',
        name: 'Écarlate et Violet',
        logo: 'https://assets.tcgdex.net/fr/sv/sv01/logo',
        symbol: 'https://assets.tcgdex.net/univ/sv/sv01/symbol',
        cardCount: { total: 258, official: 198, reverse: 186 },
      }),
    ).toEqual({
      id: 'sv01',
      name: 'Écarlate et Violet',
      logo: 'https://assets.tcgdex.net/fr/sv/sv01/logo',
      symbol: 'https://assets.tcgdex.net/univ/sv/sv01/symbol',
      cardCount: { total: 258, official: 198 },
    });
  });

  it('omet logo et symbole absents (« Set de Base »)', () => {
    const summary = toSetSummary({
      id: 'base1',
      name: 'Set de Base',
      cardCount: { total: 102, official: 102 },
    });
    expect(summary).toEqual({
      id: 'base1',
      name: 'Set de Base',
      cardCount: { total: 102, official: 102 },
    });
    expect('logo' in summary).toBe(false);
  });

  it('remplace un nombre de cartes invalide par 0', () => {
    const raw = { id: 'x', name: 'X' } as unknown as TcgdexApiSet;
    expect(toSetSummary(raw).cardCount).toEqual({ total: 0, official: 0 });
  });
});

describe('toSet', () => {
  it('ajoute date, série, abréviation et liste des cartes', () => {
    const set = toSet({
      id: 'sv01',
      name: 'Écarlate et Violet',
      cardCount: { total: 258, official: 198 },
      releaseDate: '2023-03-31',
      serie: { id: 'sv', name: 'Écarlate et Violet' },
      abbreviation: { official: 'SVI', localized: 'E&V' },
      cards: [
        {
          id: 'sv01-001',
          image: 'https://assets.tcgdex.net/fr/sv/sv01/001',
          localId: '001',
          name: 'Pomdepik',
        },
        { id: 'sv01-002', localId: '002', name: 'Scarhino' },
      ],
    });
    expect(set.releaseDate).toBe('2023-03-31');
    expect(set.serie).toEqual({ id: 'sv', name: 'Écarlate et Violet' });
    expect(set.abbreviation).toEqual({ official: 'SVI', localized: 'E&V' });
    expect(set.cards).toEqual([
      {
        id: 'sv01-001',
        image: 'https://assets.tcgdex.net/fr/sv/sv01/001',
        localId: '001',
        name: 'Pomdepik',
      },
      { id: 'sv01-002', localId: '002', name: 'Scarhino' },
    ]);
  });

  it('accepte une extension sans liste de cartes', () => {
    const raw = { id: 'x', name: 'X', cardCount: { total: 0, official: 0 } } as TcgdexApiSet;
    expect(toSet(raw).cards).toEqual([]);
  });
});

describe('toCard', () => {
  it('convertit une carte réelle', () => {
    expect(toCard(SV01_001)).toEqual({
      id: 'sv01-001',
      localId: '001',
      name: 'Pomdepik',
      image: 'https://assets.tcgdex.net/fr/sv/sv01/001',
      category: 'Pokémon',
      rarity: 'Commune',
      illustrator: 'Shigenori Negishi',
      hp: 60,
      types: ['Plante'],
      dexIds: [204],
      set: {
        id: 'sv01',
        name: 'Écarlate et Violet',
        logo: 'https://assets.tcgdex.net/fr/sv/sv01/logo',
        symbol: 'https://assets.tcgdex.net/univ/sv/sv01/symbol',
        cardCount: { total: 258, official: 198 },
      },
      variants: { normal: true, reverse: true, holo: false, firstEdition: false },
      cardmarket: {
        updated: '2026-12-20T12:30:01.269Z',
        idProduct: 702298,
        normal: { avg: 0.03, low: 0.02, trend: 0.04, avg1: 0.03, avg7: 0.03, avg30: 0.04 },
        holo: { avg: 0.15, low: 0.02, trend: 0.12, avg1: 0.18, avg7: 0.13, avg30: 0.15 },
      },
    });
  });

  it('tolère une carte minimale (dresseur sans image ni prix)', () => {
    const card = toCard({
      id: 'x-1',
      localId: '1',
      name: 'Professeur',
      set: { id: 'x', name: 'X', cardCount: { total: 1, official: 1 } },
    });
    expect(card).toEqual({
      id: 'x-1',
      localId: '1',
      name: 'Professeur',
      types: [],
      dexIds: [],
      set: { id: 'x', name: 'X', cardCount: { total: 1, official: 1 } },
    });
  });
});

describe('toVariants', () => {
  it('met à false les variantes absentes', () => {
    expect(toVariants({ holo: true, firstEdition: true })).toEqual({
      normal: false,
      reverse: false,
      holo: true,
      firstEdition: true,
    });
  });
});

describe('toCardmarketPrices', () => {
  it('renvoie undefined sans prix', () => {
    expect(toCardmarketPrices(undefined)).toBeUndefined();
    expect(toCardmarketPrices(null)).toBeUndefined();
  });

  it('ignore une devise autre que l’euro', () => {
    expect(toCardmarketPrices({ updated: '2026-12-20', unit: 'USD', avg: 1 })).toBeUndefined();
  });

  it('remplace les valeurs absentes, nulles ou invalides par null', () => {
    // Dracaufeu du Set de Base : pas de moyenne « holo » chez Cardmarket.
    const prices = toCardmarketPrices({
      updated: '2026-12-20T10:14:08.627Z',
      unit: 'EUR',
      avg: 375.08,
      low: -1,
      trend: Number.NaN,
      'avg-holo': null,
      'trend-holo': 123.63,
    });
    expect(prices).toEqual({
      updated: '2026-12-20T10:14:08.627Z',
      normal: { avg: 375.08, low: null, trend: null, avg1: null, avg7: null, avg30: null },
      holo: { avg: null, low: null, trend: 123.63, avg1: null, avg7: null, avg30: null },
    });
  });
});

describe('toRatioEdition1', () => {
  it('rapporte l’Édition 1 à l’illimitée, holo ou non', () => {
    expect(
      toRatioEdition1({
        '1st-edition-holofoil': { marketPrice: 300 },
        'unlimited-holofoil': { marketPrice: 100 },
      }),
    ).toBe(3);
    expect(
      toRatioEdition1({ '1st-edition': { marketPrice: 5 }, unlimited: { marketPrice: 2 } }),
    ).toBe(2.5);
  });

  it('renvoie undefined s’il manque un prix, ou s’il vaut 0', () => {
    expect(toRatioEdition1(undefined)).toBeUndefined();
    expect(toRatioEdition1(null)).toBeUndefined();
    expect(toRatioEdition1({ '1st-edition': { marketPrice: 5 } })).toBeUndefined();
    expect(
      toRatioEdition1({ '1st-edition': { marketPrice: 5 }, unlimited: { marketPrice: 0 } }),
    ).toBeUndefined();
    expect(
      toRatioEdition1({ '1st-edition': { marketPrice: null }, unlimited: { marketPrice: 2 } }),
    ).toBeUndefined();
  });

  it('renvoie undefined si la carte est cotée en holo et en non-holo', () => {
    expect(
      toRatioEdition1({
        '1st-edition': { marketPrice: 5 },
        unlimited: { marketPrice: 2 },
        '1st-edition-holofoil': { marketPrice: 300 },
        'unlimited-holofoil': { marketPrice: 100 },
      }),
    ).toBeUndefined();
  });
});
