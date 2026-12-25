import { TestBed } from '@angular/core/testing';

import { CLE_VU_LE, NouveautesService, type SourceNouveautes } from './nouveautes.service';

const source: SourceNouveautes = {
  version: { sha: 'abc', date: '2026-12-24T10:00:00.000Z', libelle: 'v' },
  journal: [
    { date: '2026-12-24T10:00:00.000Z', textes: ['Deux'] },
    { date: '2026-12-10T10:00:00.000Z', textes: ['Un'] },
  ],
};

describe('NouveautesService', () => {
  let service: NouveautesService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.resetTestingModule();
    service = TestBed.inject(NouveautesService);
  });

  // Ne rien laisser aux autres fichiers de tests, qui partagent ce localStorage en CI.
  afterEach(() => localStorage.clear());

  it('à la toute première ouverture, ne montre rien et retient la version', () => {
    service.start(source);
    expect(service.textes()).toEqual([]);
    expect(localStorage.getItem(CLE_VU_LE)).toBe('2026-12-24T10:00:00.000Z');
  });

  it('montre les nouveautés et ne retient la version qu’une fois lues', () => {
    localStorage.setItem(CLE_VU_LE, '2026-12-15T00:00:00.000Z');
    service.start(source);
    expect(service.textes()).toEqual(['Deux']);
    expect(localStorage.getItem(CLE_VU_LE)).toBe('2026-12-15T00:00:00.000Z');

    service.lu();
    expect(service.textes()).toEqual([]);
    expect(localStorage.getItem(CLE_VU_LE)).toBe('2026-12-24T10:00:00.000Z');
  });

  it('ne montre plus rien une fois la version vue', () => {
    localStorage.setItem(CLE_VU_LE, '2026-12-24T10:00:00.000Z');
    service.start(source);
    expect(service.textes()).toEqual([]);
  });
});
