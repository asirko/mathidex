import { MAX_PRICE_HISTORY, PricePoint } from '../cartes/collection-card.models';
import { ajouterAuHistorique, changementNotable, enCentimes } from './historique-prix';

const jour = (n: number) => new Date(Date.UTC(2026, 0, 1 + n));
const point = (eur: number, n: number): PricePoint => ({ eur, date: jour(n) });

describe('ajouterAuHistorique', () => {
  it('ajoute la première entrée à un historique vide', () => {
    expect(ajouterAuHistorique([], 1.5, jour(0))).toEqual([point(1.5, 0)]);
  });

  it("n'ajoute rien si le prix est celui de la dernière entrée", () => {
    const historique = [point(2, 0), point(1.5, 1)];
    expect(ajouterAuHistorique(historique, 1.5, jour(2))).toEqual(historique);
  });

  it('ajoute une entrée à la fin si le prix change', () => {
    const historique = [point(2, 0), point(1.5, 1)];
    expect(ajouterAuHistorique(historique, 1.75, jour(2))).toEqual([
      point(2, 0),
      point(1.5, 1),
      point(1.75, 2),
    ]);
  });

  it('compare au dernier prix seulement, pas aux plus anciens', () => {
    const historique = [point(2, 0), point(1.5, 1)];
    expect(ajouterAuHistorique(historique, 2, jour(2)).at(-1)).toEqual(point(2, 2));
  });

  it("n'ajoute rien pour un prix absent ou invalide", () => {
    const historique = [point(2, 0)];
    for (const eur of [null, undefined, Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      expect(ajouterAuHistorique(historique, eur, jour(1))).toEqual(historique);
    }
    expect(ajouterAuHistorique([], null, jour(1))).toEqual([]);
  });

  it('enregistre un prix de 0 €, distinct de « pas de prix »', () => {
    expect(ajouterAuHistorique([point(0.5, 0)], 0, jour(1)).at(-1)).toEqual(point(0, 1));
    expect(ajouterAuHistorique([], 0, jour(1))).toEqual([point(0, 1)]);
  });

  it("ignore les écarts d'arrondi flottant sous le centime", () => {
    const historique = [point(0.3, 0)];
    expect(ajouterAuHistorique(historique, 0.1 + 0.2, jour(1))).toEqual(historique);
    expect(ajouterAuHistorique([point(1.1, 0)], 1.1000000001, jour(1))).toHaveLength(1);
  });

  it('ignore un changement sous 5 % ou sous 0,10 € (ADR 0048)', () => {
    // 0,30 → 0,39 : +30 % mais 0,09 €.
    expect(ajouterAuHistorique([point(0.3, 0)], 0.39, jour(1))).toHaveLength(1);
    // 10 → 10,40 : 0,40 € mais 4 %.
    expect(ajouterAuHistorique([point(10, 0)], 10.4, jour(1))).toHaveLength(1);
  });

  it('garde un changement d’au moins 5 % et 0,10 €, à la hausse comme à la baisse', () => {
    expect(ajouterAuHistorique([point(0.3, 0)], 0.4, jour(1))).toHaveLength(2);
    expect(ajouterAuHistorique([point(10, 0)], 9.5, jour(1))).toHaveLength(2);
  });

  it(`garde au plus ${MAX_PRICE_HISTORY} entrées en retirant les plus anciennes`, () => {
    const plein = Array.from({ length: MAX_PRICE_HISTORY }, (_, i) => point(i, i));
    const suivant = ajouterAuHistorique(plein, 1000, jour(MAX_PRICE_HISTORY));
    expect(suivant).toHaveLength(MAX_PRICE_HISTORY);
    expect(suivant[0]).toEqual(point(1, 1));
    expect(suivant.at(-1)).toEqual(point(1000, MAX_PRICE_HISTORY));
  });

  it('ramène au plafond un historique déjà trop long, même sans changement', () => {
    const trop = Array.from({ length: MAX_PRICE_HISTORY + 5 }, (_, i) => point(i, i));
    const suivant = ajouterAuHistorique(trop, MAX_PRICE_HISTORY + 4, jour(99));
    expect(suivant).toHaveLength(MAX_PRICE_HISTORY);
    expect(suivant[0]).toEqual(point(5, 5));
  });

  it("ne modifie pas l'historique reçu et renvoie un nouveau tableau", () => {
    const historique = [point(2, 0)];
    const copie = structuredClone(historique);
    const avecAjout = ajouterAuHistorique(historique, 3, jour(1));
    const sansAjout = ajouterAuHistorique(historique, 2, jour(1));
    expect(historique).toEqual(copie);
    expect(avecAjout).not.toBe(historique);
    expect(sansAjout).not.toBe(historique);
  });
});

describe('enCentimes', () => {
  it('arrondit au centime le plus proche', () => {
    expect(enCentimes(0.1 + 0.2)).toBe(30);
    expect(enCentimes(19.99)).toBe(1999);
    expect(enCentimes(12.34)).toBe(1234);
  });
});

describe('changementNotable', () => {
  it('exige à la fois 5 % et 0,10 €', () => {
    expect(changementNotable(2, 2.1)).toBe(true);
    expect(changementNotable(2, 2.09)).toBe(false);
    expect(changementNotable(100, 104.99)).toBe(false);
    expect(changementNotable(100, 95)).toBe(true);
    expect(changementNotable(0, 0.1)).toBe(true);
    expect(changementNotable(0, 0.09)).toBe(false);
  });

  it('compare au centime, sans piège d’arrondi flottant', () => {
    expect(changementNotable(0.2, 0.1 + 0.2)).toBe(true);
  });
});
