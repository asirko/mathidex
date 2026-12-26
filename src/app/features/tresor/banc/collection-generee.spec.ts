import { MAX_PRICE_HISTORY } from '../../../data/cartes/collection-card.models';
import { genererCollection, mediane } from './collection-generee';

describe('genererCollection', () => {
  const maintenant = new Date(2026, 11, 26, 12);

  it('produit le nombre de lignes voulu, toujours les mêmes pour une graine', () => {
    const a = genererCollection(200, maintenant);
    expect(a).toHaveLength(200);
    expect(genererCollection(200, maintenant)).toEqual(a);
    expect(genererCollection(200, maintenant, 1)).not.toEqual(a);
  });

  it('donne des historiques pleins et triés, avant maintenant', () => {
    for (const c of genererCollection(300, maintenant)) {
      if (c.estimatedPrice === null) continue;
      expect(c.priceHistory).toHaveLength(MAX_PRICE_HISTORY);
      const dates = c.priceHistory.map((p) => p.date.getTime());
      expect(dates).toEqual([...dates].sort((x, y) => x - y));
      expect(dates.at(-1)!).toBeLessThan(maintenant.getTime());
      expect(c.quantity).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('mediane', () => {
  it('prend la valeur du milieu, ou la moyenne des deux du milieu', () => {
    expect(mediane([3, 1, 2])).toBe(2);
    expect(mediane([4, 1, 3, 2])).toBe(2.5);
    expect(mediane([])).toBeNaN();
  });
});
