import { describe, expect, it } from 'vitest';

import { parseCardNumber } from '../parsing/card-text-parser';
import { buildCardIndex } from './card-index';
import {
  FIXTURE_CARDS,
  FIXTURE_POCKET_SETS,
  FIXTURE_SETS,
  FIXTURE_WIZARDS_SETS,
} from './card-index.fixture';
import { CandidateQuery, rankCandidates, scoreEvidence } from './candidate-ranking';

const index = buildCardIndex(FIXTURE_CARDS, FIXTURE_SETS, {
  excluded: FIXTURE_POCKET_SETS,
  wizardsEra: FIXTURE_WIZARDS_SETS,
});

function query(read: { number?: string; code?: string; name?: string; text?: string }) {
  const q: CandidateQuery = {
    number: read.number ? parseCardNumber(read.number) : null,
    setCode: read.code ?? null,
    name: read.name ?? null,
    nameText: read.text ?? '',
  };
  return q;
}

const rank = (q: CandidateQuery, codeSets: string[] = []) =>
  rankCandidates(index, q, codeSets).map((c) => c.card.id);

describe('scoreEvidence', () => {
  it('vaut 1 quand tout concorde, 0 sans indice', () => {
    expect(scoreEvidence({ code: true, number: 'exact', total: 'exact', name: 1 })).toBe(1);
    expect(scoreEvidence({ code: false, number: null, total: null, name: 0 })).toBe(0);
  });

  it('compte moins un total à un chiffre près qu’un total exact', () => {
    const near = scoreEvidence({ code: false, number: 'exact', total: 'near', name: 0 });
    const exact = scoreEvidence({ code: false, number: 'exact', total: 'exact', name: 0 });
    expect(near).toBeLessThan(exact);
  });
});

describe('rankCandidates (E5-06)', () => {
  it('carte récente lue en entier : la bonne carte seule en tête, score 1', () => {
    const result = rankCandidates(
      index,
      query({ number: '025/198', code: 'SVI', name: 'Terracool' }),
      ['sv01'],
    );
    expect(result[0].card.id).toBe('sv01-025');
    expect(result[0].score).toBe(1);
  });

  it('sans code, le nom départage deux extensions de même total (4/102)', () => {
    expect(rank(query({ number: '4/102', name: 'Dracaufeu' }))[0]).toBe('base1-4');
    expect(rank(query({ number: '4/102', name: 'Drascore' }))[0]).toBe('hgss4-4');
  });

  it('accents perdus et lettres mal lues : « Salarneche » 46/102', () => {
    expect(rank(query({ number: '46/1O2', name: 'Salarneche' }))[0]).toBe('base1-46');
  });

  it('numéro illisible : le nom seul propose ses cartes, la plus récente d’abord', () => {
    expect(rank(query({ name: 'Salameche' }))).toEqual(['sv03.5-004', 'base1-46']);
  });

  it('numéro voisin mal lu : le nom et le total rattrapent (« 026/198 » lu pour 025)', () => {
    const result = rank(query({ number: '026/198', name: 'Terracool' }));
    expect(result[0]).toBe('sv01-025');
    expect(result).toContain('sv01-026');
  });

  it('total manquant ou faux : le numéro compte encore avec le nom', () => {
    expect(rank(query({ number: '58/10', name: 'Pikachu' }))[0]).toBe('base1-58');
  });

  it('nom absent : numéro et total suffisent à proposer', () => {
    expect(rank(query({ number: '4/102' })).sort()).toEqual(['base1-4', 'hgss4-4']);
  });

  it('code lu mais numéro illisible : le code départage les noms', () => {
    expect(rank(query({ code: 'MEW', name: 'Pikachu' }), ['sv03.5'])[0]).toBe('sv03.5-025');
  });

  it('ignore un code résolu si le code n’a pas été lu', () => {
    const result = rankCandidates(index, query({ number: '025/198' }), ['sv01']);
    expect(result.every((c) => !c.evidence.code)).toBe(true);
  });

  it('nom tronqué et bruit dans la zone du nom', () => {
    expect(rank(query({ name: 'Florizar', text: 'Stade 2 Florizar' }))[0]).toBe('base1-15');
    expect(rank(query({ text: 'Nidorina de la Tearn Rocket PV 90' }))[0]).toBe('sv10-115');
  });

  it('garde au plus 3 candidats, triés par score', () => {
    const result = rankCandidates(index, query({ name: 'Pikachu', number: '1/64' }));
    expect(result.length).toBeLessThanOrEqual(3);
    const scores = result.map((c) => c.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });

  it('ne renvoie rien sans aucune lecture exploitable', () => {
    expect(rank(query({}))).toEqual([]);
    expect(rank(query({ number: '999/999', name: 'Zzzzzz' }))).toEqual([]);
  });

  it('n’échoue pas sur un code inconnu de TCGdex', () => {
    expect(rank(query({ code: 'XYZ', number: '25/102', name: 'Lamantine' }))[0]).toBe('base1-25');
  });
});

describe('rankCandidates : indices contradictoires', () => {
  it('numéro + total exacts passent devant un nom seul', () => {
    // Photo réelle : « 045/182 » bien lu, nom illisible qui ressemble à d'autres cartes.
    const result = rank(query({ number: '045/182', name: 'Absol' }));
    expect(result[0]).toBe('sv10-045');
  });

  it('un numéro à un chiffre près compte, moins qu’un numéro exact', () => {
    // Photo réelle : « 063/182 » lu pour la carte 083 ; le nom et le total la retrouvent.
    const result = rankCandidates(index, query({ number: '026/198', name: 'Terracool' }));
    expect(result[0].card.id).toBe('sv01-025');
    expect(result[0].evidence.number).toBe('near');
  });

  it('nom coupé au premier mot, numéro voisin et total : la bonne carte en tête', () => {
    // Photo réelle : « Feurisso » et « 032/182 » lus pour « Feurisson de Luth » 033/182.
    expect(rank(query({ number: '032/182', name: 'Feurisso' }))[0]).toBe('sv10-033');
  });

  it('à score égal, le nom le plus long et le plus précis passe devant', () => {
    const text = 'Nidorina de la Team Rocket PV 90';
    expect(rank(query({ name: 'Nidorina', text }))[0]).toBe('sv10-115');
  });
});

describe('rankCandidates : époque de la carte', () => {
  it('copyright de 2003 ou avant : l’époque Wizards départage les noms', () => {
    const q = { ...query({ name: 'Pikachu' }), copyrightYear: 1999 };
    expect(rank(q)).toEqual(['base2-60', 'base1-58', 'sv03.5-025']);
  });

  it('copyright récent ou illisible : l’extension la plus récente d’abord', () => {
    expect(rank({ ...query({ name: 'Pikachu' }), copyrightYear: 2023 })[0]).toBe('sv03.5-025');
    expect(rank(query({ name: 'Pikachu' }))[0]).toBe('sv03.5-025');
  });

  it('l’époque ne passe pas devant un meilleur score', () => {
    const q = { ...query({ number: '025/165', name: 'Pikachu' }), copyrightYear: 1999 };
    expect(rank(q)[0]).toBe('sv03.5-025');
  });
});
