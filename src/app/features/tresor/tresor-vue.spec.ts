import { CollectionCard } from '../../data/cartes/collection-card.models';
import { calculerTresor } from './calculs/calcul-tresor';
import { versEntreeTresor } from './calculs/entree-tresor';
import {
  ceQuiBougeVue,
  euroSigne,
  partTop10Vue,
  podiumVue,
  resumeVue,
  sens,
  top10Vue,
} from './tresor-vue';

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

describe('ceQuiBougeVue', () => {
  /** Une carte ajoutée il y a 60 jours, à `avant` € il y a 10 jours, `apres` € il y a 2 jours. */
  function bouge(id: string, avant: number, apres: number, champs: Partial<CollectionCard> = {}) {
    return carte(id, apres, {
      priceHistory: [
        { eur: avant, date: new Date(maintenant.getTime() - 10 * jour) },
        { eur: apres, date: new Date(maintenant.getTime() - 2 * jour) },
      ],
      ...champs,
    });
  }

  it('montre les hausses et les baisses de la semaine, vers la fiche', () => {
    const t = tresor([
      bouge('1', 2, 5),
      bouge('2', 10, 7.5, { variant: 'reverse' }),
      bouge('3', 1, 1.2),
      carte('4', 3),
    ]);
    const vue = ceQuiBougeVue(t.variation7)!;
    expect(vue.hausses.map((m) => [m.nom, nbsp(m.ecart), m.sens])).toEqual([
      ['Carte 1', '+3,00 €', 'hausse'],
      ['Carte 3', '+0,20 €', 'hausse'],
    ]);
    const [baisse] = vue.baisses;
    expect(baisse.lien).toEqual(['/collection', 'sv01-2']);
    expect(baisse.variante).toBe('Reverse');
    expect(nbsp(baisse.prix)).toBe('7,50 €');
    expect(nbsp(baisse.ecart)).toBe('−2,50 €');
    expect(nbsp(baisse.libelle)).toBe('Carte 2 Reverse baisse de 2,50 €, 7,50 € maintenant');
    expect(baisse.image).toContain('/low.webp');
  });

  it("ne dit rien quand aucun prix n'a bougé depuis 7 jours", () => {
    expect(ceQuiBougeVue(tresor([carte('1', 3), carte('2', 8)]).variation7)).toBeNull();
  });
});

describe('top10Vue', () => {
  it('range les 10 plus précieuses, avec quantité et valeur quand il y en a plusieurs', () => {
    const cartes = Array.from({ length: 12 }, (_, i) =>
      carte(String(i), i + 1, i === 11 ? { quantity: 3 } : {}),
    );
    const lignes = top10Vue(tresor(cartes).top10);
    expect(lignes).toHaveLength(10);
    expect(lignes.map((l) => l.rang)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const [premiere, deuxieme] = lignes;
    expect(premiere.lien).toEqual(['/collection', 'sv01-11']);
    expect(premiere.quantite).toBe('×3');
    expect(nbsp(premiere.valeur!)).toBe('36,00 € en tout');
    expect(nbsp(premiere.libelle)).toBe(
      "1re : Carte 11, 12,00 € l'une, 3 exemplaires, 36,00 € en tout",
    );
    expect(deuxieme.quantite).toBeNull();
    expect(deuxieme.valeur).toBeNull();
    expect(nbsp(deuxieme.libelle)).toBe('2e : Carte 10, 11,00 €');
  });
});

describe('Édition 1 au prix approximatif (ADR 0053)', () => {
  it('précède son prix de « ≈ », sauf s’il est vérifié', () => {
    const [a, b] = podiumVue(
      tresor([
        carte('1', 100, { variant: 'firstEdition' }),
        carte('2', 100, {
          variant: 'firstEdition',
          verifiedPrice: { eur: 50, verifiedAt: maintenant },
        }),
      ]).top10,
    );
    expect(nbsp(a.prix)).toBe('≈ 100,00 €');
    expect(nbsp(b.prix)).toBe('50,00 €');
  });
});
