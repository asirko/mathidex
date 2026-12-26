import { CollectionCard } from '../../data/cartes/collection-card.models';
import {
  CRITERES_TRI,
  CritereTri,
  SENS_DU_CRITERE,
  SensTri,
  TRI_PAR_DEFAUT,
  Tri,
  compter,
  libelleTri,
  filtrer,
  formaterEuros,
  normaliserRecherche,
  prixAffiche,
  rangsParNom,
  regrouperParCarte,
  resumer,
  trier,
  urlVignette,
} from './collection-vue';

function carte(partiel: Partial<CollectionCard> & { id: string }): CollectionCard {
  return {
    tcgdexId: partiel.id,
    setId: 'sv03.5',
    localId: '001',
    name: 'Bulbizarre',
    imageUrl: 'https://assets.tcgdex.net/fr/sv/sv03.5/001',
    variant: 'normal',
    quantity: 1,
    addedAt: new Date('2026-12-01'),
    estimatedPrice: null,
    priceHistory: [],
    ...partiel,
  };
}

const estime = (eur: number) => ({ eur, source: 'cardmarket' as const, fetchedAt: new Date() });
const verifie = (eur: number) => ({ eur, verifiedAt: new Date() });
const ids = (cartes: { id: string }[]) => cartes.map((c) => c.id);
/** Une carte par groupe : chaque `id` de test est aussi le `tcgdexId`. */
const groupes = (cartes: CollectionCard[]) => regrouperParCarte(cartes);

describe('prixAffiche', () => {
  it('prend le prix vérifié avant le prix estimé', () => {
    expect(prixAffiche(carte({ id: 'a', estimatedPrice: estime(3), verifiedPrice: verifie(5) }))).toBe(5);
  });

  it('prend le prix estimé sans prix vérifié', () => {
    expect(prixAffiche(carte({ id: 'a', estimatedPrice: estime(3) }))).toBe(3);
  });

  it('garde un prix vérifié à 0 €', () => {
    expect(prixAffiche(carte({ id: 'a', estimatedPrice: estime(3), verifiedPrice: verifie(0) }))).toBe(0);
  });

  it('vaut null sans aucun prix', () => {
    expect(prixAffiche(carte({ id: 'a' }))).toBeNull();
  });
});

describe('formaterEuros', () => {
  it('écrit le montant à la française', () => {
    expect(formaterEuros(1234.5).replace(/\s/g, ' ')).toBe('1 234,50 €');
  });
});

describe('compter', () => {
  it('accorde le mot au nombre', () => {
    expect(compter(0, 'carte')).toBe('0 carte');
    expect(compter(1, 'carte')).toBe('1 carte');
    expect(compter(2, 'carte différente', 'cartes différentes')).toBe('2 cartes différentes');
  });
});

describe('resumer', () => {
  it('additionne prix × quantité, au centime près', () => {
    const resume = resumer([
      carte({ id: 'a', estimatedPrice: estime(0.1), quantity: 3 }),
      carte({ id: 'b', estimatedPrice: estime(0.2), verifiedPrice: verifie(12.5) }),
      carte({ id: 'c', quantity: 2 }),
    ]);
    expect(resume).toEqual({ totalEur: 12.8, differentes: 3, exemplaires: 6, sansPrix: 1 });
  });

  it('compte une seule carte différente pour plusieurs versions', () => {
    const resume = resumer([
      carte({ id: 'a_normal', tcgdexId: 'a', estimatedPrice: estime(1), quantity: 2 }),
      carte({ id: 'a_reverse', tcgdexId: 'a', variant: 'reverse' }),
    ]);
    expect(resume).toEqual({ totalEur: 2, differentes: 1, exemplaires: 3, sansPrix: 1 });
  });

  it('vaut zéro pour une collection vide', () => {
    expect(resumer([])).toEqual({ totalEur: 0, differentes: 0, exemplaires: 0, sansPrix: 0 });
  });
});

describe('normaliserRecherche', () => {
  it('retire accents, majuscules et espaces en trop', () => {
    expect(normaliserRecherche('  Méga-DRACAUFEU   X ')).toBe('mega-dracaufeu x');
  });
});

describe('regrouperParCarte', () => {
  const cartes = [
    carte({ id: 'a_reverse', tcgdexId: 'a', variant: 'reverse', estimatedPrice: estime(5), addedAt: new Date('2026-12-10'), imageUrl: '' }),
    carte({ id: 'b_normal', tcgdexId: 'b', name: 'Pikachu' }),
    carte({ id: 'a_normal', tcgdexId: 'a', quantity: 2, estimatedPrice: estime(1), addedAt: new Date('2026-12-02') }),
  ];

  it('regroupe les versions d’une carte, dans l’ordre des variantes', () => {
    const [a, b] = regrouperParCarte(cartes);
    expect(a.id).toBe('a');
    expect(ids(a.versions)).toEqual(['a_normal', 'a_reverse']);
    expect(a.quantite).toBe(3);
    expect(b.id).toBe('b');
    expect(ids(b.versions)).toEqual(['b_normal']);
  });

  it('retient le prix de la version la plus chère et les dates extrêmes', () => {
    const [a, b] = regrouperParCarte(cartes);
    expect(a.prixMax).toBe(5);
    expect(a.dernierAjout).toEqual(new Date('2026-12-10'));
    expect(a.premierAjout).toEqual(new Date('2026-12-02'));
    expect(b.prixMax).toBeNull();
  });

  it('prend l’image d’une version qui en a une', () => {
    expect(regrouperParCarte(cartes)[0].imageUrl).toBe('https://assets.tcgdex.net/fr/sv/sv03.5/001');
  });
});

describe('filtrer', () => {
  const cartes = groupes([
    carte({ id: 'dracaufeu', name: 'Dracaufeu-ex', localId: '199' }),
    carte({ id: 'mega', name: 'Méga-Dracaufeu X-ex', localId: '013' }),
    carte({ id: 'pika', name: 'Pikachu', localId: '025' }),
    carte({ id: 'tg', name: 'Évoli', localId: 'TG05' }),
  ]);

  it('renvoie tout pour une recherche vide', () => {
    expect(ids(filtrer(cartes, '   '))).toEqual(['dracaufeu', 'mega', 'pika', 'tg']);
  });

  it('cherche dans le nom, sans accents ni majuscules', () => {
    expect(ids(filtrer(cartes, 'DRACAU'))).toEqual(['dracaufeu', 'mega']);
    expect(ids(filtrer(cartes, 'evoli'))).toEqual(['tg']);
  });

  it('demande que chaque mot corresponde', () => {
    expect(ids(filtrer(cartes, 'dracaufeu mega'))).toEqual(['mega']);
  });

  it('trouve une carte par son numéro, avec ou sans zéros', () => {
    expect(ids(filtrer(cartes, '25'))).toEqual(['pika']);
    expect(ids(filtrer(cartes, '025/165'))).toEqual(['pika']);
    expect(ids(filtrer(cartes, 'tg05'))).toEqual(['tg']);
  });

  it('ne prend pas un bout de numéro pour le numéro', () => {
    expect(ids(filtrer(cartes, '99'))).toEqual([]);
  });

  it('ne modifie pas la liste reçue', () => {
    const copie = [...cartes];
    filtrer(cartes, 'pika');
    expect(cartes).toEqual(copie);
  });
});

describe('trier', () => {
  const cartes = groupes([
    carte({ id: 'sans-prix', name: 'Abo', addedAt: new Date('2026-12-03') }),
    carte({ id: 'chere', name: 'Dracaufeu', estimatedPrice: estime(40), addedAt: new Date('2026-11-01'), quantity: 3 }),
    carte({ id: 'verifiee', name: 'Mew', estimatedPrice: estime(1), verifiedPrice: verifie(60), addedAt: new Date('2026-12-02') }),
    carte({ id: 'egale', name: 'Carapuce', estimatedPrice: estime(40), addedAt: new Date('2026-10-01') }),
    carte({ id: 'eclair', name: 'électhor', estimatedPrice: estime(2), addedAt: new Date('2026-12-01'), quantity: 2 }),
  ]);
  const tri = (critere: CritereTri, sens: SensTri): Tri => ({ critere, sens });

  it('les plus chères : prix affiché décroissant, sans prix à la fin, puis par nom', () => {
    expect(ids(trier(cartes, tri('prix', 'desc')))).toEqual(['verifiee', 'egale', 'chere', 'eclair', 'sans-prix']);
  });

  it('les moins chères : prix croissant, les cartes sans prix toujours à la fin', () => {
    expect(ids(trier(cartes, tri('prix', 'asc')))).toEqual(['eclair', 'egale', 'chere', 'verifiee', 'sans-prix']);
  });

  it('les plus récentes, puis les plus anciennes : date d’ajout', () => {
    expect(ids(trier(cartes, tri('recent', 'desc')))).toEqual(['sans-prix', 'verifiee', 'eclair', 'chere', 'egale']);
    expect(ids(trier(cartes, tri('recent', 'asc')))).toEqual(['egale', 'chere', 'eclair', 'verifiee', 'sans-prix']);
  });

  it('de A à Z : ordre français, sans tenir compte des accents ni des majuscules', () => {
    expect(ids(trier(cartes, tri('nom', 'asc')))).toEqual(['sans-prix', 'egale', 'chere', 'eclair', 'verifiee']);
  });

  it('de Z à A : l’ordre inverse', () => {
    expect(ids(trier(cartes, tri('nom', 'desc')))).toEqual(['verifiee', 'eclair', 'chere', 'egale', 'sans-prix']);
  });

  it('par quantité, toutes versions comprises, puis par nom de A à Z', () => {
    expect(ids(trier(cartes, tri('quantite', 'desc')))).toEqual(['chere', 'eclair', 'sans-prix', 'egale', 'verifiee']);
    expect(ids(trier(cartes, tri('quantite', 'asc')))).toEqual(['sans-prix', 'egale', 'verifiee', 'eclair', 'chere']);
    const versions = groupes([
      carte({ id: 'x_normal', tcgdexId: 'x', name: 'Abra', quantity: 2 }),
      carte({ id: 'x_reverse', tcgdexId: 'x', name: 'Abra', variant: 'reverse', quantity: 2 }),
      carte({ id: 'y', name: 'Zarbi', quantity: 3 }),
    ]);
    expect(ids(trier(versions, tri('quantite', 'desc')))).toEqual(['x', 'y']);
  });

  it('à nom égal, par numéro dans l’ordre naturel', () => {
    const memeNom = groupes([
      carte({ id: 'n10', name: 'Pikachu', localId: '10' }),
      carte({ id: 'n9', name: 'Pikachu', localId: '9' }),
    ]);
    expect(ids(trier(memeNom, tri('nom', 'asc')))).toEqual(['n9', 'n10']);
  });

  it('classe une carte au prix de sa version la plus chère', () => {
    const versions = groupes([
      carte({ id: 'x_normal', tcgdexId: 'x', name: 'Abra', estimatedPrice: estime(1) }),
      carte({ id: 'x_reverse', tcgdexId: 'x', name: 'Abra', variant: 'reverse', estimatedPrice: estime(9) }),
      carte({ id: 'y', name: 'Zarbi', estimatedPrice: estime(5) }),
    ]);
    expect(ids(trier(versions, TRI_PAR_DEFAUT))).toEqual(['x', 'y']);
  });

  it('départage avec les rangs par nom reçus, calculés sur toute la liste', () => {
    const rangs = rangsParNom(cartes);
    expect([...rangs.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => id)).toEqual([
      'sans-prix',
      'egale',
      'chere',
      'eclair',
      'verifiee',
    ]);
    const partie = cartes.filter((c) => c.id !== 'sans-prix');
    expect(ids(trier(partie, { critere: 'prix', sens: 'desc' }, rangs))).toEqual(['verifiee', 'egale', 'chere', 'eclair']);
    expect(ids(trier(partie, { critere: 'nom', sens: 'desc' }, rangs))).toEqual(['verifiee', 'eclair', 'chere', 'egale']);
  });

  it('ne modifie pas la liste reçue', () => {
    const copie = [...cartes];
    trier(cartes, tri('prix', 'asc'));
    expect(cartes).toEqual(copie);
  });
});

describe('libelleTri', () => {
  it('dit le sens avec des mots propres au critère', () => {
    expect(libelleTri(TRI_PAR_DEFAUT)).toBe('Les plus chères');
    expect(libelleTri({ critere: 'nom', sens: 'desc' })).toBe('De Z à A');
    expect(libelleTri({ critere: 'quantite', sens: 'asc' })).toBe('Les moins nombreuses');
  });

  it('propose chaque critère dans ses deux sens, le plus courant d’abord', () => {
    for (const critere of CRITERES_TRI) {
      expect([...SENS_DU_CRITERE[critere]].sort()).toEqual(['asc', 'desc']);
    }
    expect(SENS_DU_CRITERE.nom[0]).toBe('asc');
    expect(SENS_DU_CRITERE.prix[0]).toBe('desc');
  });
});

describe('urlVignette', () => {
  const base = 'https://assets.tcgdex.net/fr/sv/sv03.5/199';

  it('complète une URL de base TCGdex en petite image', () => {
    expect(urlVignette(base)).toBe(`${base}/low.webp`);
    expect(urlVignette(`${base}/`)).toBe(`${base}/low.webp`);
  });

  it('prend la petite taille d’une URL complète TCGdex', () => {
    expect(urlVignette(`${base}/high.png`)).toBe(`${base}/low.png`);
    expect(urlVignette(`${base}/low.webp`)).toBe(`${base}/low.webp`);
  });

  it('garde une autre image telle quelle', () => {
    expect(urlVignette('https://exemple.test/carte.jpg')).toBe('https://exemple.test/carte.jpg');
  });

  it('vaut null sans image', () => {
    expect(urlVignette('  ')).toBeNull();
  });
});
