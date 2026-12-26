import { CollectionCard } from '../../data/cartes/collection-card.models';
import { calculerTresor } from './calculs/calcul-tresor';
import { versEntreeTresor } from './calculs/entree-tresor';
import { euroSigne, partTop10Vue, podiumVue, resumeVue, sens } from './tresor-vue';

const maintenant = new Date(2026, 11, 26, 12);
const jour = 24 * 60 * 60 * 1000;
const nbsp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

function carte(
  id: string,
  eur: number | null,
  champs: Partial<CollectionCard> = {},
): CollectionCard {
  const ajout = new Date(maintenant.getTime() - 60 * jour);
  return {
    id,
    tcgdexId: `sv01-${id}`,
    setId: 'sv01',
    localId: id,
    name: `Carte ${id}`,
    imageUrl: `https://assets.tcgdex.net/fr/sv/sv01/${id}`,
    variant: 'normal',
    quantity: 1,
    addedAt: ajout,
    estimatedPrice: eur === null ? null : { eur, source: 'cardmarket', fetchedAt: maintenant },
    priceHistory: eur === null ? [] : [{ eur, date: ajout }],
    ...champs,
  };
}

const tresor = (cartes: CollectionCard[]) => calculerTresor(versEntreeTresor(cartes, maintenant));

describe('euroSigne et sens', () => {
  it('met le signe devant, avec un vrai signe moins', () => {
    expect(nbsp(euroSigne(18.4))).toBe('+18,40 €');
    expect(nbsp(euroSigne(-0.9))).toBe('−0,90 €');
    expect(nbsp(euroSigne(0.001))).toBe('0,00 €');
  });

  it('juge au centime près', () => {
    expect(sens(0.01)).toBe('hausse');
    expect(sens(-0.01)).toBe('baisse');
    expect(sens(0.004)).toBe('stable');
  });
});

describe('resumeVue', () => {
  it('résume la collection et sa hausse du mois', () => {
    const ajoutRecent = new Date(maintenant.getTime() - 3 * jour);
    const r = resumeVue(
      tresor([
        carte('1', 2.5, { quantity: 2 }),
        carte('2', 10),
        carte('3', null),
        carte('4', 4, { addedAt: ajoutRecent, priceHistory: [{ eur: 4, date: ajoutRecent }] }),
      ]),
    );
    expect(nbsp(r.valeur)).toBe('19,00 €');
    expect(r.variation).toEqual({
      texte: expect.stringMatching(/^\+4,00.€ ce mois-ci$/),
      sens: 'hausse',
    });
    expect(r.cartes).toBe('4');
    expect(r.exemplaires).toBe('5 exemplaires');
    expect(nbsp(r.prixMoyen!)).toBe('4,75 €');
    expect(r.sansPrix).toBe('1 exemplaire sans prix');
  });

  it('se tait quand rien ne bouge, et sans aucun prix', () => {
    const r = resumeVue(tresor([carte('1', null)]));
    expect(r.variation).toBeNull();
    expect(r.prixMoyen).toBeNull();
    expect(r.cartes).toBe('1');
  });
});

describe('podiumVue', () => {
  it('donne le rang, le lien vers la fiche, une petite image et la variante', () => {
    const p = podiumVue(
      tresor([carte('1', 5), carte('2', 30, { variant: 'reverse' }), carte('3', 12), carte('4', 1)])
        .podium,
    );
    expect(p.map((m) => m.nom)).toEqual(['Carte 2', 'Carte 3', 'Carte 1']);
    expect(p[0]).toMatchObject({
      rang: 1,
      lien: ['/collection', 'sv01-2'],
      image: 'https://assets.tcgdex.net/fr/sv/sv01/2/low.webp',
      variante: 'Reverse',
    });
    expect(nbsp(p[0].libelle)).toBe('1re : Carte 2 Reverse, 30,00 €');
    expect(p[1].variante).toBeNull();
    expect(nbsp(p[1].libelle)).toBe('2e : Carte 3, 12,00 €');
  });
});

describe('partTop10Vue', () => {
  it('dit la part des 10 meilleures quand il y a plus de 10 lignes', () => {
    const cartes = Array.from({ length: 12 }, (_, i) => carte(String(i), i < 10 ? 9 : 5));
    const v = partTop10Vue(tresor(cartes));
    expect(v).toEqual({ pourcentage: 90, texte: 'Tes 10 meilleures cartes font 90 % du trésor' });
  });

  it('se tait avec 10 lignes au plus ou un trésor nul', () => {
    expect(partTop10Vue(tresor([carte('1', 5), carte('2', 3)]))).toBeNull();
    expect(
      partTop10Vue(tresor(Array.from({ length: 12 }, (_, i) => carte(String(i), null)))),
    ).toBeNull();
  });
});
