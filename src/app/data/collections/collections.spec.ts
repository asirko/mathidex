import { TestBed } from '@angular/core/testing';

import {
  LIBELLES_ROLE,
  collectionAOuvrir,
  confirmeNom,
  nomCollectionValide,
  planSuppression,
  estRole,
  peutModifier,
  texteBandeau,
  trierCollections,
  versCollectionPartagee,
} from './collections.models';
import { COLLECTIONS_FIRESTORE, CollectionsService, NomInvalide } from './collections.service';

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

  it('partage une lecture en cours pour le même utilisateur, relit ensuite', async () => {
    let repondre!: (docs: unknown[]) => void;
    const lireMesCollections = vi.fn(
      (uid: string) =>
        uid === 'moi' ? new Promise<unknown[]>((r) => (repondre = r)) : Promise.resolve([]),
    );
    TestBed.configureTestingModule({
      providers: [{ provide: COLLECTIONS_FIRESTORE, useValue: { lireMesCollections } }],
    });
    const service = TestBed.inject(CollectionsService);

    const a = service.mesCollections('moi');
    const b = service.mesCollections('moi');
    await service.mesCollections('autre');
    expect(lireMesCollections).toHaveBeenCalledTimes(2);

    repondre([{ id: 'm', donnees: { name: 'Mathis', members: { moi: 'owner' } } }]);
    expect(await a).toEqual(await b);
    void service.mesCollections('moi');
    expect(lireMesCollections).toHaveBeenCalledTimes(3);
  });

  it('relit après une lecture en échec', async () => {
    const lireMesCollections = vi
      .fn()
      .mockRejectedValueOnce({ code: 'unavailable' })
      .mockResolvedValueOnce([]);
    TestBed.configureTestingModule({
      providers: [{ provide: COLLECTIONS_FIRESTORE, useValue: { lireMesCollections } }],
    });
    const service = TestBed.inject(CollectionsService);
    await expect(service.mesCollections('moi')).rejects.toEqual({ code: 'unavailable' });
    await expect(service.mesCollections('moi')).resolves.toEqual([]);
  });
});

describe('collection à ouvrir (ADR 0017)', () => {
  const mathis = { id: 'm', name: 'Mathis', role: 'editor' } as const;
  const zoe = { id: 'z', name: 'Zoé', role: 'viewer' } as const;
  const moi = { id: 'p', name: 'Papa', role: 'owner' } as const;

  it('préfère la collection retenue, puis la sienne, puis la seule', () => {
    expect(collectionAOuvrir([mathis, moi, zoe], 'z')).toBe(zoe);
    expect(collectionAOuvrir([mathis, moi, zoe], 'disparue')).toBe(moi);
    expect(collectionAOuvrir([mathis, moi, zoe], null)).toBe(moi);
    expect(collectionAOuvrir([zoe], null)).toBe(zoe);
  });

  it('demande un choix entre plusieurs collections qui ne sont pas les siennes', () => {
    expect(collectionAOuvrir([mathis, zoe], null)).toBeNull();
    expect(collectionAOuvrir([], null)).toBeNull();
  });

  it('affiche le bandeau seulement hors de sa propre collection', () => {
    expect(texteBandeau(moi)).toBeNull();
    expect(texteBandeau(null)).toBeNull();
    expect(texteBandeau(mathis)).toBe('Tu modifies la collection de Mathis');
    expect(texteBandeau(zoe)).toBe('Tu regardes la collection de Zoé');
  });

  it('a un libellé français pour chaque rôle', () => {
    expect(LIBELLES_ROLE).toEqual({ owner: 'Propriétaire', editor: 'Éditeur', viewer: 'Lecteur' });
  });
});

describe('gestion des collections : fonctions pures (ADR 0045)', () => {
  it('valide un nom de 1 à 100 caractères, sans espaces autour', () => {
    expect(nomCollectionValide('  Mathis  ')).toBe('Mathis');
    expect(nomCollectionValide('   ')).toBeNull();
    expect(nomCollectionValide('x'.repeat(100))).toHaveLength(100);
    expect(nomCollectionValide('x'.repeat(101))).toBeNull();
  });

  it('confirme la suppression quand on retape le nom (casse et espaces ignorés)', () => {
    expect(confirmeNom('collection  de mathis ', 'Collection de Mathis')).toBe(true);
    expect(confirmeNom('Collection de Math', 'Collection de Mathis')).toBe(false);
    expect(confirmeNom('', '')).toBe(false);
  });

  it('met la collection seule dans un lot quand il n’y a rien d’autre', () => {
    expect(planSuppression([], [])).toEqual([{ cartes: [], invitations: [], collection: true }]);
  });

  it('commence par les invitations, puis les cartes, la collection à la fin', () => {
    expect(planSuppression(['c1', 'c2'], ['j1'])).toEqual([
      { cartes: ['c1', 'c2'], invitations: ['j1'], collection: true },
    ]);
  });

  it('découpe en lots d’au plus « taille » écritures, collection comprise', () => {
    const lots = planSuppression(['c1', 'c2', 'c3', 'c4'], ['j1'], 2);
    expect(lots).toEqual([
      { cartes: ['c1'], invitations: ['j1'], collection: false },
      { cartes: ['c2', 'c3'], invitations: [], collection: false },
      { cartes: ['c4'], invitations: [], collection: true },
    ]);
    // Exactement « taille » écritures : la collection part dans un lot à elle.
    expect(planSuppression(['c1', 'c2'], [], 2)).toEqual([
      { cartes: ['c1', 'c2'], invitations: [], collection: false },
      { cartes: [], invitations: [], collection: true },
    ]);
  });
});

describe('CollectionsService : gestion (ADR 0045)', () => {
  function service(api: Record<string, unknown>) {
    TestBed.configureTestingModule({
      providers: [{ provide: COLLECTIONS_FIRESTORE, useValue: api }],
    });
    return TestBed.inject(CollectionsService);
  }

  it('renomme avec le nom nettoyé, refuse un nom vide sans écrire', async () => {
    const renommer = vi.fn(async () => undefined);
    const collections = service({ renommer });
    await expect(collections.renommer('c1', '  Zoé ')).resolves.toBe('Zoé');
    expect(renommer).toHaveBeenCalledWith('c1', 'Zoé');
    await expect(collections.renommer('c1', '  ')).rejects.toBeInstanceOf(NomInvalide);
    expect(renommer).toHaveBeenCalledTimes(1);
  });

  it('quitte une collection', async () => {
    const quitter = vi.fn(async () => undefined);
    await service({ quitter }).quitter('c1', 'moi');
    expect(quitter).toHaveBeenCalledWith('c1', 'moi');
  });

  it('supprime invitations, cartes et collection, lot après lot', async () => {
    const supprimerLot = vi.fn(async () => undefined);
    const collections = service({
      lireIdCartes: async () => Array.from({ length: 600 }, (_, i) => `c${i}`),
      lireInvitationsEnAttente: vi.fn(async () => ['j1']),
      supprimerLot,
    });
    await collections.supprimer('c1', 'moi');
    expect(supprimerLot).toHaveBeenCalledTimes(2);
    const lots = supprimerLot.mock.calls.map((appel) => (appel as unknown[])[1]);
    expect(lots[0]).toMatchObject({ invitations: ['j1'], collection: false });
    expect(lots[1]).toMatchObject({ collection: true });
  });

  it('s’arrête au premier lot refusé, sans supprimer la collection', async () => {
    const supprimerLot = vi.fn().mockRejectedValueOnce({ code: 'unavailable' });
    const collections = service({
      lireIdCartes: async () => Array.from({ length: 600 }, (_, i) => `c${i}`),
      lireInvitationsEnAttente: async () => [],
      supprimerLot,
    });
    await expect(collections.supprimer('c1', 'moi')).rejects.toEqual({ code: 'unavailable' });
    expect(supprimerLot).toHaveBeenCalledTimes(1);
  });
});
