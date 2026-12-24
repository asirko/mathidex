import {
  CONDITIONS,
  LIBELLES_CONDITION,
  LIBELLES_VARIANT,
  MAX_PRICE_HISTORY,
  VARIANTS,
  detailsDeLaFiche,
  estCondition,
  estVariant,
  versCollectionCard,
  versDate,
} from './collection-card.models';

/** Imite un Timestamp Firestore. */
const ts = (iso: string) => ({ toDate: () => new Date(iso) });

const documentValide = () => ({
  tcgdexId: 'sv03.5-025',
  setId: 'sv03.5',
  localId: '025',
  name: 'Pikachu',
  imageUrl: 'https://assets.tcgdex.net/fr/sv/sv03.5/025',
  variant: 'reverse',
  quantity: 2,
  addedAt: ts('2026-12-20T10:00:00Z'),
  estimatedPrice: { eur: 1.5, source: 'cardmarket', fetchedAt: ts('2026-12-21T08:00:00Z') },
  priceHistory: [{ eur: 1.5, date: ts('2026-12-21T08:00:00Z') }],
});

describe('modèle CollectionCard', () => {
  it('reconnaît les variantes et les états, et seulement eux', () => {
    expect(VARIANTS.every(estVariant)).toBe(true);
    expect(estVariant('Holo')).toBe(false);
    expect(CONDITIONS.every(estCondition)).toBe(true);
    expect(estCondition('neuve')).toBe(false);
    expect(estCondition(undefined)).toBe(false);
  });

  it('a un libellé français pour chaque variante et chaque état', () => {
    expect(VARIANTS.map((v) => LIBELLES_VARIANT[v])).toEqual([
      'Normale',
      'Reverse',
      'Holo',
      'Édition 1',
    ]);
    expect(CONDITIONS.map((c) => LIBELLES_CONDITION[c])).toEqual([
      'Neuve',
      'Quasi neuve',
      'Excellente',
      'Bon état',
      'Légèrement jouée',
      'Jouée',
      'Abîmée',
    ]);
  });

  describe('versDate', () => {
    it('accepte un Timestamp ou une Date', () => {
      expect(versDate(ts('2026-01-02T00:00:00Z'))?.toISOString()).toBe('2026-01-02T00:00:00.000Z');
      const date = new Date('2026-01-02T00:00:00Z');
      expect(versDate(date)).toBe(date);
    });

    it('rejette le reste', () => {
      expect(versDate('2026-01-02')).toBeNull();
      expect(versDate(new Date('pas une date'))).toBeNull();
      expect(versDate({ toDate: 'non' })).toBeNull();
      expect(versDate(null)).toBeNull();
    });
  });

  describe('versCollectionCard', () => {
    it('convertit un document complet', () => {
      const carte = versCollectionCard('doc1', {
        ...documentValide(),
        condition: 'nearMint',
        verifiedPrice: { eur: 3, verifiedAt: ts('2026-12-22T00:00:00Z') },
      });
      expect(carte).toEqual({
        id: 'doc1',
        tcgdexId: 'sv03.5-025',
        setId: 'sv03.5',
        localId: '025',
        name: 'Pikachu',
        imageUrl: 'https://assets.tcgdex.net/fr/sv/sv03.5/025',
        variant: 'reverse',
        quantity: 2,
        condition: 'nearMint',
        addedAt: new Date('2026-12-20T10:00:00Z'),
        estimatedPrice: {
          eur: 1.5,
          source: 'cardmarket',
          fetchedAt: new Date('2026-12-21T08:00:00Z'),
        },
        verifiedPrice: { eur: 3, verifiedAt: new Date('2026-12-22T00:00:00Z') },
        priceHistory: [{ eur: 1.5, date: new Date('2026-12-21T08:00:00Z') }],
      });
    });

    it('rejette un document sans champ obligatoire valide', () => {
      expect(versCollectionCard('d', null)).toBeNull();
      const casses: Record<string, unknown>[] = [
        { tcgdexId: '' },
        { setId: undefined },
        { name: 42 },
        { variant: 'brillante' },
        { quantity: 0 },
        { quantity: 1.5 },
        { addedAt: '2026-12-20' },
      ];
      for (const casse of casses) {
        expect(versCollectionCard('d', { ...documentValide(), ...casse })).toBeNull();
      }
    });

    it('ignore les champs facultatifs invalides sans perdre la carte', () => {
      const carte = versCollectionCard('d', {
        ...documentValide(),
        condition: 'comme neuve',
        estimatedPrice: { eur: -1, source: 'cardmarket', fetchedAt: ts('2026-12-21T00:00:00Z') },
        verifiedPrice: { eur: 3 },
        priceHistory: [{ eur: 2, date: ts('2026-12-01T00:00:00Z') }, { eur: 'x' }, 'n'],
      });
      expect(carte).not.toBeNull();
      expect(carte).not.toHaveProperty('condition');
      expect(carte).not.toHaveProperty('verifiedPrice');
      expect(carte?.estimatedPrice).toBeNull();
      expect(carte?.priceHistory).toEqual([{ eur: 2, date: new Date('2026-12-01T00:00:00Z') }]);
    });

    it('lit les détails recopiés de TCGdex (ADR 0034)', () => {
      const details = { category: 'Dresseur', rarity: null, types: [] };
      expect(versCollectionCard('d', { ...documentValide(), details })?.details).toEqual(details);
      expect(
        versCollectionCard('d', {
          ...documentValide(),
          details: { category: 'Pokémon', rarity: 'Rare', types: ['Feu', 3, ''] },
        })?.details,
      ).toEqual({ category: 'Pokémon', rarity: 'Rare', types: ['Feu'] });
    });

    it('ignore des détails mal formés : la carte sera reprise', () => {
      const casses: unknown[] = [
        'Feu',
        { category: 'Pokémon', rarity: 'Rare' },
        { category: 3, rarity: 'Rare', types: [] },
        { rarity: 'Rare', types: [] },
      ];
      for (const details of casses) {
        const carte = versCollectionCard('d', { ...documentValide(), details });
        expect(carte).not.toBeNull();
        expect(carte).not.toHaveProperty('details');
      }
    });

    it('tire les détails de la fiche TCGdex, sans valeurs vides', () => {
      expect(detailsDeLaFiche({ category: 'Pokémon', rarity: ' ', types: ['Eau', ' '] })).toEqual({
        category: 'Pokémon',
        rarity: null,
        types: ['Eau'],
      });
      expect(detailsDeLaFiche({ types: [] })).toEqual({ category: null, rarity: null, types: [] });
    });

    it("accepte l'absence de prix estimé et d'historique", () => {
      const sansPrix: Record<string, unknown> = documentValide();
      delete sansPrix['estimatedPrice'];
      delete sansPrix['priceHistory'];
      const carte = versCollectionCard('d', sansPrix);
      expect(carte?.estimatedPrice).toBeNull();
      expect(carte?.priceHistory).toEqual([]);
    });

    it("garde au plus les 50 entrées les plus récentes de l'historique", () => {
      const historique = Array.from({ length: 60 }, (_, i) => ({
        eur: i,
        date: new Date(Date.UTC(2026, 0, i + 1)),
      }));
      const carte = versCollectionCard('d', { ...documentValide(), priceHistory: historique });
      expect(carte?.priceHistory).toHaveLength(MAX_PRICE_HISTORY);
      expect(carte?.priceHistory[0].eur).toBe(10);
      expect(carte?.priceHistory.at(-1)?.eur).toBe(59);
    });
  });
});
