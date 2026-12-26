import { describe, expect, it } from 'vitest';

import {
  COURBE_TROP_COURTE,
  POINTS_COURBE_MIN,
  couleurRarete,
  decoupageDepuis,
  courbeVue,
  libelleCategorie,
  libelleMois,
  libelleTranche,
  repartitionVue,
  titreRepartition,
  tranchesVue,
} from './graphiques-vue';

const SEMAINE = 7 * 24 * 60 * 60 * 1000;

describe('courbeVue', () => {
  it('remplace une courbe trop courte par un message (null)', () => {
    const courbe = Array.from({ length: POINTS_COURBE_MIN - 1 }, (_, i) => ({
      date: i * SEMAINE,
      valeurEur: 10,
    }));
    expect(courbeVue({ courbe })).toBeNull();
    expect(COURBE_TROP_COURTE).toContain('semaines');
  });

  it('remplace une courbe toujours à 0 € par le message', () => {
    const courbe = [0, 1, 2].map((i) => ({ date: i * SEMAINE, valeurEur: 0 }));
    expect(courbeVue({ courbe })).toBeNull();
  });

  it('convertit les points en dates', () => {
    const courbe = [0, 1, 2].map((i) => ({ date: i * SEMAINE, valeurEur: 10 + i }));
    const points = courbeVue({ courbe });
    expect(points).toHaveLength(3);
    expect(points![2]).toEqual({ date: new Date(2 * SEMAINE), valeur: 12 });
  });
});

describe('tranches', () => {
  it('nomme les quatre tranches', () => {
    expect(libelleTranche({ deEur: 0, aEur: 1 })).toBe('< 1 €');
    expect(libelleTranche({ deEur: 1, aEur: 5 })).toBe('1 à 5 €');
    expect(libelleTranche({ deEur: 5, aEur: 20 })).toBe('5 à 20 €');
    expect(libelleTranche({ deEur: 20, aEur: null })).toBe('≥ 20 €');
  });

  it('met la tranche la plus chère en avant, en nombre d’exemplaires', () => {
    const barres = tranchesVue({
      tranches: [
        { deEur: 0, aEur: 1, exemplaires: 40 },
        { deEur: 1, aEur: 5, exemplaires: 12 },
        { deEur: 5, aEur: 20, exemplaires: 3 },
        { deEur: 20, aEur: null, exemplaires: 1 },
      ],
    });
    expect(barres!.map((b) => b.valeur)).toEqual([40, 12, 3, 1]);
    expect(barres!.map((b) => !!b.enAvant)).toEqual([false, false, false, true]);
  });

  it("ne dessine rien quand aucun exemplaire n'a de prix", () => {
    expect(
      tranchesVue({
        tranches: [
          { deEur: 0, aEur: 1, exemplaires: 0 },
          { deEur: 20, aEur: null, exemplaires: 0 },
        ],
      }),
    ).toBeNull();
  });
});

describe('libellés des catégories', () => {
  it('nomme les mois en français', () => {
    expect(libelleMois('2026-12')).toBe('déc. 2026');
    expect(libelleMois('n’importe')).toBe('n’importe');
  });

  it('donne le nom de la série, à défaut son identifiant', () => {
    const noms = new Map([['sv03.5', '151']]);
    expect(libelleCategorie('serie', 'sv03.5', noms)).toBe('151');
    expect(libelleCategorie('serie', 'inconnue', noms)).toBe('inconnue');
  });

  it('nomme une catégorie non renseignée', () => {
    expect(libelleCategorie('rarete', null, new Map())).toBe('Sans rareté');
    expect(libelleCategorie('type', null, new Map())).toBe('Inconnu');
  });

  it('colore les raretés avec le thème', () => {
    expect(couleurRarete('Commune')).toBe('var(--rarete-commune)');
    expect(couleurRarete('Holo Rare')).toBe('var(--rarete-rare)');
    expect(couleurRarete('Ultra Rare')).toBe('var(--rarete-ultra)');
    expect(couleurRarete('Hyper rare')).toBe('var(--rarete-secrete)');
    expect(couleurRarete('Promo')).toBeUndefined();
    expect(couleurRarete(null)).toBeUndefined();
  });

  it('titre le graphique selon le découpage', () => {
    expect(titreRepartition('mois')).toBe("Valeur par mois d'ajout");
  });
});

describe('repartitionVue', () => {
  const autres = { valeurEur: 3, exemplaires: 4, categories: 5 };

  it('ajoute « Autres » en dernier, couleurs de rareté comprises', () => {
    const barres = repartitionVue('rarete', {
      barres: [
        { cle: 'Hyper rare', valeurEur: 50, exemplaires: 1 },
        { cle: 'Promo', valeurEur: 10, exemplaires: 2 },
      ],
      autres,
    });
    expect(barres).toEqual([
      { libelle: 'Hyper rare', valeur: 50, couleur: 'var(--rarete-secrete)' },
      { libelle: 'Promo', valeur: 10 },
      { libelle: 'Autres (5)', valeur: 3 },
    ]);
  });

  it('met « Autres » (les mois les plus anciens) en tête pour les mois', () => {
    const barres = repartitionVue('mois', {
      barres: [
        { cle: '2026-11', valeurEur: 5, exemplaires: 1 },
        { cle: '2026-12', valeurEur: 8, exemplaires: 1 },
      ],
      autres,
    });
    expect(barres.map((b) => b.libelle)).toEqual(['Autres (5)', 'nov. 2026', 'déc. 2026']);
  });

  it('se passe d’« Autres » quand il n’y a pas de reste', () => {
    const barres = repartitionVue(
      'serie',
      { barres: [{ cle: 'sv01', valeurEur: 5, exemplaires: 1 }], autres: null },
      new Map([['sv01', 'Écarlate et Violet']]),
    );
    expect(barres).toEqual([{ libelle: 'Écarlate et Violet', valeur: 5 }]);
  });
});

describe('decoupageDepuis', () => {
  it('reconnaît les découpages des raccourcis, ignore le reste', () => {
    expect(decoupageDepuis('serie')).toBe('serie');
    expect(decoupageDepuis('mois')).toBe('mois');
    expect(decoupageDepuis('nimporte')).toBeNull();
    expect(decoupageDepuis(undefined)).toBeNull();
  });
});
