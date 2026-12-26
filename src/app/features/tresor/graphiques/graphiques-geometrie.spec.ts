import {
  echelle,
  formaterEurosAxe,
  geometrieBarresHorizontales,
  geometrieBarresVerticales,
  geometrieCourbe,
  graduations,
  HAUTEUR_LIGNE,
  largeurTexte,
  pasRond,
  tronquer,
  valeurSure,
} from './graphiques-geometrie';
import { formaterNombre, libelleBarres, libelleCourbe } from './graphiques-libelles';

const nombre = (v: number) => formaterNombre(v);
/** Espaces insécables d'Intl remplacées, pour comparer des textes lisibles. */
const net = (s: string) => s.replace(/[\u202f\u00a0]/g, ' ');

describe('pasRond', () => {
  it('arrondit au 1, 2, 2,5, 5 ou 10 supérieur', () => {
    expect(pasRond(0.7)).toBe(1);
    expect(pasRond(1)).toBe(1);
    expect(pasRond(1.3)).toBe(2);
    expect(pasRond(2.2)).toBe(2.5);
    expect(pasRond(3)).toBe(5);
    expect(pasRond(7)).toBe(10);
    expect(pasRond(37)).toBe(50);
    expect(pasRond(0.03)).toBeCloseTo(0.05);
  });

  it('vaut 1 sans valeur utilisable', () => {
    expect(pasRond(0)).toBe(1);
    expect(pasRond(-3)).toBe(1);
    expect(pasRond(Number.NaN)).toBe(1);
  });
});

describe('graduations', () => {
  it('va de 0 à un maximum rond qui couvre la valeur', () => {
    expect(graduations(130)).toEqual([0, 50, 100, 150]);
    expect(graduations(100)).toEqual([0, 25, 50, 75, 100]);
    expect(graduations(9)).toEqual([0, 2.5, 5, 7.5, 10]);
    expect(graduations(0.3)).toEqual([0, 0.1, 0.2, 0.3]);
  });

  it('va de 0 à 1 sans valeur positive', () => {
    expect(graduations(0)).toEqual([0, 1]);
    expect(graduations(-5)).toEqual([0, 1]);
  });
});

describe('échelle et textes', () => {
  it('projette un domaine sur une plage, le milieu pour un domaine vide', () => {
    expect(echelle([0, 10], [100, 0])(5)).toBe(50);
    expect(echelle([3, 3], [0, 40])(3)).toBe(20);
  });

  it('écarte les valeurs négatives ou absurdes', () => {
    expect(valeurSure(-2)).toBe(0);
    expect(valeurSure(Number.POSITIVE_INFINITY)).toBe(0);
    expect(valeurSure(Number.NaN)).toBe(0);
    expect(valeurSure(4.5)).toBe(4.5);
  });

  it('écrit les graduations en euros ronds, ou au centime pour un pas fin', () => {
    expect(net(formaterEurosAxe(1500))).toBe('1 500 €');
    expect(net(formaterEurosAxe(2.5))).toBe('2,50 €');
  });

  it('raccourcit un texte trop long', () => {
    expect(tronquer('Rare', 200)).toBe('Rare');
    const court = tronquer('Rare Holo Secrète Arc-en-ciel', 80);
    expect(court.endsWith('…')).toBe(true);
    expect(largeurTexte(court)).toBeLessThanOrEqual(80);
  });
});

describe('geometrieCourbe', () => {
  const points = [
    { date: new Date(2027, 2, 1), valeur: 100 },
    { date: new Date(2027, 0, 4), valeur: 20 },
    { date: new Date(2027, 1, 1), valeur: 60 },
  ];

  it('trie les points et trace ligne et aire de gauche à droite', () => {
    const g = geometrieCourbe(points);
    expect(g.ligne).toMatch(/^M[\d.]+ [\d.]+ L[\d.]+ [\d.]+ L[\d.]+ [\d.]+$/);
    const xs = [...g.ligne.matchAll(/[ML]([\d.]+) /g)].map((m) => Number(m[1]));
    expect(xs[0]).toBe(g.gauche);
    expect(xs[2]).toBe(g.droite);
    expect(xs[1]).toBeGreaterThan(xs[0]);
    expect(g.aire.startsWith(g.ligne)).toBe(true);
    expect(g.aire.endsWith(`L${g.droite} ${g.base} L${g.gauche} ${g.base} Z`)).toBe(true);
  });

  it('marque le dernier point en date, à hauteur de sa valeur', () => {
    const g = geometrieCourbe(points);
    const sommet = g.graduations[g.graduations.length - 1];
    expect(sommet.valeur).toBe(100);
    expect(g.dernier).toEqual({ x: g.droite, y: sommet.y });
    expect(g.graduations[0]).toMatchObject({ valeur: 0, y: g.base });
  });

  it('écrit le mois au 1ᵉʳ de chaque mois', () => {
    const g = geometrieCourbe(points);
    expect(g.mois.map((m) => m.texte)).toEqual(['févr.', 'mars']);
  });

  it('éclaircit les mois sur un an', () => {
    const an = Array.from({ length: 52 }, (_, i) => ({
      date: new Date(2027, 0, 4 + 7 * i),
      valeur: i,
    }));
    const g = geometrieCourbe(an);
    expect(g.mois.length).toBeLessThanOrEqual(7);
    expect(g.mois[0].texte).toBe('févr.');
    for (let i = 1; i < g.mois.length; i++) {
      expect(g.mois[i].x - g.mois[i - 1].x).toBeGreaterThan(40);
    }
  });

  it('place un seul point au milieu, sans ligne, avec son mois', () => {
    const g = geometrieCourbe([{ date: new Date(2027, 4, 12), valeur: 8 }]);
    expect(g.ligne).toBe('');
    expect(g.aire).toBe('');
    expect(g.dernier?.x).toBeCloseTo((g.gauche + g.droite) / 2, 0);
    expect(g.mois.map((m) => m.texte)).toEqual(['mai']);
  });

  it('tient des valeurs nulles sur la ligne de base', () => {
    const g = geometrieCourbe([
      { date: new Date(2027, 0, 1), valeur: 0 },
      { date: new Date(2027, 0, 8), valeur: 0 },
    ]);
    expect(g.graduations.map((t) => t.valeur)).toEqual([0, 1]);
    expect(g.dernier?.y).toBe(g.base);
  });

  it('ne dessine rien sans point', () => {
    const g = geometrieCourbe([]);
    expect(g).toMatchObject({ ligne: '', aire: '', dernier: null, mois: [] });
  });
});

describe('geometrieBarresVerticales', () => {
  const barres = [
    { libelle: '< 1 €', valeur: 40 },
    { libelle: '1 à 5 €', valeur: 20 },
    { libelle: '5 à 20 €', valeur: 0 },
    { libelle: '≥ 20 €', valeur: 10, enAvant: true },
  ];

  it('partage la largeur et met la plus haute valeur en haut', () => {
    const g = geometrieBarresVerticales(barres, nombre, 400, 200);
    expect(g.barres.map((b) => b.centre)).toEqual([50, 150, 250, 350]);
    expect(g.barres[0].y + g.barres[0].hauteur).toBe(g.base);
    expect(g.barres[1].hauteur).toBeCloseTo(g.barres[0].hauteur / 2, 0);
    expect(g.barres[2].hauteur).toBe(0);
    expect(g.barres.map((b) => b.texteValeur)).toEqual(['40', '20', '0', '10']);
    expect(g.barres.map((b) => b.enAvant)).toEqual([false, false, false, true]);
  });

  it('garde des barres plates quand tout vaut 0', () => {
    const g = geometrieBarresVerticales([{ libelle: 'A', valeur: 0 }], nombre);
    expect(g.barres[0]).toMatchObject({ hauteur: 0, y: g.base });
  });
});

describe('geometrieBarresHorizontales', () => {
  const barres = [
    { libelle: 'Commune', valeur: 12.5, couleur: 'var(--rarete-commune)' },
    { libelle: 'Rare', valeur: 50 },
    { libelle: 'Ultra', valeur: 0.01 },
    { libelle: 'Secrète', valeur: 0 },
  ];

  it('aligne les barres après les libellés, valeur à droite', () => {
    const g = geometrieBarresHorizontales(barres, nombre, 400);
    expect(g.hauteur).toBe(4 * HAUTEUR_LIGNE);
    expect(g.barres[1].largeur).toBeGreaterThan(g.barres[0].largeur);
    expect(g.barres[1].xValeur).toBe(g.xBarres + g.barres[1].largeur + 6);
    expect(g.barres[1].xValeur + largeurTexte(g.barres[1].texteValeur)).toBeLessThanOrEqual(400);
    expect(g.barres.map((b) => b.milieu)).toEqual([18, 54, 90, 126]);
    expect(g.barres[0].couleur).toBe('var(--rarete-commune)');
    expect(g.barres[1].couleur).toBeNull();
  });

  it('montre une très petite valeur, pas une valeur nulle', () => {
    const g = geometrieBarresHorizontales(barres, nombre, 400);
    expect(g.barres[2].largeur).toBe(2);
    expect(g.barres[3].largeur).toBe(0);
  });

  it('raccourcit un libellé trop long', () => {
    const g = geometrieBarresHorizontales(
      [{ libelle: 'Une série au nom vraiment très très long', valeur: 3 }],
      nombre,
      300,
    );
    expect(g.barres[0].libelle.endsWith('…')).toBe(true);
    expect(g.xBarres).toBeLessThanOrEqual(300 * 0.4 + 10);
  });
});

describe('libellés accessibles', () => {
  it('résume la courbe : début, fin et plus haut', () => {
    const texte = libelleCourbe('Ton trésor', [
      { date: new Date(2027, 0, 4), valeur: 20 },
      { date: new Date(2027, 1, 1), valeur: 160 },
      { date: new Date(2027, 2, 1), valeur: 100 },
    ]);
    expect(net(texte)).toBe(
      'Ton trésor : de 20,00 € le 4 janvier 2027 à 100,00 € le 1 mars 2027, au plus haut 160,00 € le 1 février 2027',
    );
  });

  it('dit une seule valeur, ou l’absence de données', () => {
    expect(net(libelleCourbe('T', [{ date: new Date(2027, 4, 12), valeur: 8 }]))).toBe(
      'T : 8,00 € le 12 mai 2027',
    );
    expect(libelleCourbe('T', [])).toBe('T : pas encore de données');
  });

  it('énumère les barres et leurs valeurs', () => {
    expect(
      libelleBarres(
        'Exemplaires',
        [
          { libelle: '< 1 €', valeur: 1200 },
          { libelle: '≥ 20 €', valeur: 0 },
        ],
        (v) => net(formaterNombre(v)),
      ),
    ).toBe('Exemplaires : < 1 € 1 200, ≥ 20 € 0');
    expect(libelleBarres('E', [], nombre)).toBe('E : pas encore de données');
  });
});
