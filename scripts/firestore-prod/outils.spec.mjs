import { describe, expect, it } from 'vitest';

import {
  ErreurUsage,
  LIMITE_PAR_DEFAUT,
  analyserArguments,
  analyserFiltre,
  cheminCle,
  depuisJson,
  segments,
  typeChemin,
  verifierCle,
  versJson,
} from './outils.mjs';

describe('chemins', () => {
  it('découpe en segments et ignore les barres en trop', () => {
    expect(segments('/collections//abc/')).toEqual(['collections', 'abc']);
  });

  it('refuse un chemin vide ou avec . ou ..', () => {
    expect(() => segments('')).toThrow(ErreurUsage);
    expect(() => segments('a/../b')).toThrow(ErreurUsage);
  });

  it('document si nombre pair de segments', () => {
    expect(typeChemin('invitations/abc')).toBe('document');
    expect(typeChemin('collections/x/cards')).toBe('collection');
  });
});

describe('analyserArguments', () => {
  it("sans commande : l'aide", () => {
    expect(analyserArguments([])).toEqual({ commande: 'aide' });
    expect(analyserArguments(['lire', 'x', '--aide'])).toEqual({ commande: 'aide' });
  });

  it('lire un document', () => {
    expect(analyserArguments(['lire', 'admins/uid'])).toMatchObject({
      commande: 'lire',
      chemin: 'admins/uid',
      type: 'document',
      limite: LIMITE_PAR_DEFAUT,
    });
  });

  it('lire une collection avec limite et filtre', () => {
    expect(
      analyserArguments(['lire', 'invitations', '--limite', '5', '--ou', 'usedBy==null']),
    ).toMatchObject({ type: 'collection', limite: 5, ou: { champ: 'usedBy', valeur: null } });
  });

  it('écrire : chemin de document et objet JSON', () => {
    expect(analyserArguments(['ecrire', 'a/b', '{"x":1}', '--remplacer'])).toMatchObject({
      commande: 'ecrire',
      donnees: { x: 1 },
      remplacer: true,
    });
  });

  it.each([
    [['inconnue', 'a/b']],
    [['ecrire', 'collections']],
    [['supprimer', 'collections']],
    [['ecrire', 'a/b']],
    [['ecrire', 'a/b', 'pas du json']],
    [['ecrire', 'a/b', '[1]']],
    [['lire', 'a/b', '--ou', 'x==1']],
    [['lire', 'a', '--limite', '0']],
    [['lire', 'a', '--force']],
    [['lire', 'a/b', 'en-trop']],
  ])('refuse %j', (argv) => {
    expect(() => analyserArguments(argv)).toThrow(ErreurUsage);
  });
});

describe('analyserFiltre', () => {
  it('lit la valeur en JSON, sinon en texte', () => {
    expect(analyserFiltre('kind=="member"')).toEqual({ champ: 'kind', valeur: 'member' });
    expect(analyserFiltre('kind==member')).toEqual({ champ: 'kind', valeur: 'member' });
    expect(analyserFiltre('n==3')).toEqual({ champ: 'n', valeur: 3 });
    expect(() => analyserFiltre('==x')).toThrow(ErreurUsage);
  });
});

describe('cheminCle', () => {
  it('variable d’environnement, sinon ~/.mathidex', () => {
    expect(cheminCle('lecture', { MATHIDEX_CLE_LECTURE: ' /k.json ' }, '/maison')).toBe('/k.json');
    expect(cheminCle('ecriture', {}, '/maison').replace(/\\/g, '/')).toBe(
      '/maison/.mathidex/claude-ecriture.json',
    );
  });
});

describe('verifierCle', () => {
  const cle = { type: 'service_account', client_email: 'x@y', project_id: 'mathidex-5c8e4' };

  it('accepte une clé de compte de service de ce projet', () => {
    expect(verifierCle(cle, 'lecture')).toBe(cle);
  });

  it('refuse un autre projet ou un autre type de clé', () => {
    expect(() => verifierCle({ ...cle, project_id: 'autre' }, 'lecture')).toThrow(/autre/);
    expect(() => verifierCle({ type: 'authorized_user' }, 'lecture')).toThrow(ErreurUsage);
  });
});

describe('versJson / depuisJson', () => {
  class Ts {
    constructor(d) {
      this.d = d;
    }
    toDate() {
      return this.d;
    }
  }
  const estDate = (v) => v instanceof Ts;
  const fabriques = {
    date: (d) => ({ ts: d.toISOString() }),
    maintenant: () => 'SERVEUR',
    supprimer: () => 'SUPPRIMER',
  };

  it('convertit dates et références, en profondeur', () => {
    const valeur = {
      a: new Ts(new Date('2026-12-24T10:00:00Z')),
      b: [{ c: null }],
      r: { path: 'x/y', ref: true },
    };
    expect(versJson(valeur, estDate, (v) => v?.ref === true)).toEqual({
      a: { $date: '2026-12-24T10:00:00.000Z' },
      b: [{ c: null }],
      r: { $ref: 'x/y' },
    });
  });

  it('reconnaît $date, $maintenant et $supprimer', () => {
    expect(
      depuisJson(
        { d: { $date: '2026-12-24T10:00:00Z' }, m: '$maintenant', s: '$supprimer', n: { x: 1 } },
        fabriques,
      ),
    ).toEqual({ d: { ts: '2026-12-24T10:00:00.000Z' }, m: 'SERVEUR', s: 'SUPPRIMER', n: { x: 1 } });
  });

  it('refuse une date invalide', () => {
    expect(() => depuisJson({ d: { $date: 'hier' } }, fabriques)).toThrow(ErreurUsage);
  });
});
