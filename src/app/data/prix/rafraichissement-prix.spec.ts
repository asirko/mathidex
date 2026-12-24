import {
  CollectionCard,
  EstimatedPrice,
  MAX_PRICE_HISTORY,
} from '../cartes/collection-card.models';
import { carteARafraichir, majCarte, majPrix, memeJour, passageDu } from './rafraichissement-prix';

// Dates en heure locale : le « jour » est celui du calendrier de la tablette.
const MATIN = new Date(2026, 11, 23, 0, 5);
const SOIR = new Date(2026, 11, 23, 23, 55);
const VEILLE_SOIR = new Date(2026, 11, 22, 23, 55);
const LENDEMAIN = new Date(2026, 11, 24, 0, 5);

const estimation = (eur: number, fetchedAt: Date): EstimatedPrice => ({
  eur,
  source: 'cardmarket',
  fetchedAt,
});

const pikachu: CollectionCard = {
  id: 'base1-58_normal',
  tcgdexId: 'base1-58',
  setId: 'base1',
  localId: '58',
  name: 'Pikachu',
  imageUrl: 'https://assets.tcgdex.net/fr/base/base1/58',
  variant: 'normal',
  quantity: 1,
  addedAt: VEILLE_SOIR,
  estimatedPrice: estimation(2, VEILLE_SOIR),
  priceHistory: [{ eur: 2, date: VEILLE_SOIR }],
  details: { category: 'Pokémon', rarity: 'Commune', types: ['Électrique'] },
};

const sansDetails = (carte: CollectionCard): CollectionCard => {
  const reste = { ...carte };
  delete reste.details;
  return reste;
};

const RARE = { category: 'Pokémon', rarity: 'Rare', types: ['Électrique'] };

describe('memeJour', () => {
  it('compare le jour du calendrier local, pas un délai de 24 h', () => {
    expect(memeJour(MATIN, SOIR)).toBe(true);
    expect(memeJour(VEILLE_SOIR, MATIN)).toBe(false);
    expect(memeJour(SOIR, LENDEMAIN)).toBe(false);
  });

  it('distingue le même jour d’un autre mois ou d’une autre année', () => {
    expect(memeJour(new Date(2026, 10, 23), MATIN)).toBe(false);
    expect(memeJour(new Date(2025, 11, 23), MATIN)).toBe(false);
  });
});

describe('passageDu', () => {
  it('lance un premier passage', () => {
    expect(passageDu(null, MATIN)).toBe(true);
  });

  it('ne relance pas le même jour', () => {
    expect(passageDu(MATIN, SOIR)).toBe(false);
  });

  it('relance le lendemain, même moins de 24 h après', () => {
    expect(passageDu(VEILLE_SOIR, MATIN)).toBe(true);
  });

  it('relance si la date retenue est illisible', () => {
    expect(passageDu(new Date(Number.NaN), MATIN)).toBe(true);
  });
});

describe('carteARafraichir', () => {
  it('relit une carte sans estimation', () => {
    expect(carteARafraichir({ ...pikachu, estimatedPrice: null }, MATIN)).toBe(true);
  });

  it('relit une estimation d’un autre jour', () => {
    expect(carteARafraichir(pikachu, MATIN)).toBe(true);
  });

  it('garde une estimation lue aujourd’hui (sur cet appareil ou un autre)', () => {
    expect(carteARafraichir({ ...pikachu, estimatedPrice: estimation(2, MATIN) }, SOIR)).toBe(
      false,
    );
  });

  it('relit une carte sans détails, même avec un prix du jour (ADR 0034)', () => {
    const carte = sansDetails({ ...pikachu, estimatedPrice: estimation(2, MATIN) });
    expect(carteARafraichir(carte, SOIR)).toBe(true);
  });
});

describe('majCarte', () => {
  it('écrit le prix seul quand les détails sont déjà là, sans les réécrire', () => {
    expect(majCarte(pikachu, { estimation: estimation(3, MATIN), details: RARE }, MATIN)).toEqual({
      estimatedPrice: estimation(3, MATIN),
      priceHistory: [
        { eur: 2, date: VEILLE_SOIR },
        { eur: 3, date: MATIN },
      ],
    });
  });

  it('recopie les détails manquants sans toucher au prix du jour', () => {
    const carte = sansDetails({ ...pikachu, estimatedPrice: estimation(2, MATIN) });
    expect(majCarte(carte, { estimation: estimation(9, SOIR), details: RARE }, SOIR)).toEqual({
      details: RARE,
    });
  });

  it('écrit le prix et les détails en une fois', () => {
    const maj = majCarte(
      sansDetails(pikachu),
      { estimation: estimation(3, MATIN), details: RARE },
      MATIN,
    );
    expect(maj).toEqual({
      estimatedPrice: estimation(3, MATIN),
      priceHistory: [
        { eur: 2, date: VEILLE_SOIR },
        { eur: 3, date: MATIN },
      ],
      details: RARE,
    });
  });

  it('n’écrit rien pour une carte inconnue de TCGdex qui n’avait ni prix ni détails', () => {
    const carte = sansDetails({ ...pikachu, estimatedPrice: null, priceHistory: [] });
    expect(majCarte(carte, { estimation: null, details: null }, MATIN)).toBeNull();
  });
});

describe('majPrix', () => {
  it('remplace l’estimation et ajoute le nouveau prix à l’historique', () => {
    const nouveau = estimation(2.5, MATIN);
    expect(majPrix(pikachu, nouveau)).toEqual({
      estimatedPrice: nouveau,
      priceHistory: [
        { eur: 2, date: VEILLE_SOIR },
        { eur: 2.5, date: MATIN },
      ],
    });
  });

  it('date l’estimation du jour sans allonger l’historique si le prix ne change pas', () => {
    const nouveau = estimation(2.001, MATIN);
    expect(majPrix(pikachu, nouveau)).toEqual({
      estimatedPrice: nouveau,
      priceHistory: pikachu.priceHistory,
    });
  });

  it('donne son premier point à une carte sans historique', () => {
    const carte = { ...pikachu, priceHistory: [] };
    expect(majPrix(carte, estimation(2, MATIN))?.priceHistory).toEqual([{ eur: 2, date: MATIN }]);
  });

  it('retire l’estimation quand Cardmarket n’a plus de prix, en gardant l’historique', () => {
    expect(majPrix(pikachu, null)).toEqual({
      estimatedPrice: null,
      priceHistory: pikachu.priceHistory,
    });
  });

  it('n’écrit rien sans prix, ni avant ni maintenant', () => {
    expect(majPrix({ ...pikachu, estimatedPrice: null }, null)).toBeNull();
  });

  it('plafonne l’historique', () => {
    const plein = Array.from({ length: MAX_PRICE_HISTORY }, (_, i) => ({
      eur: i,
      date: new Date(2026, 0, 1 + i),
    }));
    const maj = majPrix({ ...pikachu, priceHistory: plein }, estimation(999, MATIN));
    expect(maj?.priceHistory).toHaveLength(MAX_PRICE_HISTORY);
    expect(maj?.priceHistory.at(-1)).toEqual({ eur: 999, date: MATIN });
  });

  it('ne modifie pas la carte reçue', () => {
    const copie = structuredClone(pikachu);
    majPrix(pikachu, estimation(3, MATIN));
    majPrix(pikachu, null);
    expect(pikachu).toEqual(copie);
  });
});
