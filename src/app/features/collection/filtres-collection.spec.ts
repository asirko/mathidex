import { CollectionCard, DetailsCarte, Variant } from '../../data/cartes/collection-card.models';
import { regrouperParCarte } from './collection-vue';
import {
  AUCUN_FILTRE,
  appliquerFiltres,
  aucunFiltreDeVersion,
  basculer,
  cartesSansDetails,
  cransDeLaPlage,
  cransPrix,
  eurosCourts,
  filtrerCartes,
  filtresActifs,
  libellePlagePrix,
  nombreDoubles,
  nombreFiltresActifs,
  chercherOptions,
  optionsFiltres,
  plageDesCrans,
  retirerFiltre,
} from './filtres-collection';

function carte(
  id: string,
  variant: Variant,
  details: DetailsCarte | null,
  nom = id,
): CollectionCard {
  return {
    id: `${id}_${variant}`,
    tcgdexId: id,
    setId: id.split('-')[0],
    localId: '1',
    name: nom,
    imageUrl: '',
    variant,
    quantity: 1,
    addedAt: new Date('2026-12-20'),
    estimatedPrice: null,
    priceHistory: [],
    ...(details && { details }),
  };
}

const pokemon = (rarity: string | null, ...types: string[]): DetailsCarte => ({
  category: 'Pokémon',
  rarity,
  types,
});

const SALAMECHE = carte('sv01-1', 'normal', pokemon('Commune', 'Feu'));
const SALAMECHE_REVERSE = carte('sv01-1', 'reverse', pokemon('Commune', 'Feu'));
const CARAPUCE = carte('sv01-2', 'holo', pokemon('Rare', 'Eau'));
const DRACAUFEU = carte('sv01-3', 'normal', pokemon('Illustration rare', 'Feu', 'Dragon'));
const DRESSEUR = carte('sv01-4', 'normal', {
  category: 'Dresseur',
  rarity: 'Peu Commune',
  types: [],
});
const ANCIENNE = carte('base1-5', 'firstEdition', null);

const TOUTES = [SALAMECHE, SALAMECHE_REVERSE, CARAPUCE, DRACAUFEU, DRESSEUR, ANCIENNE];

describe('chercherOptions', () => {
  const options = [
    { valeur: 'sv03.5', libelle: '151', nombre: 3 },
    { valeur: 'sv08', libelle: 'Étincelles Déferlantes', nombre: 2 },
    { valeur: 'swsh1', libelle: 'Épée et Bouclier', nombre: 1 },
  ];
  const trouver = (texte: string) => chercherOptions(options, texte).map((o) => o.valeur);

  it('cherche dans le nom et le code, sans accents ni majuscules, mots dans le désordre', () => {
    expect(trouver('  ')).toEqual(['sv03.5', 'sv08', 'swsh1']);
    expect(trouver('ETIN')).toEqual(['sv08']);
    expect(trouver('bouclier epee')).toEqual(['swsh1']);
    expect(trouver('sv0')).toEqual(['sv03.5', 'sv08']);
    expect(trouver('zzz')).toEqual([]);
  });
});

describe('optionsFiltres', () => {
  it('propose les valeurs présentes dans la collection, avec leur nombre de cartes', () => {
    const options = optionsFiltres(TOUTES);
    // Salamèche, en Normale et en Reverse, ne compte qu'une fois pour le Feu (ADR 0032).
    expect(options.types).toEqual([
      { valeur: 'Feu', libelle: 'Feu', nombre: 2 },
      { valeur: 'Eau', libelle: 'Eau', nombre: 1 },
      { valeur: 'Dragon', libelle: 'Dragon', nombre: 1 },
    ]);
    expect(options.variantes.map((o) => [o.libelle, o.nombre])).toEqual([
      ['Normale', 3],
      ['Reverse', 1],
      ['Holo', 1],
      ['Édition 1', 1],
    ]);
    expect(options.raretes.map((o) => o.valeur)).toEqual([
      'Commune',
      'Peu Commune',
      'Rare',
      'Illustration rare',
    ]);
  });

  it('range une rareté ou un type inconnu après les autres, par ordre alphabétique', () => {
    const options = optionsFiltres([
      carte('a', 'normal', pokemon('Zénith rare', 'Lumière')),
      carte('b', 'normal', pokemon('Arc rare', 'Ombre')),
      carte('c', 'normal', pokemon('Rare', 'Psy')),
    ]);
    expect(options.raretes.map((o) => o.valeur)).toEqual(['Rare', 'Arc rare', 'Zénith rare']);
    expect(options.types.map((o) => o.valeur)).toEqual(['Psy', 'Lumière', 'Ombre']);
  });

  it('ne propose rien de vide : une collection sans détails n’a ni type ni rareté', () => {
    const options = optionsFiltres([ANCIENNE]);
    expect(options.types).toEqual([]);
    expect(options.raretes).toEqual([]);
    expect(options.variantes.map((o) => o.valeur)).toEqual(['firstEdition']);
  });

  it('garde une valeur choisie même si plus aucune carte ne l’a, pour pouvoir l’enlever', () => {
    const options = optionsFiltres([SALAMECHE], {
      ...AUCUN_FILTRE,
      types: ['Eau'],
      variantes: ['holo'],
      raretes: ['Rare'],
    });
    expect(options.types).toContainEqual({ valeur: 'Eau', libelle: 'Eau', nombre: 0 });
    expect(options.variantes.map((o) => o.valeur)).toEqual(['normal', 'holo']);
    expect(options.raretes).toContainEqual({ valeur: 'Rare', libelle: 'Rare', nombre: 0 });
  });
});

describe('appliquerFiltres', () => {
  it('ne filtre rien sans filtre choisi', () => {
    expect(appliquerFiltres(TOUTES, AUCUN_FILTRE)).toEqual(TOUTES);
  });

  it('sait quand aucun filtre ne porte sur les versions (en double et prix n’y sont pas)', () => {
    const sansVersion = { ...AUCUN_FILTRE, doubles: true, prix: { min: 1, max: null } };
    expect(aucunFiltreDeVersion(sansVersion)).toBe(true);
    expect(appliquerFiltres(TOUTES, sansVersion)).toEqual(TOUTES);
    expect(aucunFiltreDeVersion({ ...AUCUN_FILTRE, extensions: ['sv03.5'] })).toBe(false);
    expect(aucunFiltreDeVersion({ ...AUCUN_FILTRE, variantes: ['reverse'] })).toBe(false);
  });

  it('garde les cartes qui ont l’un des types choisis (Feu ou Eau)', () => {
    expect(appliquerFiltres(TOUTES, { ...AUCUN_FILTRE, types: ['Feu', 'Eau'] })).toEqual([
      SALAMECHE,
      SALAMECHE_REVERSE,
      CARAPUCE,
      DRACAUFEU,
    ]);
  });

  it('trouve une carte à deux types par l’un ou l’autre', () => {
    expect(appliquerFiltres(TOUTES, { ...AUCUN_FILTRE, types: ['Dragon'] })).toEqual([DRACAUFEU]);
  });

  it('combine les filtres entre eux (Feu et Reverse)', () => {
    expect(
      appliquerFiltres(TOUTES, { ...AUCUN_FILTRE, types: ['Feu'], variantes: ['reverse'] }),
    ).toEqual([SALAMECHE_REVERSE]);
  });

  it('filtre par rareté', () => {
    expect(appliquerFiltres(TOUTES, { ...AUCUN_FILTRE, raretes: ['Rare', 'Peu Commune'] })).toEqual(
      [CARAPUCE, DRESSEUR],
    );
  });

  it('écarte une carte sans détails d’un filtre par type ou par rareté, pas par variante', () => {
    expect(appliquerFiltres([ANCIENNE], { ...AUCUN_FILTRE, types: ['Feu'] })).toEqual([]);
    expect(appliquerFiltres([ANCIENNE], { ...AUCUN_FILTRE, raretes: ['Commune'] })).toEqual([]);
    expect(appliquerFiltres([ANCIENNE], { ...AUCUN_FILTRE, variantes: ['firstEdition'] })).toEqual([
      ANCIENNE,
    ]);
  });

  it('ne modifie pas la liste reçue', () => {
    const liste = [...TOUTES];
    appliquerFiltres(liste, { ...AUCUN_FILTRE, types: ['Eau'] });
    expect(liste).toEqual(TOUTES);
  });
});

describe('outils des filtres', () => {
  it('compte les valeurs choisies, tous filtres confondus', () => {
    expect(nombreFiltresActifs(AUCUN_FILTRE)).toBe(0);
    expect(
      nombreFiltresActifs({
        ...AUCUN_FILTRE,
        types: ['Feu', 'Eau'],
        variantes: ['holo'],
        extensions: ['sv01'],
        doubles: true,
        prix: { min: 1, max: null },
      }),
    ).toBe(6);
  });

  it('ajoute ou enlève une valeur', () => {
    expect(basculer(['Feu'], 'Eau')).toEqual(['Feu', 'Eau']);
    expect(basculer(['Feu', 'Eau'], 'Feu')).toEqual(['Eau']);
  });

  it('compte les cartes pas encore complétées', () => {
    expect(cartesSansDetails(TOUTES)).toBe(1);
  });
});

describe('filtre par extension', () => {
  const connues = [
    { id: 'base1', name: 'Set de Base' },
    { id: 'sv01', name: 'Écarlate et Violet' },
  ];
  const AUTRE = { ...carte('xy1-1', 'normal', null), setId: 'xy1' };

  it('propose les extensions de la collection, dans l’ordre de TCGdex, avec leur nom', () => {
    const options = optionsFiltres([...TOUTES, AUTRE], AUCUN_FILTRE, connues);
    expect(options.extensions).toEqual([
      { valeur: 'base1', libelle: 'Set de Base', nombre: 1 },
      // Salamèche en deux versions ne compte qu'une fois.
      { valeur: 'sv01', libelle: 'Écarlate et Violet', nombre: 4 },
      // Inconnue de la liste (TCGdex hors ligne) : après, sous son identifiant.
      { valeur: 'xy1', libelle: 'xy1', nombre: 1 },
    ]);
  });

  it('garde les versions des extensions choisies', () => {
    expect(appliquerFiltres(TOUTES, { ...AUCUN_FILTRE, extensions: ['base1'] })).toEqual([
      ANCIENNE,
    ]);
  });
});

describe('filtrerCartes : en double et plage de prix', () => {
  const prix = (eur: number) => ({ eur, source: 'cardmarket' as const, fetchedAt: new Date() });
  const groupes = regrouperParCarte([
    { ...SALAMECHE, estimatedPrice: prix(0.2) },
    { ...SALAMECHE_REVERSE, estimatedPrice: prix(0.8) },
    { ...CARAPUCE, quantity: 3, estimatedPrice: prix(5) },
    { ...DRACAUFEU, estimatedPrice: prix(40) },
    DRESSEUR,
  ]);
  const ids = (liste: { id: string }[]) => liste.map((c) => c.id);

  it('en double : deux exemplaires ou plus, toutes versions comprises', () => {
    expect(ids(filtrerCartes(groupes, { ...AUCUN_FILTRE, doubles: true }))).toEqual([
      'sv01-1',
      'sv01-2',
    ]);
    expect(nombreDoubles(groupes)).toBe(2);
  });

  it('plage de prix : prix de la version la plus chère, bornes comprises, sans les cartes sans prix', () => {
    const entre = (min: number | null, max: number | null) =>
      ids(filtrerCartes(groupes, { ...AUCUN_FILTRE, prix: { min, max } }));
    expect(entre(0.5, 5)).toEqual(['sv01-1', 'sv01-2']);
    expect(entre(10, null)).toEqual(['sv01-3']);
    expect(entre(null, 1)).toEqual(['sv01-1']);
    expect(entre(null, null)).toEqual(['sv01-1', 'sv01-2', 'sv01-3']);
  });

  it('ne filtre rien sans filtre', () => {
    expect(filtrerCartes(groupes, AUCUN_FILTRE)).toEqual(groupes);
  });
});

describe('crans du curseur de prix', () => {
  it('va de 0 € au premier cran qui couvre la carte la plus chère', () => {
    expect(cransPrix(300)).toEqual([0, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500]);
    expect(cransPrix(20)).toEqual([0, 0.5, 1, 2, 5, 10, 20]);
    expect(cransPrix(0.1)).toEqual([0, 0.5]);
    expect(cransPrix(null)).toEqual([]);
  });

  it('traduit les crans en plage, sans borne aux deux bouts', () => {
    const crans = cransPrix(300);
    expect(plageDesCrans(crans, 0, crans.length - 1)).toBeNull();
    expect(plageDesCrans(crans, 2, 5)).toEqual({ min: 1, max: 10 });
    expect(plageDesCrans(crans, 0, 4)).toEqual({ min: null, max: 5 });
    expect(plageDesCrans(crans, 3, crans.length - 1)).toEqual({ min: 2, max: null });
    // Curseurs croisés : on remet les bornes dans l'ordre.
    expect(plageDesCrans(crans, 5, 2)).toEqual({ min: 1, max: 10 });
  });

  it('retrouve les crans d’une plage', () => {
    const crans = cransPrix(300);
    expect(cransDeLaPlage(crans, null)).toEqual([0, 10]);
    expect(cransDeLaPlage(crans, { min: 1, max: 10 })).toEqual([2, 5]);
    expect(cransDeLaPlage(crans, { min: 2, max: 9999 })).toEqual([3, 10]);
  });

  it('dit la plage en mots', () => {
    expect(libellePlagePrix(null)).toBe('Tous les prix');
    expect(libellePlagePrix({ min: null, max: 5 }).replace(/\s/g, ' ')).toBe('Jusqu’à 5 €');
    expect(libellePlagePrix({ min: 0.5, max: null }).replace(/\s/g, ' ')).toBe('À partir de 0,50 €');
    expect(libellePlagePrix({ min: 1, max: 20 }).replace(/\s/g, ' ')).toBe('De 1 € à 20 €');
    expect(eurosCourts(1000).replace(/\s/g, ' ')).toBe('1 000 €');
  });
});

describe('filtres actifs en puces', () => {
  const filtres = {
    ...AUCUN_FILTRE,
    types: ['Feu'],
    variantes: ['reverse' as const],
    extensions: ['sv01'],
    doubles: true,
    prix: { min: 1, max: null },
  };

  it('liste les filtres choisis dans l’ordre du volet, avec leur libellé', () => {
    const puces = filtresActifs(filtres, [{ id: 'sv01', name: 'Écarlate et Violet' }]);
    expect(puces.map((p) => p.libelle.replace(/\s/g, ' '))).toEqual([
      'Feu',
      'Écarlate et Violet',
      'Reverse',
      'À partir de 1 €',
      'En double',
    ]);
  });

  it('retire un filtre sans toucher aux autres', () => {
    const [feu, extension, , prix, doubles] = filtresActifs(filtres);
    expect(retirerFiltre(filtres, feu).types).toEqual([]);
    expect(retirerFiltre(filtres, extension).extensions).toEqual([]);
    expect(retirerFiltre(filtres, prix)).toEqual({ ...filtres, prix: null });
    expect(retirerFiltre(filtres, doubles)).toEqual({ ...filtres, doubles: false });
  });
});
