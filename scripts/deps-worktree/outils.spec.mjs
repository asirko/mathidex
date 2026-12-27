import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  ErreurUsage,
  analyserArguments,
  cheminsWorktrees,
  cleDeps,
  dossiersInutilises,
  memeChemin,
  partageComplet,
  planRelier,
  racineDeps,
} from './outils.mjs';

describe('analyserArguments', () => {
  it('relie par défaut', () => {
    expect(analyserArguments([])).toEqual({ mode: 'relier' });
  });

  it('reconnaît chaque option', () => {
    expect(analyserArguments(['--remplacer'])).toEqual({ mode: 'remplacer' });
    expect(analyserArguments(['--local'])).toEqual({ mode: 'local' });
    expect(analyserArguments(['--delier'])).toEqual({ mode: 'delier' });
    expect(analyserArguments(['--nettoyer'])).toEqual({ mode: 'nettoyer' });
    expect(analyserArguments(['--aide'])).toEqual({ mode: 'aide' });
  });

  it('refuse une option inconnue ou plusieurs options', () => {
    expect(() => analyserArguments(['--force'])).toThrow(ErreurUsage);
    expect(() => analyserArguments(['--local', '--nettoyer'])).toThrow(ErreurUsage);
  });
});

describe('cleDeps', () => {
  const base = { lock: '{"a":1}', plateforme: 'win32', arch: 'x64', versionNode: 'v24.3.0' };

  it('combine empreinte du lockfile, plateforme, architecture et Node majeur', () => {
    expect(cleDeps(base)).toMatch(/^[0-9a-f]{16}-win32-x64-node24$/);
  });

  it('est stable et ne dépend pas de la version mineure de Node', () => {
    expect(cleDeps(base)).toBe(cleDeps({ ...base, versionNode: 'v24.9.1' }));
  });

  it('change avec le lockfile, la plateforme ou Node majeur', () => {
    const cle = cleDeps(base);
    expect(cleDeps({ ...base, lock: '{"a":2}' })).not.toBe(cle);
    expect(cleDeps({ ...base, plateforme: 'linux' })).not.toBe(cle);
    expect(cleDeps({ ...base, versionNode: 'v26.0.0' })).not.toBe(cle);
  });
});

describe('racineDeps', () => {
  it('utilise ~/.cache/mathidex/deps par défaut', () => {
    expect(racineDeps({ env: {}, home: '/home/x' })).toBe(join('/home/x', '.cache', 'mathidex', 'deps'));
  });

  it('respecte MATHIDEX_DEPS_DIR', () => {
    expect(memeChemin(racineDeps({ env: { MATHIDEX_DEPS_DIR: '/ailleurs' }, home: '/h' }), '/ailleurs')).toBe(true);
  });
});

describe('memeChemin', () => {
  it('ignore la casse et le séparateur final', () => {
    expect(memeChemin('C:/Deps/A/', 'c:/deps/a')).toBe(true);
    expect(memeChemin('/a/b', '/a/c')).toBe(false);
  });
});

describe('planRelier', () => {
  const cible = '/deps/k/node_modules';

  it('ne fait rien si la jonction pointe déjà au bon endroit', () => {
    expect(
      planRelier({ local: 'jonction', cibleActuelle: cible, cibleAttendue: cible, partagePret: true }),
    ).toEqual([]);
  });

  it('installe puis relie quand rien n’existe', () => {
    expect(planRelier({ local: 'absent', cibleAttendue: cible, partagePret: false })).toEqual([
      'installer-partage',
      'creer-jonction',
    ]);
  });

  it('relie seulement quand le partage existe déjà', () => {
    expect(planRelier({ local: 'absent', cibleAttendue: cible, partagePret: true })).toEqual(['creer-jonction']);
  });

  it('remplace une jonction vers un ancien lockfile ou cassée', () => {
    expect(
      planRelier({ local: 'jonction', cibleActuelle: '/deps/old/node_modules', cibleAttendue: cible, partagePret: true }),
    ).toEqual(['retirer-jonction', 'creer-jonction']);
    expect(planRelier({ local: 'jonction', cibleActuelle: null, cibleAttendue: cible, partagePret: false })).toEqual([
      'installer-partage',
      'retirer-jonction',
      'creer-jonction',
    ]);
  });

  it('réinstalle un partage vidé, même si la jonction pointe au bon endroit', () => {
    expect(
      planRelier({ local: 'jonction', cibleActuelle: cible, cibleAttendue: cible, partagePret: false }),
    ).toEqual(['installer-partage', 'retirer-jonction', 'creer-jonction']);
  });

  it('refuse de supprimer un vrai dossier sans --remplacer', () => {
    expect(planRelier({ local: 'dossier', cibleAttendue: cible, partagePret: true })).toEqual(['refuser']);
    expect(planRelier({ local: 'dossier', cibleAttendue: cible, partagePret: true, remplacer: true })).toEqual([
      'supprimer-dossier',
      'creer-jonction',
    ]);
  });
});

describe('partageComplet', () => {
  const inventaire = JSON.stringify({ packages: { 'node_modules/a': {}, 'node_modules/@b/c': {} } });

  it('accepte une installation dont tous les paquets sont là', () => {
    expect(partageComplet(inventaire, () => true)).toBe(true);
  });

  it('refuse un dossier vidé, en tout ou en partie', () => {
    expect(partageComplet(null, () => true)).toBe(false);
    expect(partageComplet(inventaire, (p) => p !== 'node_modules/@b/c/package.json')).toBe(false);
  });

  it('refuse un inventaire illisible ou vide', () => {
    expect(partageComplet('{', () => true)).toBe(false);
    expect(partageComplet('{}', () => true)).toBe(false);
  });
});

describe('dossiersInutilises', () => {
  it('garde les dossiers utilisés et ignore les installations en cours', () => {
    const racine = '/deps';
    expect(
      dossiersInutilises({
        dossiers: ['a', 'b', '.tmp-c-12'],
        ciblesUtilisees: [join(racine, 'a', 'node_modules')],
        racine,
      }),
    ).toEqual(['b']);
  });
});

describe('cheminsWorktrees', () => {
  it('lit la sortie porcelain de git worktree list', () => {
    const sortie = 'worktree C:/r\r\nHEAD abc\r\nbranch refs/heads/main\r\n\r\nworktree C:/r/.claude/worktrees/x\r\nHEAD def\r\n';
    expect(cheminsWorktrees(sortie)).toEqual(['C:/r', 'C:/r/.claude/worktrees/x']);
  });
});
