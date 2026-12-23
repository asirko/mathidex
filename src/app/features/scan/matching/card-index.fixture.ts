/**
 * Extrait réel de l'API TCGdex (fr, 2026-12-23) pour les tests de la recherche de candidats :
 * quelques extensions de chaque époque, et des cartes choisies pour leurs pièges (même
 * numéro dans plusieurs extensions, même total, même nom, accents, galerie « TG »,
 * TCG Pocket à exclure).
 */

import { TcgdexCardSummary, TcgdexSetSummary } from '../../../data/tcgdex/tcgdex.models';

const set = (id: string, name: string, total: number, official: number): TcgdexSetSummary => ({
  id,
  name,
  cardCount: { total, official },
});

/** Dans l'ordre de `/sets` : du plus ancien au plus récent. */
export const FIXTURE_SETS: TcgdexSetSummary[] = [
  set('base1', 'Set de Base', 102, 102),
  set('base2', 'Jungle', 64, 64),
  set('base3', 'Fossile', 62, 62),
  set('neo3', 'Neo Revelation', 66, 64),
  set('hgss4', 'Triomphant', 103, 102),
  set('swsh6', 'Règne de Glace', 233, 198),
  set('swsh9', 'Stars Étincelantes', 186, 172),
  set('swsh9tg', 'Stars Étincelantes Galerie de Dresseurs', 30, 30),
  set('sv01', 'Écarlate et Violet', 258, 198),
  set('sv03.5', '151', 207, 165),
  set('sv06.5', 'Fable Nébuleuse', 99, 64),
  set('sv10', 'Rivalités Destinées', 244, 182),
  set('A1', 'Puissance Génétique', 286, 226),
];

/** Extensions TCG Pocket (`getSerieSets('tcgp')`). */
export const FIXTURE_POCKET_SETS = ['A1'];

/** Extensions de l'époque Wizards présentes ici (séries `base` et `neo`). */
export const FIXTURE_WIZARDS_SETS = ['base1', 'base2', 'base3', 'neo3'];

const card = (id: string, localId: string, name: string): TcgdexCardSummary => ({
  id,
  localId,
  name,
});

export const FIXTURE_CARDS: TcgdexCardSummary[] = [
  card('base1-4', '4', 'Dracaufeu'),
  card('base1-15', '15', 'Florizarre'),
  card('base1-25', '25', 'Lamantine'),
  card('base1-44', '44', 'Bulbizarre'),
  card('base1-46', '46', 'Salamèche'),
  card('base1-58', '58', 'Pikachu'),
  card('base2-1', '1', 'Mélodelfe'),
  card('base2-33', '33', 'Papilusion'),
  card('base2-51', '51', 'Évoli'),
  card('base2-60', '60', 'Pikachu'),
  card('base3-5', '5', 'Ectoplasma'),
  card('base3-20', '20', 'Ectoplasma'),
  card('neo3-1', '1', 'Pharamp'),
  card('hgss4-4', '4', 'Drascore'),
  card('hgss4-25', '25', 'Séléroc'),
  card('swsh6-150', '150', 'Dhilan'),
  card('swsh9-001', '001', 'Noeunoeuf'),
  card('swsh9tg-TG05', 'TG05', 'Zekrom'),
  card('sv01-025', '025', 'Terracool'),
  card('sv01-026', '026', 'Terracruel'),
  card('sv01-150', '150', 'Étouraptor'),
  card('sv03.5-004', '004', 'Salamèche'),
  card('sv03.5-006', '006', 'Dracaufeu-ex'),
  card('sv03.5-025', '025', 'Pikachu'),
  card('sv06.5-001', '001', 'Statitik'),
  card('sv06.5-030', '030', 'Absol'),
  card('sv10-033', '033', 'Feurisson de Luth'),
  card('sv10-045', '045', "Psykokwak d'Ondine"),
  card('sv10-115', '115', 'Nidorina de la Team Rocket'),
  card('A1-033', '033', 'Salamèche'),
  card('A1-036', '036', 'Dracaufeu-ex'),
];
