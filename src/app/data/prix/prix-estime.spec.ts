import { CardmarketPriceStats, TcgdexCard } from '../tcgdex/tcgdex.models';
import { prixEstime } from './prix-estime';

const LU_LE = new Date(Date.UTC(2026, 11, 23, 12));

function stats(valeurs: Partial<CardmarketPriceStats> = {}): CardmarketPriceStats {
  return { avg: null, low: null, trend: null, avg1: null, avg7: null, avg30: null, ...valeurs };
}

function prix(
  normal: Partial<CardmarketPriceStats>,
  holo: Partial<CardmarketPriceStats> = {},
  ratioEdition1?: number,
): Pick<TcgdexCard, 'cardmarket' | 'ratioEdition1'> {
  const cardmarket = {
    updated: '2026-12-23T10:32:27.633Z',
    normal: stats(normal),
    holo: stats(holo),
  };
  return ratioEdition1 === undefined ? { cardmarket } : { cardmarket, ratioEdition1 };
}

/** Pomdepik (`sv01-001`) le 2026-12-23 : existe en normale et en reverse. */
const POMDEPIK = prix(
  { avg: 0.05, low: 0.02, trend: 0.04, avg30: 0.04 },
  { avg: 0.12, low: 0.02, trend: 0.13, avg30: 0.15 },
);

/** Dracaufeu (`base1-4`) le 2026-12-23 : holo, aussi en Édition 1. */
const DRACAUFEU = prix(
  { avg: 375.08, low: 60, trend: 372.57, avg30: 332.74 },
  { trend: 123.63, avg30: 202.71 },
);

describe('prixEstime', () => {
  it('prend la tendance de la carte pour une normale', () => {
    expect(prixEstime(POMDEPIK, 'normal', LU_LE)).toEqual({
      eur: 0.04,
      source: 'cardmarket',
      fetchedAt: LU_LE,
    });
  });

  it('prend la tendance de la carte pour une holo, pas celle de la reverse', () => {
    expect(prixEstime(DRACAUFEU, 'holo', LU_LE)?.eur).toBe(372.57);
  });

  it('prend la tendance des champs -holo pour une reverse', () => {
    expect(prixEstime(POMDEPIK, 'reverse', LU_LE)?.eur).toBe(0.13);
  });

  it('estime une Édition 1 : prix de la carte × écart TCGplayer, au centime', () => {
    // Pyroli (`base2-3`) le 2026-12-27.
    const pyroli = prix({ trend: 38.64 }, { trend: 24.68 }, 338.9 / 105.51);
    expect(prixEstime(pyroli, 'firstEdition', LU_LE)).toEqual({
      eur: 124.11,
      source: 'cardmarket',
      fetchedAt: LU_LE,
    });
    expect(prixEstime(pyroli, 'holo', LU_LE)?.eur).toBe(38.64);
  });

  it("n'estime pas une Édition 1 sans écart connu, moins chère que l'illimitée, ou sans cote", () => {
    expect(prixEstime(DRACAUFEU, 'firstEdition', LU_LE)).toBeNull();
    expect(prixEstime(prix({ trend: 310.26 }, {}, 0.69), 'firstEdition', LU_LE)).toBeNull();
    expect(prixEstime(prix({}, {}, 3), 'firstEdition', LU_LE)).toBeNull();
  });

  it('se replie sur la moyenne 30 jours sans tendance', () => {
    expect(prixEstime(prix({ avg30: 1.5 }), 'normal', LU_LE)?.eur).toBe(1.5);
    expect(prixEstime(prix({}, { avg30: 2.5 }), 'reverse', LU_LE)?.eur).toBe(2.5);
  });

  it('se replie sur la moyenne 30 jours quand la tendance vaut 0', () => {
    expect(prixEstime(prix({ trend: 0, avg30: 1.5 }), 'normal', LU_LE)?.eur).toBe(1.5);
  });

  it('ne replie pas une reverse sans prix sur celui de la normale', () => {
    expect(prixEstime(prix({ trend: 0.6 }, { trend: 0 }), 'reverse', LU_LE)).toBeNull();
  });

  it('renvoie null sans tendance ni moyenne 30 jours exploitables', () => {
    expect(prixEstime(prix({ avg: 3, low: 1 }), 'normal', LU_LE)).toBeNull();
    expect(prixEstime(prix({ trend: 0, avg30: 0 }), 'normal', LU_LE)).toBeNull();
  });

  it('renvoie null sans prix Cardmarket', () => {
    expect(prixEstime(undefined, 'normal', LU_LE)).toBeNull();
    expect(prixEstime({ ratioEdition1: 3 }, 'firstEdition', LU_LE)).toBeNull();
  });
});
