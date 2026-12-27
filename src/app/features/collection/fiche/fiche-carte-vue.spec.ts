import { CollectionCard } from '../../../data/cartes/collection-card.models';
import { regrouperParCarte } from '../collection-vue';
import {
  LIGNES_HISTORIQUE,
  badgePrix,
  courbePrix,
  ecartPrix,
  formaterDate,
  formaterDateLongue,
  historiqueFiche,
  historiquesParVersion,
  lienCardmarketEdition1,
  lirePrixSaisi,
  numeroImprime,
  prixVerifieAncien,
  prixFiche,
  prixVersion,
  rangPrix,
  saisieInitiale,
  tcgdexIdDeLUrl,
  texteRang,
  texteEcartPrix,
  texteRepriseCardmarket,
  texteSuppression,
  urlImageFiche,
  valeurFiche,
  versionsProposees,
} from './fiche-carte-vue';

const maintenant = new Date(2026, 11, 23, 10);

function carte(id: string, champs: Partial<CollectionCard> = {}): CollectionCard {
  return {
    id,
    tcgdexId: 'sv03.5-199',
    setId: 'sv03.5',
    localId: '199',
    name: 'Dracaufeu-ex',
    imageUrl: '',
    variant: 'holo',
    quantity: 1,
    addedAt: maintenant,
    estimatedPrice: null,
    priceHistory: [],
    ...champs,
  };
}

const estimation = (eur: number) => ({
  eur,
  source: 'cardmarket' as const,
  fetchedAt: new Date(2026, 11, 15),
});

/** Espaces insécables de `Intl` remplacées, pour lire les montants. */
const net = (texte: string | null) => texte?.replace(/\s/g, ' ') ?? null;

describe('dates de la fiche', () => {
  it('écrit le 1er du mois et omet l’année en cours', () => {
    expect(formaterDate(new Date(2026, 11, 1), maintenant)).toBe('1er décembre');
    expect(formaterDate(new Date(2026, 7, 15), maintenant)).toBe('15 août');
    expect(formaterDate(new Date(2025, 0, 2), maintenant)).toBe('2 janvier 2025');
  });

  it('écrit la date longue avec l’année', () => {
    expect(formaterDateLongue(new Date(2026, 11, 15))).toBe('15 décembre 2026');
  });
});

describe('prix de la fiche', () => {
  it('montre le prix vérifié en priorité', () => {
    const c = carte('a', {
      estimatedPrice: estimation(10),
      verifiedPrice: { eur: 12.5, verifiedAt: new Date(2026, 10, 3) },
    });
    const prix = prixFiche(c, maintenant);
    expect(net(prix.montant)).toBe('12,50 €');
    expect(prix.source).toBe('Prix vérifié le 3 novembre');
  });

  it('sinon l’estimation Cardmarket et sa date', () => {
    const prix = prixFiche(carte('a', { estimatedPrice: estimation(312.43) }), maintenant);
    expect(net(prix.montant)).toBe('312,43 €');
    expect(prix.source).toBe('Prix moyen sur Cardmarket, inchangé depuis le 15 décembre');
  });

  it('dit quand il n’y a pas de prix', () => {
    expect(prixFiche(carte('a'), maintenant).montant).toBeNull();
  });

  it('donne le prix unitaire d’une version sur sa ligne', () => {
    expect(net(prixVersion(carte('a', { estimatedPrice: estimation(2) })))).toBe('2,00 € l’une');
    expect(prixVersion(carte('a'))).toBe('Prix inconnu');
  });

  it('additionne toutes les versions quand il y a plusieurs exemplaires', () => {
    const [groupe] = regrouperParCarte([
      carte('a_normal', { variant: 'normal', quantity: 2, estimatedPrice: estimation(1.5) }),
      carte('a_reverse', { variant: 'reverse', estimatedPrice: estimation(4) }),
    ]);
    expect(valeurFiche(groupe, maintenant)).toEqual({
      montant: expect.stringContaining('7,00'),
      source: 'Pour tes 3 exemplaires',
    });
  });

  it('signale les versions sans prix dans la valeur totale', () => {
    const [groupe] = regrouperParCarte([
      carte('a_normal', { variant: 'normal', estimatedPrice: estimation(1) }),
      carte('a_first', { variant: 'firstEdition' }),
    ]);
    expect(valeurFiche(groupe, maintenant).source).toBe(
      'Pour tes 2 exemplaires, sans les versions au prix inconnu',
    );
    const [sansPrix] = regrouperParCarte([carte('b', { quantity: 2 })]);
    expect(valeurFiche(sansPrix, maintenant).montant).toBeNull();
  });

  it('garde le prix unitaire et sa source pour un seul exemplaire', () => {
    const [groupe] = regrouperParCarte([carte('a', { estimatedPrice: estimation(3) })]);
    expect(valeurFiche(groupe, maintenant).source).toContain('Prix moyen sur Cardmarket');
  });

  it('montre les derniers changements de prix, le plus récent d’abord', () => {
    const priceHistory = Array.from({ length: 8 }, (_, i) => ({
      eur: i + 1,
      date: new Date(2026, 10, i + 1),
    }));
    const lignes = historiqueFiche(carte('a', { priceHistory }), maintenant);
    expect(lignes).toHaveLength(LIGNES_HISTORIQUE);
    expect(lignes[0]).toEqual({ date: '8 novembre', montant: expect.stringContaining('8,00') });
    expect(lignes.at(-1)?.date).toBe('4 novembre');
  });
});

describe('rang de prix', () => {
  const lignes = [
    carte('a', { tcgdexId: 'a', estimatedPrice: estimation(50) }),
    carte('b', { tcgdexId: 'b', estimatedPrice: estimation(20) }),
    carte('c', { tcgdexId: 'c', estimatedPrice: estimation(20) }),
    carte('d', { tcgdexId: 'd' }),
    carte('e', {
      tcgdexId: 'e',
      estimatedPrice: estimation(5),
      verifiedPrice: { eur: 80, verifiedAt: maintenant },
    }),
    carte('b_reverse', { tcgdexId: 'b', variant: 'reverse', estimatedPrice: estimation(1) }),
  ];
  const cartes = regrouperParCarte(lignes);

  it('classe au prix affiché, ex aequo compris, sans compter les cartes sans prix', () => {
    expect(rangPrix(cartes[4], lignes)).toBe(1);
    expect(rangPrix(cartes[0], lignes)).toBe(2);
    expect(rangPrix(cartes[1], lignes)).toBe(3);
    expect(rangPrix(cartes[2], lignes)).toBe(3);
    expect(rangPrix(cartes[3], lignes)).toBeNull();
  });

  it('arrête de compter au plafond', () => {
    expect(rangPrix(cartes[2], lignes, 1)).toBe(2);
  });

  it('se dit en mots dans le top 10 seulement', () => {
    expect(texteRang(1)).toBe('la plus chère');
    expect(texteRang(3)).toBe('la 3e plus chère');
    expect(texteRang(11)).toBeNull();
    expect(texteRang(null)).toBeNull();
  });
});

describe('choix proposés', () => {
  const tcgdex = { normal: true, reverse: true, holo: false, firstEdition: false };

  it('propose les versions connues de TCGdex, déjà possédées comprises (ADR 0036)', () => {
    expect(versionsProposees(tcgdex)).toEqual(['normal', 'reverse']);
  });

  it('garde la version actuelle d’une ligne même si TCGdex ne la connaît pas', () => {
    expect(versionsProposees(tcgdex, 'holo')).toEqual(['normal', 'reverse', 'holo']);
    expect(versionsProposees(tcgdex, 'normal')).toEqual(['normal', 'reverse']);
  });

  it('propose toutes les versions sans TCGdex', () => {
    expect(versionsProposees(undefined)).toEqual(['normal', 'reverse', 'holo', 'firstEdition']);
  });
});

describe('courbe du prix (E9-09)', () => {
  it('reprend tout l’historique dans l’ordre du temps, prolongé jusqu’à maintenant', () => {
    const priceHistory = Array.from({ length: 8 }, (_, i) => ({
      eur: i + 1,
      date: new Date(2026, 10, 8 - i),
    }));
    const points = courbePrix(carte('a', { priceHistory }), maintenant);
    expect(points).toHaveLength(9);
    expect(points[0]).toEqual({ date: new Date(2026, 10, 1), valeur: 8 });
    expect(points[7]).toEqual({ date: new Date(2026, 10, 8), valeur: 1 });
    expect(points[8]).toEqual({ date: maintenant, valeur: 1 });
  });

  it('ne prolonge pas un relevé daté de maintenant', () => {
    const points = courbePrix(
      carte('a', { priceHistory: [{ eur: 2, date: maintenant }] }),
      maintenant,
    );
    expect(points).toEqual([{ date: maintenant, valeur: 2 }]);
  });
});

describe('historiques par version (ADR 0036)', () => {
  const point = (eur: number, jour: number) => ({ eur, date: new Date(2026, 11, jour) });

  it('montre une fois l’historique de chaque version, celui de sa ligne la plus ancienne', () => {
    const lignes = [
      carte('h2', { addedAt: new Date(2026, 11, 20), priceHistory: [point(9, 1)] }),
      carte('h1', {
        addedAt: new Date(2026, 11, 2),
        priceHistory: [point(10, 1), point(12, 10)],
      }),
      carte('n1', {
        variant: 'normal',
        priceHistory: [point(1, 1), point(2, 5)],
      }),
    ];
    const historiques = historiquesParVersion(lignes, maintenant);
    expect(historiques.map((h) => [h.variant, h.libelle, h.lignes.length])).toEqual([
      ['normal', 'Normale', 2],
      ['holo', 'Holo', 2],
    ]);
    expect(historiques[1].lignes[0].montant).toBe(
      historiqueFiche(lignes[1], maintenant)[0].montant,
    );
    expect(historiques[1].courbe.map((p) => p.valeur)).toEqual([10, 12, 12]);
  });

  it('ne montre pas un prix qui n’a jamais changé', () => {
    expect(
      historiquesParVersion([carte('h', { priceHistory: [point(3, 1)] })], maintenant),
    ).toEqual([]);
  });
});

describe('textes de confirmation', () => {
  it('rassure l’enfant avant de retirer une carte', () => {
    expect(
      texteSuppression({ name: 'Pikachu', quantity: 1, variant: 'normal' }, true),
    ).toMatchObject({
      titre: 'Retirer Pikachu ?',
      texte: expect.stringContaining('Elle disparaîtra de ta collection.'),
    });
    expect(
      texteSuppression({ name: 'Pikachu', quantity: 3, variant: 'normal' }, true).texte,
    ).toContain('Tes 3 exemplaires disparaîtront');
  });

  it('nomme la version quand la carte en a d’autres', () => {
    expect(
      texteSuppression({ name: 'Pikachu', quantity: 1, variant: 'reverse' }, false).titre,
    ).toBe('Retirer Pikachu en Reverse ?');
  });
});

describe('image de la fiche', () => {
  it('prend la grande image TCGdex', () => {
    const base = 'https://assets.tcgdex.net/fr/sv/sv03.5/199';
    expect(urlImageFiche(base)).toBe(`${base}/high.webp`);
    expect(urlImageFiche(`${base}/low.png`)).toBe(`${base}/high.png`);
    expect(urlImageFiche('')).toBeNull();
  });
});

describe('tcgdexId de l’URL', () => {
  it('reconnaît un ancien lien vers une version', () => {
    expect(tcgdexIdDeLUrl('sv03.5-199_reverse')).toBe('sv03.5-199');
    expect(tcgdexIdDeLUrl('base1-4_firstEdition')).toBe('base1-4');
  });

  it('garde un tcgdexId tel quel', () => {
    expect(tcgdexIdDeLUrl('sv03.5-199')).toBe('sv03.5-199');
    expect(tcgdexIdDeLUrl('_holo')).toBe('_holo');
  });
});

describe('numéro imprimé', () => {
  it('ajoute le nombre officiel de cartes à un numéro en chiffres', () => {
    expect(numeroImprime('199', 165)).toBe('n° 199/165');
    expect(numeroImprime('TG05', 30)).toBe('n° TG05');
    expect(numeroImprime('58', undefined)).toBe('n° 58');
  });
});

describe('saisie du prix vérifié (E8-04)', () => {
  it('lit un prix tapé avec virgule, point, espaces ou « € », arrondi au centime', () => {
    expect(lirePrixSaisi('12', 1000)).toBe(12);
    expect(lirePrixSaisi(' 12,5 ', 1000)).toBe(12.5);
    expect(lirePrixSaisi('12.50 €', 1000)).toBe(12.5);
    expect(lirePrixSaisi('0,07', 1000)).toBe(0.07);
    expect(lirePrixSaisi('1 250', 10_000)).toBe(1250);
    expect(lirePrixSaisi('1\u202f250,99\u00a0€', 10_000)).toBe(1250.99);
    expect(lirePrixSaisi('1000', 1000)).toBe(1000);
  });

  it('refuse ce qui n’est pas un prix positif d’au plus deux décimales sous le plafond', () => {
    for (const texte of [
      '',
      '   ',
      '0',
      '0,00',
      '-3',
      '12,345',
      '1,2,3',
      'abc',
      '12a',
      ',5',
      '1001',
    ]) {
      expect(lirePrixSaisi(texte, 1000), texte).toBeNull();
    }
  });

  it('part du prix vérifié de la ligne, sinon d’une saisie vide', () => {
    expect(
      saisieInitiale(carte('a', { verifiedPrice: { eur: 12.5, verifiedAt: maintenant } })),
    ).toBe('12,50');
    expect(saisieInitiale(carte('a'))).toBe('');
  });

  it('montre le prix Cardmarket repris, ou qu’il est inconnu', () => {
    expect(texteRepriseCardmarket(carte('a', { estimatedPrice: estimation(0.11) }))).toMatch(
      /^Reprendre le prix de Cardmarket \(0,11\s€\)$/,
    );
    expect(texteRepriseCardmarket(carte('a'))).toBe('Reprendre le prix de Cardmarket (inconnu)');
  });
});

describe('prixVerifieAncien (E8-06)', () => {
  const j = (a: number, m: number, d: number, h = 12) => new Date(a, m - 1, d, h);

  it('devient ancien le lendemain des 3 mois de calendrier', () => {
    expect(prixVerifieAncien(j(2026, 3, 10), j(2026, 6, 10, 23))).toBe(false);
    expect(prixVerifieAncien(j(2026, 3, 10), j(2026, 6, 11, 0))).toBe(true);
  });

  it('prend le dernier jour du mois quand le jour n’existe pas', () => {
    expect(prixVerifieAncien(j(2026, 11, 30), j(2027, 2, 28))).toBe(false);
    expect(prixVerifieAncien(j(2026, 11, 30), j(2027, 3, 1))).toBe(true);
    expect(prixVerifieAncien(j(2027, 11, 30), j(2028, 2, 29))).toBe(false);
  });

  it('passe d’une année à l’autre', () => {
    expect(prixVerifieAncien(j(2026, 12, 15), j(2027, 3, 15))).toBe(false);
    expect(prixVerifieAncien(j(2026, 12, 15), j(2027, 3, 16))).toBe(true);
  });
});

describe('badgePrix (E8-06)', () => {
  it('donne la date du prix vérifié dans la bulle', () => {
    expect(
      badgePrix({ eur: 4, verifiedAt: new Date(2026, 11, 1) }, new Date(2026, 11, 26)),
    ).toEqual({
      ancien: false,
      bulle: 'Prix vérifié le 1er décembre 2026.',
    });
  });

  it('conseille de revoir un prix vérifié ancien', () => {
    expect(badgePrix({ eur: 4, verifiedAt: new Date(2026, 7, 3) }, new Date(2026, 11, 26))).toEqual(
      {
        ancien: true,
        bulle: 'Prix vérifié le 3 août 2026. Il a plus de 3 mois : regarde s’il a changé.',
      },
    );
  });
});

describe('ecartPrix (E8-07)', () => {
  const prix = (estime: number | null, verifie: number | null) => ({
    variant: 'holo' as const,
    estimatedPrice:
      estime === null
        ? null
        : { eur: estime, source: 'cardmarket' as const, fetchedAt: new Date(2026, 11, 1) },
    verifiedPrice:
      verifie === null ? undefined : { eur: verifie, verifiedAt: new Date(2026, 11, 1) },
  });

  it('alerte quand l’estimation dépasse de 50 % et de 2 € le prix vérifié', () => {
    expect(ecartPrix(prix(16, 10))).toEqual({ sens: 'plus', estimation: 16, verifie: 10 });
    expect(ecartPrix(prix(15, 10))).toEqual({ sens: 'plus', estimation: 15, verifie: 10 });
    expect(ecartPrix(prix(14.99, 10))).toBeNull();
  });

  it('alerte aussi quand l’estimation est bien en dessous', () => {
    expect(ecartPrix(prix(4, 10))).toEqual({ sens: 'moins', estimation: 4, verifie: 10 });
    expect(ecartPrix(prix(5.01, 10))).toBeNull();
  });

  it('ignore un écart de moins de 2 €, même énorme en pourcentage', () => {
    expect(ecartPrix(prix(1.2, 0.5))).toBeNull();
    expect(ecartPrix(prix(2.5, 0.5))).toEqual({ sens: 'plus', estimation: 2.5, verifie: 0.5 });
  });

  it('ne dit rien sans estimation ou sans prix vérifié', () => {
    expect(ecartPrix(prix(null, 10))).toBeNull();
    expect(ecartPrix(prix(16, null))).toBeNull();
  });

  it('rédige le message de la ligne', () => {
    expect(
      texteEcartPrix('Holo (Quasi neuve)', { sens: 'plus', estimation: 16, verifie: 10 }).replace(
        /\s/g,
        ' ',
      ),
    ).toBe(
      'Holo (Quasi neuve) : Cardmarket l’estime à 16,00 €, bien plus que ton prix (10,00 €). Regarde s’il a changé.',
    );
  });
});

describe('Édition 1 (ADR 0053)', () => {
  const edition1 = carte('a', { variant: 'firstEdition', estimatedPrice: estimation(124.11) });
  const verifiee = {
    ...edition1,
    verifiedPrice: { eur: 40, verifiedAt: new Date(2026, 11, 20) },
  };

  it('affiche son estimation comme approximative', () => {
    expect(net(prixFiche(edition1, maintenant).montant)).toBe('≈ 124,11 €');
    expect(prixFiche(edition1, maintenant).source).toContain('approximatif');
    expect(net(prixVersion(edition1))).toBe('≈ 124,11 € l’une');
    const [groupe] = regrouperParCarte([edition1, carte('b', { estimatedPrice: estimation(10) })]);
    expect(net(valeurFiche(groupe, maintenant).montant)).toBe('≈ 134,11 €');
    expect(groupe.prixMaxApproximatif).toBe(true);
  });

  it('n’est plus approximative avec un prix vérifié, et n’alerte pas sur l’écart', () => {
    expect(net(prixVersion(verifiee))).toBe('40,00 € l’une');
    expect(regrouperParCarte([verifiee])[0].prixMaxApproximatif).toBe(false);
    expect(ecartPrix(verifiee)).toBeNull();
    expect(net(texteRepriseCardmarket(verifiee))).toBe(
      'Reprendre le prix approximatif (≈ 124,11 €)',
    );
  });

  it('ouvre les exemplaires français en Édition 1 sur Cardmarket', () => {
    expect(lienCardmarketEdition1(273800)).toBe(
      'https://www.cardmarket.com/fr/Pokemon/Products?idProduct=273800&language=2&isFirstEd=Y',
    );
    expect(lienCardmarketEdition1(undefined)).toBeNull();
  });
});
