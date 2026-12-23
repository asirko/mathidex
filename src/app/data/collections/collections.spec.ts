import { TestBed } from '@angular/core/testing';

import {
  estRole,
  peutModifier,
  trierCollections,
  versCollectionPartagee,
} from './collections.models';
import { COLLECTIONS_FIRESTORE, CollectionsService } from './collections.service';

describe('modèle des collections', () => {
  it('reconnaît les trois rôles, et seulement eux', () => {
    expect(['owner', 'editor', 'viewer'].every(estRole)).toBe(true);
    expect(estRole('admin')).toBe(false);
    expect(estRole('Owner')).toBe(false);
    expect(estRole(undefined)).toBe(false);
  });

  it('seuls owner et editor modifient les cartes', () => {
    expect(peutModifier('owner')).toBe(true);
    expect(peutModifier('editor')).toBe(true);
    expect(peutModifier('viewer')).toBe(false);
  });

  it("convertit un document avec le rôle de l'utilisateur", () => {
    const donnees = { name: 'Mathis', members: { moi: 'viewer', autre: 'owner' } };
    expect(versCollectionPartagee('c1', donnees, 'moi')).toEqual({
      id: 'c1',
      name: 'Mathis',
      role: 'viewer',
    });
  });

  it("rejette un document mal formé ou sans rôle valide pour l'utilisateur", () => {
    expect(versCollectionPartagee('c1', null, 'moi')).toBeNull();
    expect(versCollectionPartagee('c1', { name: 'X' }, 'moi')).toBeNull();
    expect(versCollectionPartagee('c1', { members: { autre: 'owner' } }, 'moi')).toBeNull();
    expect(versCollectionPartagee('c1', { members: { moi: 'admin' } }, 'moi')).toBeNull();
  });

  it("reprend l'id quand le nom manque", () => {
    expect(versCollectionPartagee('c1', { members: { moi: 'owner' } }, 'moi')?.name).toBe('c1');
    expect(
      versCollectionPartagee('c1', { name: '  ', members: { moi: 'owner' } }, 'moi')?.name,
    ).toBe('c1');
  });

  it('trie par nom sans tenir compte des accents ni de la casse', () => {
    const tries = trierCollections([
      { id: 'b', name: 'Zoé', role: 'viewer' },
      { id: 'a', name: 'élodie', role: 'owner' },
      { id: 'c', name: 'Mathis', role: 'editor' },
    ]);
    expect(tries.map((c) => c.name)).toEqual(['élodie', 'Mathis', 'Zoé']);
  });
});

describe('CollectionsService', () => {
  it('renvoie les collections valides, triées, avec le rôle de chacune', async () => {
    const lireMesCollections = vi.fn(async () => [
      { id: 'z', donnees: { name: 'Zoé', members: { moi: 'viewer' } } },
      { id: 'casse', donnees: { name: 'Cassée' } },
      { id: 'm', donnees: { name: 'Mathis', members: { moi: 'owner' } } },
    ]);
    TestBed.configureTestingModule({
      providers: [{ provide: COLLECTIONS_FIRESTORE, useValue: { lireMesCollections } }],
    });

    const collections = await TestBed.inject(CollectionsService).mesCollections('moi');

    expect(lireMesCollections).toHaveBeenCalledWith('moi');
    expect(collections).toEqual([
      { id: 'm', name: 'Mathis', role: 'owner' },
      { id: 'z', name: 'Zoé', role: 'viewer' },
    ]);
  });

  it("laisse remonter l'erreur Firestore (refus des règles, réseau)", async () => {
    const refus = { code: 'permission-denied' };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: COLLECTIONS_FIRESTORE,
          useValue: { lireMesCollections: () => Promise.reject(refus) },
        },
      ],
    });
    await expect(TestBed.inject(CollectionsService).mesCollections('moi')).rejects.toBe(refus);
  });
});
