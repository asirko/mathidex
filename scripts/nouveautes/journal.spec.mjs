import { describe, expect, it } from 'vitest';

import {
  analyserLog,
  entreesJournal,
  extraireNouveautes,
  genererModule,
  horodaterNgsw,
  libelleVersion,
  versionFront,
} from './journal.mjs';

const US = '\x1f';
const RS = '\x1e';

describe('extraireNouveautes', () => {
  it('garde les lignes Nouveauté, dans l’ordre, quelle que soit la graphie', () => {
    const message = [
      'chore: fusionner E6-09 (filtres)',
      '',
      '- feat(collection): filtres',
      '',
      'Nouveauté : Tu peux trier ta collection par rareté.',
      'nouveaute: Les filtres se replient.',
      'Nouveautés :   Deux à la fois  ',
      'Co-Authored-By: Claude <noreply@anthropic.com>',
    ].join('\n');
    expect(extraireNouveautes(message)).toEqual([
      'Tu peux trier ta collection par rareté.',
      'Les filtres se replient.',
      'Deux à la fois',
    ]);
  });

  it('met une majuscule à une nouveauté écrite en minuscule', () => {
    const message = [
      'Nouveauté : ta liste de cartes défile plus légèrement.',
      'Nouveauté : écran Trésor plus rapide.',
      'Nouveauté : 3 nouveaux graphiques.',
    ].join('\n');
    expect(extraireNouveautes(message)).toEqual([
      'Ta liste de cartes défile plus légèrement.',
      'Écran Trésor plus rapide.',
      '3 nouveaux graphiques.',
    ]);
  });

  it('ignore une ligne Nouveauté vide ou un mot dans une phrase', () => {
    expect(extraireNouveautes('Nouveauté :\nUne Nouveauté : non')).toEqual([]);
  });
});

describe('analyserLog', () => {
  it('découpe la sortie de git log et normalise les dates en UTC', () => {
    const sortie =
      `aaa${US}2026-12-25T15:03:00+01:00${US}feat: x\n\nNouveauté : Un\n${RS}\n` +
      `bbb${US}2026-12-24T10:00:00+01:00${US}docs: y\n${RS}\n`;
    expect(analyserLog(sortie)).toEqual([
      { sha: 'aaa', date: '2026-12-25T14:03:00.000Z', nouveautes: ['Un'] },
      { sha: 'bbb', date: '2026-12-24T09:00:00.000Z', nouveautes: [] },
    ]);
  });

  it('renvoie une liste vide pour une sortie vide', () => {
    expect(analyserLog('')).toEqual([]);
  });
});

const commits = [
  { sha: 'c3', date: '2026-12-25T10:00:00.000Z', nouveautes: [] },
  { sha: 'c2', date: '2026-12-24T10:00:00.000Z', nouveautes: ['Deux', 'Trois'] },
  { sha: 'c1', date: '2026-12-20T10:00:00.000Z', nouveautes: ['Un'] },
];

describe('entreesJournal', () => {
  it('ne garde que les commits porteurs de nouveautés, du plus récent au plus ancien', () => {
    expect(entreesJournal([...commits].reverse())).toEqual([
      { date: '2026-12-24T10:00:00.000Z', textes: ['Deux', 'Trois'] },
      { date: '2026-12-20T10:00:00.000Z', textes: ['Un'] },
    ]);
  });

  it('se limite au nombre d’entrées demandé', () => {
    expect(entreesJournal(commits, 1)).toHaveLength(1);
  });
});

describe('libelleVersion', () => {
  it('affiche la date à l’heure de Paris et le commit court', () => {
    expect(libelleVersion('abcdef1234567', '2026-12-25T14:03:00.000Z')).toBe(
      '25/12 15:03 · abcdef1',
    );
    expect(libelleVersion('abcdef1234567', '2026-07-01T22:30:00.000Z')).toBe(
      '02/07 00:30 · abcdef1',
    );
  });
});

describe('versionFront', () => {
  it('retient le dernier commit qui touche le front s’il est le plus récent', () => {
    const front = { sha: 'c3', date: '2026-12-25T10:00:00.000Z' };
    expect(versionFront(front, commits)).toEqual({
      sha: 'c3',
      date: '2026-12-25T10:00:00.000Z',
      libelle: '25/12 11:00 · c3',
    });
  });

  it('retient un commit de nouveauté plus récent que le dernier changement du front', () => {
    const front = { sha: 'c0', date: '2026-12-01T10:00:00.000Z' };
    expect(versionFront(front, commits)?.sha).toBe('c2');
  });

  it('renvoie null sans historique', () => {
    expect(versionFront(undefined, [])).toBeNull();
  });
});

describe('genererModule', () => {
  it('écrit la version et le journal', () => {
    const source = genererModule({ sha: 'c3', date: 'd', libelle: 'l' }, [
      { date: 'd', textes: ['Un'] },
    ]);
    expect(source).toContain('export const VERSION_FRONT: VersionFront = {"sha":"c3"');
    expect(source).toContain('"Un"');
  });

  it('écrit une version « dev » sans historique', () => {
    expect(genererModule(null, [])).toContain('{"sha":"dev","date":null,"libelle":"dev"}');
  });
});

describe('horodaterNgsw', () => {
  it('remplace le timestamp et laisse le reste intact', () => {
    const avant = JSON.stringify({ configVersion: 1, timestamp: 123, hashTable: { '/a': 'h' } });
    const apres = JSON.parse(horodaterNgsw(avant, '2026-12-25T10:00:00.000Z'));
    expect(apres).toEqual({
      configVersion: 1,
      timestamp: Date.parse('2026-12-25T10:00:00.000Z'),
      hashTable: { '/a': 'h' },
    });
  });

  it('donne le même manifeste pour deux builds du même front', () => {
    const date = '2026-12-25T10:00:00.000Z';
    const build1 = JSON.stringify({ timestamp: 1, hashTable: { '/a': 'h' } });
    const build2 = JSON.stringify({ timestamp: 2, hashTable: { '/a': 'h' } });
    expect(horodaterNgsw(build1, date)).toBe(horodaterNgsw(build2, date));
  });
});
