import {
  CollectionCard,
  EstimatedPrice,
  MAX_PRICE_HISTORY,
} from '../cartes/collection-card.models';
import {
  jourDeRotation,
  majCarte,
  majPrix,
  memeJour,
  parVersion,
  passageDu,
  versionARelire,
} from './rafraichissement-prix';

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

describe('parVersion', () => {
  it('regroupe les lignes d’une même version, dans l’ordre de première apparition', () => {
    const reverse: CollectionCard = { ...pikachu, id: 'r', variant: 'reverse' };
    const etat: CollectionCard = { ...pikachu, id: 'e', condition: 'played' };
    const autre: CollectionCard = { ...pikachu, id: 'a', tcgdexId: 'base1-1' };
    expect(parVersion([pikachu, reverse, autre, etat]).map((g) => g.map((c) => c.id))).toEqual([
      ['base1-58_normal', 'e'],
      ['r'],
      ['a'],
    ]);
  });

  it('ne renvoie rien pour une liste vide', () => {
    expect(parVersion([])).toEqual([]);
  });
});

describe('versionARelire', () => {
  const aMoinsDUnEuro = { ...pikachu, estimatedPrice: estimation(0.5, VEILLE_SOIR) };
  const semaine = Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 21 + i, 12));

  it('relit chaque jour une version à 1 € ou plus', () => {
    expect(semaine.every((jour) => versionARelire([pikachu], jour))).toBe(true);
  });

  it('relit une version à moins de 1 € un seul jour de la semaine, toujours le même', () => {
    const jours = semaine.filter((jour) => versionARelire([aMoinsDUnEuro], jour));
    expect(jours).toHaveLength(1);
    const uneSemainePlusTard = new Date(jours[0].getTime() + 7 * 86_400_000);
    expect(versionARelire([aMoinsDUnEuro], uneSemainePlusTard)).toBe(true);
  });

  it('relit chaque jour une version sans prix ou sans image', () => {
    const sansPrix = { ...pikachu, estimatedPrice: null };
    const sansImage = { ...aMoinsDUnEuro, imageUrl: '' };
    expect(semaine.every((jour) => versionARelire([sansPrix], jour))).toBe(true);
    expect(semaine.every((jour) => versionARelire([sansImage], jour))).toBe(true);
  });

  it('suit le prix vérifié, qui prime sur l’estimation', () => {
    const verifiee = { ...aMoinsDUnEuro, verifiedPrice: { eur: 5, verifiedAt: VEILLE_SOIR } };
    expect(semaine.every((jour) => versionARelire([verifiee], jour))).toBe(true);
  });

  it('relit chaque jour une version dont une ligne attend ses détails ou vaut 1 € ou plus', () => {
    const avecIncomplete = [aMoinsDUnEuro, sansDetails(aMoinsDUnEuro)];
    expect(semaine.every((jour) => versionARelire(avecIncomplete, jour))).toBe(true);
    expect(semaine.every((jour) => versionARelire([aMoinsDUnEuro, pikachu], jour))).toBe(true);
  });

  it('répartit les versions bon marché sur les sept jours', () => {
    const versions = Array.from({ length: 700 }, (_, i) => [
      { ...aMoinsDUnEuro, tcgdexId: `x-${i}` },
    ]);
    for (const jour of semaine) {
      const n = versions.filter((v) => versionARelire(v, jour)).length;
      expect(n).toBeGreaterThan(60);
      expect(n).toBeLessThan(140);
    }
  });
});

describe('jourDeRotation', () => {
  it('change à minuit et revient tous les sept jours', () => {
    const mercredi = jourDeRotation(new Date(2026, 11, 23, 0, 5));
    expect(jourDeRotation(new Date(2026, 11, 23, 23, 55))).toBe(mercredi);
    expect(jourDeRotation(new Date(2026, 11, 24, 0, 5))).toBe((mercredi + 1) % 7);
    expect(jourDeRotation(new Date(2026, 11, 30, 12))).toBe(mercredi);
  });
});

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

describe('majCarte', () => {
  it('écrit le prix seul quand les détails sont déjà là, sans les réécrire', () => {
    expect(majCarte(pikachu, { estimation: estimation(3, MATIN), details: RARE })).toEqual({
      estimatedPrice: estimation(3, MATIN),
      priceHistory: [
        { eur: 2, date: VEILLE_SOIR },
        { eur: 3, date: MATIN },
      ],
    });
  });

  it('recopie les détails manquants sans toucher à un prix inchangé', () => {
    const carte = sansDetails(pikachu);
    expect(majCarte(carte, { estimation: estimation(2.05, SOIR), details: RARE })).toEqual({
      details: RARE,
    });
  });

  it('écrit le prix et les détails en une fois', () => {
    const maj = majCarte(sansDetails(pikachu), { estimation: estimation(3, MATIN), details: RARE });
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
    expect(majCarte(carte, { estimation: null, details: null })).toBeNull();
  });
});

describe('majCarte, image (ADR 0054)', () => {
  const EN = 'https://assets.tcgdex.net/en/base/base1/58';
  const FR = 'https://assets.tcgdex.net/fr/base/base1/58';
  const maj = (imageUrl: string, image?: string) =>
    majCarte({ ...pikachu, imageUrl }, { estimation: estimation(2, SOIR), details: RARE, image });

  it('complète une ligne sans image', () => {
    expect(maj('', EN)).toEqual({ imageUrl: EN });
    expect(maj('')).toBeNull();
  });

  it('remplace l’image anglaise par la française, jamais l’inverse', () => {
    expect(maj(EN, FR)).toEqual({ imageUrl: FR });
    expect(maj(EN, EN)).toBeNull();
    expect(maj(FR, EN)).toBeNull();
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

  it('n’écrit rien si le prix ne change pas d’au moins 5 % et 0,10 €', () => {
    expect(majPrix(pikachu, estimation(2.001, MATIN))).toBeNull();
    expect(majPrix(pikachu, estimation(2.09, MATIN))).toBeNull();
  });

  it('écrit un prix revenu alors que la carte n’en avait plus', () => {
    expect(majPrix({ ...pikachu, estimatedPrice: null }, estimation(2, MATIN))).toEqual({
      estimatedPrice: estimation(2, MATIN),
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
