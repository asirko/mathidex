import { describe, expect, it } from 'vitest';

import { buildCardIndex } from '../scan/matching/card-index';
import {
  FIXTURE_CARDS,
  FIXTURE_POCKET_SETS,
  FIXTURE_SETS,
  FIXTURE_WIZARDS_SETS,
} from '../scan/matching/card-index.fixture';
import {
  manualSearch,
  nameQueryScore,
  nameWords,
  parseNumberQuery,
  setOptions,
  sortByRecent,
  suggestNames,
} from './manual-search';

const index = buildCardIndex(FIXTURE_CARDS, FIXTURE_SETS, {
  excluded: FIXTURE_POCKET_SETS,
  wizardsEra: FIXTURE_WIZARDS_SETS,
});

const ids = (cards: { id: string }[]) => cards.map((c) => c.id);
const names = (query: string) => suggestNames(index.byKey, query).map((s) => s.name);
const search = (name: string, number = '', setId: string | null = null) =>
  manualSearch(index, { name, number, setId });

describe('nameWords', () => {
  it('découpe aux espaces, apostrophes et tirets, sans accents', () => {
    expect(nameWords("Psykokwak d'Ondine")).toEqual(['psykokwak', 'd', 'ondine']);
    expect(nameWords('Dracaufeu-ex')).toEqual(['dracaufeu', 'ex']);
    expect(nameWords('Étouraptor')).toEqual(['etouraptor']);
  });
});

describe('nameQueryScore', () => {
  it('vaut 1 pour le nom exact, 0 sans rapport', () => {
    expect(nameQueryScore('salameche', 'salameche')).toBe(1);
    expect(nameQueryScore('salameche', 'pikachu')).toBe(0);
    expect(nameQueryScore('salameche', '')).toBe(0);
  });

  it('classe : exact > début > autre mot > fautes > début avec fautes > milieu', () => {
    const exact = nameQueryScore('dracaufeu', 'dracaufeu');
    const prefix = nameQueryScore('dracaufeu', 'drac');
    const word = nameQueryScore('psykokwakdondine', 'ondi', ['psykokwak', 'd', 'ondine']);
    const typo = nameQueryScore('dracaufeu', 'dracofeu');
    const typoPrefix = nameQueryScore('dracaufeuex', 'dracofeu');
    const inside = nameQueryScore('etouraptor', 'raptor');
    expect([exact, prefix, word, typo, typoPrefix, inside].every((s) => s > 0)).toBe(true);
    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(word);
    expect(word).toBeGreaterThan(typo);
    expect(typo).toBeGreaterThan(typoPrefix);
    expect(typoPrefix).toBeGreaterThan(inside);
  });

  it('préfère le début qui couvre la plus grande part du nom', () => {
    expect(nameQueryScore('draco', 'drac')).toBeGreaterThan(nameQueryScore('dracaufeu', 'drac'));
  });

  it('ne tolère pas de faute sur un nom court ni ne cherche 2 lettres au milieu', () => {
    expect(nameQueryScore('absol', 'absal')).toBeGreaterThan(0); // 5 lettres : une faute
    expect(nameQueryScore('abra', 'abro')).toBe(0); // 4 lettres : aucune
    expect(nameQueryScore('etouraptor', 'ra')).toBe(0);
  });
});

describe('suggestNames', () => {
  it('ignore les accents et la casse', () => {
    expect(names('SALAMECHE')).toEqual(['Salamèche']);
    expect(names('evoli')).toEqual(['Évoli']);
  });

  it('complète au fil de la saisie, le nom le plus court d’abord', () => {
    expect(names('drac')).toEqual(['Dracaufeu', 'Dracaufeu-ex']);
    expect(names('pika')).toEqual(['Pikachu']);
  });

  it('tolère les fautes de frappe', () => {
    expect(names('dracofeu')).toEqual(['Dracaufeu', 'Dracaufeu-ex']);
    expect(names('pikatchu')).toEqual(['Pikachu']);
    expect(names('slameche')).toEqual(['Salamèche']);
  });

  it('trouve un nom par un autre mot que le premier', () => {
    expect(names('ondine')).toEqual(["Psykokwak d'Ondine"]);
    expect(names('team rocket')).toEqual(['Nidorina de la Team Rocket']);
  });

  it('regroupe toutes les cartes d’un même nom', () => {
    const [pikachu] = suggestNames(index.byKey, 'pikachu');
    expect(ids(pikachu.cards).sort()).toEqual(['base1-58', 'base2-60', 'sv03.5-025']);
  });
});

describe('parseNumberQuery', () => {
  it('comprend un numéro seul ou avec son total', () => {
    expect(parseNumberQuery('025')).toEqual({ number: '25', total: null });
    expect(parseNumberQuery(' 4 / 102 ')).toEqual({ number: '4', total: 102 });
    expect(parseNumberQuery('tg05/TG30')).toEqual({ number: 'TG5', total: 30 });
  });

  it('refuse ce qui n’est pas un numéro', () => {
    expect(parseNumberQuery('abc')).toBeNull();
    expect(parseNumberQuery('4/')).toBeNull();
    expect(parseNumberQuery('')).toBeNull();
  });
});

describe('sortByRecent', () => {
  it('range l’extension la plus récente d’abord, puis par numéro', () => {
    const cards = ['base1-58', 'sv03.5-025', 'sv03.5-004', 'base2-60'].map(
      (id) => index.cards.find((c) => c.id === id)!,
    );
    expect(ids(sortByRecent(index, cards))).toEqual([
      'sv03.5-004',
      'sv03.5-025',
      'base2-60',
      'base1-58',
    ]);
  });
});

describe('sortByRecent avec imagesFirst', () => {
  it('met d’abord les cartes qui ont une image', () => {
    const withImages = buildCardIndex(
      FIXTURE_CARDS.map((c) => (c.id === 'base1-58' ? { ...c, image: 'https://x/base1/58' } : c)),
      FIXTURE_SETS,
    );
    const pikachus = withImages.byKey.get('pikachu')!;
    expect(ids(sortByRecent(withImages, pikachus, true))).toEqual([
      'base1-58',
      'sv03.5-025',
      'base2-60',
    ]);
    expect(ids(sortByRecent(withImages, pikachus))[0]).toBe('sv03.5-025');
  });
});

describe('setOptions', () => {
  it('liste les extensions, la plus récente d’abord, sans TCG Pocket', () => {
    const options = setOptions(index).map((s) => s.id);
    expect(options[0]).toBe('sv10');
    expect(options.at(-1)).toBe('base1');
    expect(options).not.toContain('A1');
  });
});

describe('manualSearch', () => {
  it('ne renvoie rien sans nom, numéro ni extension', () => {
    expect(search('  ')).toEqual({ suggestions: [], cards: [], total: 0, numberUnderstood: true });
  });

  it('par nom : les cartes du nom le plus ressemblant, la plus récente d’abord', () => {
    const result = search('Salameche');
    expect(result.suggestions.map((s) => s.name)).toEqual(['Salamèche']);
    // Celle de TCG Pocket (A1-033) est exclue de l'index.
    expect(ids(result.cards)).toEqual(['sv03.5-004', 'base1-46']);
  });

  it('par nom avec une faute : toutes les cartes des noms proches', () => {
    expect(ids(search('dracofeu').cards)).toEqual(['base1-4', 'sv03.5-006']);
  });

  it('par extension et numéro', () => {
    expect(ids(search('', '25', 'sv03.5').cards)).toEqual(['sv03.5-025']);
    expect(ids(search('', '4', 'base1').cards)).toEqual(['base1-4']);
  });

  it('par extension : inclut sa galerie de dresseurs', () => {
    expect(ids(search('', 'TG05', 'swsh9').cards)).toEqual(['swsh9tg-TG05']);
  });

  it('par numéro et total, sans extension', () => {
    // Set de Base et Triomphant ont tous deux 102 cartes officielles.
    expect(ids(search('', '4/102').cards)).toEqual(['hgss4-4', 'base1-4']);
    expect(ids(search('', '4/62').cards)).toEqual([]);
    expect(ids(search('', '025').cards)).toEqual(['sv03.5-025', 'sv01-025', 'hgss4-25', 'base1-25']);
  });

  it('par extension seule : toutes ses cartes par numéro', () => {
    expect(ids(search('', '', 'base2').cards)).toEqual(['base2-1', 'base2-33', 'base2-51', 'base2-60']);
  });

  it('extension et nom : l’autocomplétion se limite aux cartes de l’extension', () => {
    const result = search('pika', '', 'base2');
    expect(result.suggestions.map((s) => s.name)).toEqual(['Pikachu']);
    expect(ids(result.cards)).toEqual(['base2-60']);
    expect(search('drac', '', 'base2').cards).toEqual([]);
  });

  it('signale un numéro incompris et l’ignore', () => {
    const result = search('pikachu', 'abc');
    expect(result.numberUnderstood).toBe(false);
    expect(result.total).toBe(3);
  });

  it('limite le nombre de cartes mais compte toutes celles trouvées', () => {
    const result = manualSearch(index, { name: '', number: '', setId: 'base1' }, 2);
    expect(result.cards).toHaveLength(2);
    expect(result.total).toBe(6);
  });
});
