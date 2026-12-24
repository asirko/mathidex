import { CollectionCard, DetailsCarte, Variant } from '../../data/cartes/collection-card.models';
import {
  AUCUN_FILTRE,
  appliquerFiltres,
  basculer,
  cartesSansDetails,
  nombreFiltresActifs,
  optionsFiltres,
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
    setId: 'sv01',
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
    expect(nombreFiltresActifs({ types: ['Feu', 'Eau'], variantes: ['holo'], raretes: [] })).toBe(
      3,
    );
  });

  it('ajoute ou enlève une valeur', () => {
    expect(basculer(['Feu'], 'Eau')).toEqual(['Feu', 'Eau']);
    expect(basculer(['Feu', 'Eau'], 'Feu')).toEqual(['Eau']);
  });

  it('compte les cartes pas encore complétées', () => {
    expect(cartesSansDetails(TOUTES)).toBe(1);
  });
});
