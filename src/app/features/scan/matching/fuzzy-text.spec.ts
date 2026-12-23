import { describe, expect, it } from 'vitest';

import {
  editDistance,
  nameSimilarity,
  nameTolerance,
  normalizeName,
  substringDistance,
  toNameReading,
} from './fuzzy-text';

describe('normalizeName', () => {
  it('ignore accents, casse, espaces et ponctuation', () => {
    expect(normalizeName('Salamèche')).toBe('salameche');
    expect(normalizeName('Dracaufeu-ex')).toBe('dracaufeuex');
    expect(normalizeName("Psykokwak d'Ondine")).toBe('psykokwakdondine');
    expect(normalizeName('ÉVOLI')).toBe('evoli');
  });
});

describe('editDistance', () => {
  it('compte insertions, suppressions et substitutions', () => {
    expect(editDistance('salameche', 'salameche')).toBe(0);
    expect(editDistance('salarneche', 'salameche')).toBe(2);
    expect(editDistance('pikachu', 'pikach')).toBe(1);
    expect(editDistance('', 'abc')).toBe(3);
  });
});

describe('substringDistance', () => {
  it('trouve un nom au milieu du bruit', () => {
    expect(substringDistance('pvdracaufeuexpv', 'dracaufeu')).toBe(0);
    expect(substringDistance('xxsalarnechexx', 'salameche')).toBe(2);
  });

  it('vaut la longueur du motif s’il est absent', () => {
    expect(substringDistance('', 'abo')).toBe(3);
    expect(substringDistance('zzzz', 'abo')).toBe(3);
  });
});

describe('nameTolerance', () => {
  it('grandit avec la longueur du nom', () => {
    expect([3, 4, 5, 7, 8, 20].map(nameTolerance)).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

describe('nameSimilarity', () => {
  const sim = (key: string, name: string | null, text = '') =>
    nameSimilarity(normalizeName(key), toNameReading(name, text));

  it('vaut 1 pour le même nom, accents perdus compris', () => {
    expect(sim('Salamèche', 'Salameche')).toBe(1);
    expect(sim('Évoli', 'EVOLI')).toBe(1);
  });

  it('tolère quelques lettres mal lues selon la longueur', () => {
    expect(sim('Salamèche', 'Salarnèche')).toBeCloseTo(1 - 2 / 9);
    expect(sim('Pikachu', 'Pikachv')).toBeCloseTo(1 - 1 / 7);
    expect(sim('Salamèche', 'Saiarnechc')).toBe(0);
  });

  it('refuse toute erreur sur un nom court', () => {
    expect(sim('Abra', 'Abro')).toBe(0);
    expect(sim('Absol', 'Absal')).toBeCloseTo(0.8);
  });

  it('accepte un nom tronqué, en proportion de la part lue', () => {
    expect(sim('Dracaufeu', 'Dracau')).toBeCloseTo((0.9 * 6) / 9);
    expect(sim('Dracaufeu', 'Drac')).toBe(0);
  });

  it('retrouve dans le texte brut un nom que le parser n’a pas isolé', () => {
    expect(sim('Dracaufeu', null, 'Stade 2 Dracaufeu PV 120')).toBe(1);
  });

  it('texte brut : un nom plus court que le nom isolé compte un peu moins', () => {
    expect(sim('Dracaufeu', 'Dracaufeu ex PV', 'Dracaufeu ex PV')).toBeCloseTo(0.9);
  });

  it('texte brut : un nom plus long que le nom isolé, coupé par le parser, compte entier', () => {
    expect(sim('Arbok de la Team Rocket', 'Arbok', 'pi Arbok de la Team Rocket 7')).toBe(1);
  });

  it('préfère le nom complet quand un nom plus court y est contenu', () => {
    const reading = ['Dracaufeu ex', 'Dracaufeu ex PV 330'] as const;
    expect(sim('Dracaufeu-ex', ...reading)).toBe(1);
    expect(sim('Dracaufeu', ...reading)).toBeLessThan(1);
  });

  it('nom lu égal au premier mot du nom (« Balbuto de la Team Rocket »)', () => {
    const reading = toNameReading('Balbuto');
    expect(nameSimilarity('balbutodelateamrocket', reading, 'balbuto')).toBeCloseTo(0.8);
    expect(
      nameSimilarity('balbutodelateamrocket', toNameReading('Balbutc'), 'balbuto'),
    ).toBeCloseTo(0.8 * (1 - 1 / 7));
    expect(nameSimilarity('balbuto', reading, 'balbuto')).toBe(1);
  });

  it('ignore un nom trop court pour le chercher dans le bruit', () => {
    expect(sim('Abo', null, 'abonnement')).toBe(0);
  });

  it('vaut 0 sans lecture', () => {
    expect(sim('Pikachu', null)).toBe(0);
    expect(nameSimilarity('', toNameReading('Pikachu'))).toBe(0);
  });
});
