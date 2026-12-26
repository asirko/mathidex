import {
  SuiviLignes,
  VALIDITE_SYNCHRO_MS,
  cleSynchro,
  ecrireSynchro,
  lireSynchro,
  oublierSynchros,
} from './synchro-cartes';

const MAINTENANT = new Date(2026, 11, 26, 20).getTime();

describe('état de synchronisation', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('relit ce qui a été retenu, repère 0 compris', () => {
    ecrireSynchro('m', { repere: 1234, synchroLe: MAINTENANT });
    expect(lireSynchro('m', MAINTENANT)).toEqual({ repere: 1234, synchroLe: MAINTENANT });
    ecrireSynchro('m', { repere: 0, synchroLe: MAINTENANT });
    expect(lireSynchro('m', MAINTENANT)).toEqual({ repere: 0, synchroLe: MAINTENANT });
  });

  it('demande une relecture complète sans état, avec un état illisible ou trop vieux', () => {
    expect(lireSynchro('m', MAINTENANT)).toBeNull();
    localStorage.setItem(cleSynchro('m'), 'pas du json');
    expect(lireSynchro('m', MAINTENANT)).toBeNull();
    localStorage.setItem(cleSynchro('m'), JSON.stringify({ repere: '12' }));
    expect(lireSynchro('m', MAINTENANT)).toBeNull();

    const ancienne = MAINTENANT - VALIDITE_SYNCHRO_MS;
    ecrireSynchro('m', { repere: 1, synchroLe: ancienne });
    expect(lireSynchro('m', MAINTENANT)).not.toBeNull();
    expect(lireSynchro('m', MAINTENANT + 1)).toBeNull();
  });

  it('oublie toutes les collections, et rien d’autre', () => {
    ecrireSynchro('a', { repere: 1, synchroLe: MAINTENANT });
    ecrireSynchro('b', { repere: 2, synchroLe: MAINTENANT });
    localStorage.setItem('mathidex.autre', 'x');
    oublierSynchros();
    expect(lireSynchro('a', MAINTENANT)).toBeNull();
    expect(lireSynchro('b', MAINTENANT)).toBeNull();
    expect(localStorage.getItem('mathidex.autre')).toBe('x');
  });
});

describe('SuiviLignes', () => {
  const ligne = (jour: number, maj?: number) => ({
    addedAt: new Date(2026, 11, jour),
    ...(maj !== undefined && { updatedAt: new Date(maj) }),
  });

  it('range les lignes des plus récentes aux plus anciennes, puis par id', () => {
    const suivi = new SuiviLignes();
    suivi.appliquer([
      { type: 'ajout', id: 'b', donnees: ligne(1) },
      { type: 'ajout', id: 'c', donnees: ligne(3) },
      { type: 'ajout', id: 'a', donnees: ligne(1) },
    ]);
    expect(suivi.ids()).toEqual(['c', 'a', 'b']);
  });

  it('suit les ajouts et les retraits, et garde la même liste si rien ne bouge', () => {
    const suivi = new SuiviLignes();
    suivi.appliquer([{ type: 'ajout', id: 'a', donnees: ligne(1) }]);
    const avant = suivi.ids();
    suivi.appliquer([{ type: 'modif', id: 'a', donnees: { ...ligne(1), quantity: 2 } }]);
    expect(suivi.ids()).toBe(avant);

    suivi.appliquer([
      { type: 'ajout', id: 'b', donnees: ligne(2) },
      { type: 'retrait', id: 'a' },
    ]);
    expect(suivi.ids()).toEqual(['b']);
  });

  it('retient le plus grand updatedAt, sans compter un horodatage encore à fixer', () => {
    const suivi = new SuiviLignes();
    expect(suivi.repere).toBe(0);
    suivi.appliquer([
      { type: 'ajout', id: 'a', donnees: ligne(1, 500) },
      { type: 'ajout', id: 'b', donnees: ligne(2) },
      { type: 'ajout', id: 'c', donnees: { ...ligne(3), updatedAt: null } },
    ]);
    expect(suivi.repere).toBe(500);
    suivi.appliquer([{ type: 'modif', id: 'b', donnees: ligne(2, 300) }]);
    expect(suivi.repere).toBe(500);
    suivi.appliquer([{ type: 'modif', id: 'b', donnees: ligne(2, 900) }]);
    expect(suivi.repere).toBe(900);
  });
});
