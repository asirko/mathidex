import { CollectionCard, Variant } from '../../data/cartes/collection-card.models';
import { TcgdexSet, TcgdexSetSummary } from '../../data/tcgdex/tcgdex.models';
import {
  BLOC_AUTRES,
  BlocSource,
  blocsDesExtensions,
  detailExtension,
  estOfficielle,
  extensionsPossedees,
  filtrerEmplacements,
  progression,
  totalSpeciales,
  toutReuni,
  lignesProgression,
  parExtension,
  vueBlocs,
  vueExtension,
} from './series-vue';

/** Carte de la collection : `tcgdexId` = `<setId>-<localId>`, id du document avec la variante. */
function carte(
  setId: string,
  localId: string,
  options: { variant?: Variant; quantity?: number; eur?: number } = {},
): CollectionCard {
  const tcgdexId = `${setId}-${localId}`;
  const variant = options.variant ?? 'normal';
  return {
    id: `${tcgdexId}_${variant}`,
    tcgdexId,
    setId,
    localId,
    name: `Carte ${localId}`,
    imageUrl: `https://assets.tcgdex.net/fr/sv/${setId}/${localId}`,
    variant,
    quantity: options.quantity ?? 1,
    addedAt: new Date('2026-12-01'),
    estimatedPrice:
      options.eur === undefined
        ? null
        : { eur: options.eur, source: 'cardmarket', fetchedAt: new Date('2026-12-01') },
    priceHistory: [],
  };
}

function extension(id: string, official: number, total = official): TcgdexSetSummary {
  return { id, name: `Extension ${id}`, cardCount: { official, total } };
}

function detail(id: string, official: number, localIds: string[], serie?: string): TcgdexSet {
  return {
    ...extension(id, official, localIds.length),
    ...(serie ? { serie: { id: serie, name: `Bloc ${serie}` } } : {}),
    cards: localIds.map((localId) => ({ id: `${id}-${localId}`, localId, name: `Nom ${localId}` })),
  };
}

describe('progression', () => {
  it('compte les manquantes et arrondit le pourcentage à l’inférieur', () => {
    expect(progression(164, 165)).toEqual({
      possedees: 164,
      total: 165,
      manquantes: 1,
      pourcentage: 99,
      complete: false,
    });
  });

  it('est complète quand tout est possédé', () => {
    expect(progression(3, 3)).toMatchObject({ pourcentage: 100, complete: true, manquantes: 0 });
  });

  it('ne dépasse jamais le total et n’est pas complète sans total', () => {
    expect(progression(5, 3).possedees).toBe(3);
    expect(progression(0, 0)).toMatchObject({ pourcentage: 0, complete: false });
  });
});

describe('estOfficielle', () => {
  it('garde les numéros de 1 au nombre officiel', () => {
    expect(estOfficielle('001', 165)).toBe(true);
    expect(estOfficielle('165', 165)).toBe(true);
  });

  it('écarte les cartes numérotées après, les numéros spéciaux et le zéro', () => {
    expect(estOfficielle('166', 165)).toBe(false);
    expect(estOfficielle('TG05', 30)).toBe(false);
    expect(estOfficielle('000', 30)).toBe(false);
  });

  it('compte tout quand le nombre officiel est inconnu', () => {
    expect(estOfficielle('SWSH001', 0)).toBe(true);
  });
});

describe('totalSpeciales', () => {
  it('compte les cartes après le total imprimé', () => {
    expect(totalSpeciales(extension('sv03.5', 165, 207))).toBe(42);
    expect(totalSpeciales(extension('base1', 102))).toBe(0);
  });

  it('n’en compte aucune sans nombre officiel ou avec un total incohérent', () => {
    expect(totalSpeciales(extension('svp', 0, 120))).toBe(0);
    expect(totalSpeciales(extension('x', 10, 8))).toBe(0);
  });
});

describe('toutReuni', () => {
  it('demande les officielles et les spéciales', () => {
    expect(toutReuni(progression(3, 3), progression(2, 2))).toBe(true);
    expect(toutReuni(progression(3, 3), progression(1, 2))).toBe(false);
    expect(toutReuni(progression(2, 3), progression(2, 2))).toBe(false);
  });

  it('se contente des officielles quand il n’y a pas de spéciales', () => {
    expect(toutReuni(progression(3, 3), progression(0, 0))).toBe(true);
  });
});

describe('lignesProgression', () => {
  it('donne une ligne pour les cartes et une pour les spéciales, au même format', () => {
    expect(lignesProgression(progression(3, 165), progression(42, 42))).toEqual([
      { libelle: 'Cartes', progression: progression(3, 165), manque: 'Il t\'en manque 162' },
      { libelle: 'Cartes spéciales', progression: progression(42, 42), manque: 'Complète !' },
    ]);
  });

  it('n’a qu’une ligne sans cartes spéciales', () => {
    expect(lignesProgression(progression(1, 2), progression(0, 0)).map((l) => l.libelle)).toEqual([
      'Cartes',
    ]);
  });
});

describe('vueExtension', () => {
  it('compte les cartes spéciales à part, une fois chacune', () => {
    const cartes = [
      carte('sv03.5', '001'),
      carte('sv03.5', '199'),
      carte('sv03.5', '199', { variant: 'holo' }),
      carte('sv03.5', '200'),
    ];
    const vue = vueExtension(extension('sv03.5', 165, 207), cartes);
    expect(vue.speciales).toMatchObject({ possedees: 2, total: 42, manquantes: 40 });
    expect(vue.progression).toMatchObject({ possedees: 1, total: 165 });
  });

  it('n’a pas de spéciales quand le nombre officiel est inconnu', () => {
    const vue = vueExtension(extension('svp', 0, 120), [carte('svp', '050')]);
    expect(vue.speciales).toMatchObject({ possedees: 0, total: 0 });
  });

  it('compte les cartes officielles différentes, une seule fois par variante', () => {
    const cartes = [
      carte('sv03.5', '001'),
      carte('sv03.5', '001', { variant: 'reverse' }),
      carte('sv03.5', '006', { quantity: 2 }),
      carte('sv03.5', '199'),
      carte('sv01', '001'),
    ];
    const vue = vueExtension(extension('sv03.5', 165, 207), cartes);
    expect(vue.progression).toMatchObject({ possedees: 2, total: 165, manquantes: 163 });
    expect(vue.differentes).toBe(3);
  });

  it('additionne la valeur des cartes de l’extension, quantités comprises', () => {
    const cartes = [carte('sv08', '010', { eur: 1.1, quantity: 2 }), carte('sv08', '238', { eur: 200 })];
    expect(vueExtension(extension('sv08', 191), cartes).valeurEur).toBe(202.2);
  });

  it('se rabat sur le total quand le nombre officiel est inconnu', () => {
    const vue = vueExtension(extension('svp', 0, 120), [carte('svp', '050')]);
    expect(vue.progression).toMatchObject({ possedees: 1, total: 120 });
  });
});

describe('parExtension', () => {
  it('range les lignes par extension, dans leur ordre', () => {
    const a1 = carte('a', '001');
    const b1 = carte('b', '001');
    const a2 = carte('a', '002');
    const index = parExtension([a1, b1, a2]);
    expect([...index.keys()]).toEqual(['a', 'b']);
    expect(index.get('a')).toEqual([a1, a2]);
    expect(index.get('b')).toEqual([b1]);
    expect(parExtension([]).size).toBe(0);
  });
});

describe('vueBlocs', () => {
  const blocs: BlocSource[] = [
    { id: 'swsh', nom: 'Épée et Bouclier', extensions: [extension('swsh1', 202), extension('swsh3', 189)] },
    {
      id: 'sv',
      nom: 'Écarlate et Violet',
      extensions: [extension('sv01', 10), extension('sv02', 10), extension('sv03', 10)],
    },
  ];
  const cartes = [
    carte('sv01', '001'),
    carte('sv02', '001'),
    carte('sv02', '002'),
    carte('sv03', '001'),
    carte('swsh3', '005'),
  ];

  it('donne le même résultat avec les lignes déjà rangées par extension', () => {
    for (const filtre of ['commencees', 'toutes'] as const) {
      expect(vueBlocs(blocs, parExtension(cartes), filtre)).toEqual(vueBlocs(blocs, cartes, filtre));
    }
  });

  it('montre le bloc le plus récent en premier', () => {
    expect(vueBlocs(blocs, cartes, 'commencees').map((b) => b.id)).toEqual(['sv', 'swsh']);
  });

  it('classe les extensions par avancement, puis de la plus récente à la plus ancienne', () => {
    const sv = vueBlocs(blocs, cartes, 'commencees')[0];
    expect(sv.extensions.map((e) => e.id)).toEqual(['sv02', 'sv03', 'sv01']);
  });

  it('cumule la progression du bloc', () => {
    expect(vueBlocs(blocs, cartes, 'commencees')[0].progression).toMatchObject({
      possedees: 4,
      total: 30,
    });
  });

  it('« Commencées » ne garde que les extensions avec au moins une carte', () => {
    const swsh = vueBlocs(blocs, cartes, 'commencees')[1];
    expect(swsh.extensions.map((e) => e.id)).toEqual(['swsh3']);
    expect(vueBlocs(blocs, [carte('sv01', '001')], 'commencees').map((b) => b.id)).toEqual(['sv']);
  });

  it('compte comme commencée une extension dont on n’a qu’une carte spéciale', () => {
    const vue = vueBlocs(blocs, [carte('sv01', '050')], 'commencees');
    expect(vue[0].extensions[0]).toMatchObject({ id: 'sv01', differentes: 1 });
    expect(vue[0].extensions[0].progression.possedees).toBe(0);
  });

  it('« Toutes les séries » garde aussi les extensions sans carte', () => {
    const swsh = vueBlocs(blocs, cartes, 'toutes')[1];
    expect(swsh.extensions.map((e) => e.id)).toEqual(['swsh3', 'swsh1']);
  });

  it('ne renvoie rien sans carte en « Commencées »', () => {
    expect(vueBlocs(blocs, [], 'commencees')).toEqual([]);
  });
});

describe('extensionsPossedees', () => {
  it('liste chaque extension une fois', () => {
    const cartes = [carte('sv02', '001'), carte('sv01', '001'), carte('sv02', '002')];
    expect(extensionsPossedees(cartes)).toEqual(['sv02', 'sv01']);
  });
});

describe('blocsDesExtensions', () => {
  const series = [
    { id: 'swsh', name: 'Épée et Bouclier' },
    { id: 'sv', name: 'Écarlate et Violet' },
  ];

  it('range les extensions dans leur bloc, dans l’ordre des séries', () => {
    const blocs = blocsDesExtensions(series, [
      detail('sv02', 1, ['1'], 'sv'),
      detail('swsh3', 1, ['1'], 'swsh'),
      detail('sv01', 1, ['1'], 'sv'),
    ]);
    expect(blocs.map((b) => [b.id, b.extensions.map((e) => e.id)])).toEqual([
      [BLOC_AUTRES.id, []],
      ['swsh', ['swsh3']],
      ['sv', ['sv02', 'sv01']],
    ]);
  });

  it('met les extensions sans série connue dans « Autres extensions »', () => {
    const blocs = blocsDesExtensions(series, [detail('x1', 1, ['1']), detail('y1', 1, ['1'], 'neo')]);
    expect(blocs[0]).toMatchObject({ nom: 'Autres extensions' });
    expect(blocs[0].extensions.map((e) => e.id)).toEqual(['x1', 'y1']);
  });
});

describe('detailExtension', () => {
  const set = detail('sv03.5', 3, ['001', '002', '003', '004', 'TG01']);

  it('liste les cartes officielles, possédées ou manquantes, dans l’ordre', () => {
    const vue = detailExtension(set, [carte('sv03.5', '002', { quantity: 2 })]);
    expect(vue.officielles.map((e) => [e.numero, e.possedee])).toEqual([
      ['001/3', false],
      ['002/3', true],
      ['003/3', false],
    ]);
    expect(vue.progression).toMatchObject({ possedees: 1, total: 3, manquantes: 2 });
  });

  it('additionne les exemplaires de toutes les variantes et prend l’image possédée', () => {
    const vue = detailExtension(set, [
      carte('sv03.5', '001', { quantity: 2 }),
      carte('sv03.5', '001', { variant: 'reverse' }),
    ]);
    expect(vue.officielles[0]).toMatchObject({
      quantite: 3,
      nom: 'Nom 001',
      image: 'https://assets.tcgdex.net/fr/sv/sv03.5/001/low.webp',
    });
    expect(vue.officielles[1]).toMatchObject({ possedee: false, quantite: 0, image: null });
  });

  it('montre toutes les cartes spéciales, possédées ou manquantes, et les compte à part', () => {
    const vue = detailExtension(set, [carte('sv03.5', 'TG01')]);
    expect(vue.speciales.map((e) => [e.numero, e.possedee])).toEqual([
      ['004', false],
      ['TG01', true],
    ]);
    expect(vue.progressionSpeciales).toMatchObject({ possedees: 1, total: 2, manquantes: 1 });
    expect(vue.progression).toMatchObject({ possedees: 0, total: 3 });
  });

  it('ajoute une carte possédée absente de la liste TCGdex', () => {
    const vue = detailExtension(set, [carte('sv03.5', '199')]);
    expect(vue.speciales.map((e) => e.id)).toEqual(['sv03.5-004', 'sv03.5-TG01', 'sv03.5-199']);
    expect(vue.progressionSpeciales).toMatchObject({ possedees: 1, total: 3 });
  });

  it('n’a pas de spéciales quand le nombre officiel est inconnu', () => {
    const vue = detailExtension(detail('svp', 0, ['1', '2']), [carte('svp', '2')]);
    expect(vue.officielles).toHaveLength(2);
    expect(vue.speciales).toEqual([]);
    expect(vue.progressionSpeciales.total).toBe(0);
  });

  it('calcule la valeur des cartes de l’extension', () => {
    const vue = detailExtension(set, [carte('sv03.5', '001', { eur: 2 }), carte('sv01', '001', { eur: 9 })]);
    expect(vue.valeurEur).toBe(2);
  });
});

describe('filtrerEmplacements', () => {
  const { officielles } = detailExtension(detail('a', 3, ['1', '2', '3']), [carte('a', '2')]);

  it('filtre les manquantes et les possédées', () => {
    expect(filtrerEmplacements(officielles, 'toutes')).toHaveLength(3);
    expect(filtrerEmplacements(officielles, 'manquantes').map((e) => e.id)).toEqual(['a-1', 'a-3']);
    expect(filtrerEmplacements(officielles, 'possedees').map((e) => e.id)).toEqual(['a-2']);
  });
});
