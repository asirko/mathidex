import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { CollectionPartagee } from '../data/collections/collections.models';
import { CollectionsService } from '../data/collections/collections.service';
import { AuthService } from './auth.service';
import { CollectionActiveService, cleCollectionRetenue } from './collection-active.service';

const mathis: CollectionPartagee = { id: 'm', name: 'Mathis', role: 'editor' };
const zoe: CollectionPartagee = { id: 'z', name: 'Zoé', role: 'viewer' };
const moi: CollectionPartagee = { id: 'p', name: 'Papa', role: 'owner' };

describe('CollectionActiveService', () => {
  let connecte: ReturnType<typeof signal<boolean>>;
  let utilisateur: ReturnType<typeof signal<{ uid: string } | null>>;
  let mesCollections: ReturnType<typeof vi.fn>;

  function creer(): CollectionActiveService {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { connecte, utilisateur } },
        { provide: CollectionsService, useValue: { mesCollections } },
      ],
    });
    return TestBed.inject(CollectionActiveService);
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
    connecte = signal(true);
    utilisateur = signal({ uid: 'u1' });
    mesCollections = vi.fn(async () => [mathis, zoe]);
  });

  afterEach(() => localStorage.clear());

  it("ouvre la collection dont on est propriétaire, sans bandeau", async () => {
    mesCollections.mockResolvedValue([mathis, moi, zoe]);
    const service = creer();
    await service.assurerChargement();
    expect(mesCollections).toHaveBeenCalledWith('u1');
    expect(service.etat()).toBe('pret');
    expect(service.active()).toEqual(moi);
    expect(service.bandeau()).toBeNull();
    expect(service.estProprietaire()).toBe(true);
    expect(service.peutModifier()).toBe(true);
  });

  it('ouvre la seule collection, avec le bandeau de son rôle', async () => {
    mesCollections.mockResolvedValue([zoe]);
    const service = creer();
    await service.assurerChargement();
    expect(service.active()).toEqual(zoe);
    expect(service.bandeau()).toBe('Tu regardes la collection de Zoé');
    expect(service.peutModifier()).toBe(false);
    expect(service.estProprietaire()).toBe(false);
  });

  it("laisse choisir parmi plusieurs collections, puis retient le choix", async () => {
    const service = creer();
    await service.assurerChargement();
    expect(service.active()).toBeNull();
    expect(service.choisir('inconnue')).toBe(false);

    expect(service.choisir('m')).toBe(true);
    expect(service.active()).toEqual(mathis);
    expect(service.bandeau()).toBe('Tu modifies la collection de Mathis');
    expect(JSON.parse(localStorage.getItem(cleCollectionRetenue('u1'))!)).toEqual(mathis);
  });

  it('ne recharge pas pour le même utilisateur', async () => {
    const service = creer();
    await Promise.all([service.assurerChargement(), service.assurerChargement()]);
    await service.assurerChargement();
    expect(mesCollections).toHaveBeenCalledTimes(1);
  });

  /** Laisse les promesses en attente se résoudre. */
  const attendre = () => new Promise((r) => setTimeout(r));

  it('rouvre la collection retenue sans attendre le serveur, puis relit la liste', async () => {
    localStorage.setItem(cleCollectionRetenue('u1'), JSON.stringify(zoe));
    let repondre!: (c: CollectionPartagee[]) => void;
    mesCollections.mockReturnValue(new Promise((r) => (repondre = r)));
    const service = creer();
    await service.assurerChargement();
    expect(service.etat()).toBe('pret');
    expect(service.active()).toEqual(zoe);
    expect(service.collections()).toEqual([zoe]);
    expect(mesCollections).toHaveBeenCalledWith('u1');

    const avant = service.active();
    repondre([mathis, moi, { ...zoe }]);
    await attendre();
    expect(service.collections()).toHaveLength(3);
    // Même collection : le signal ne change pas (l'écoute des cartes n'est pas relancée).
    expect(service.active()).toBe(avant);
  });

  it("quitte une collection retenue dont on n'est plus membre, une fois la liste relue", async () => {
    localStorage.setItem(cleCollectionRetenue('u1'), JSON.stringify(zoe));
    mesCollections.mockResolvedValue([mathis, moi]);
    const service = creer();
    await service.assurerChargement();
    await attendre();
    expect(service.active()).toEqual(moi);
  });

  it('oublie la collection retenue supprimée quand il faut choisir (ADR 0045)', async () => {
    const supprimee: CollectionPartagee = { id: 'x', name: 'Supprimée', role: 'owner' };
    localStorage.setItem(cleCollectionRetenue('u1'), JSON.stringify(supprimee));
    const service = creer();
    await service.assurerChargement();
    await attendre();
    expect(service.active()).toBeNull();
    expect(localStorage.getItem(cleCollectionRetenue('u1'))).toBeNull();
  });

  it('suit le nouveau rôle dans la collection retenue', async () => {
    localStorage.setItem(cleCollectionRetenue('u1'), JSON.stringify(mathis));
    let repondre!: (c: CollectionPartagee[]) => void;
    mesCollections.mockReturnValue(new Promise((r) => (repondre = r)));
    const service = creer();
    await service.assurerChargement();
    expect(service.peutModifier()).toBe(true);
    repondre([{ ...mathis, role: 'viewer' }, zoe]);
    await attendre();
    expect(service.peutModifier()).toBe(false);
    expect(JSON.parse(localStorage.getItem(cleCollectionRetenue('u1'))!).role).toBe('viewer');
  });

  it('hors ligne, rouvre la collection retenue', async () => {
    localStorage.setItem(cleCollectionRetenue('u1'), JSON.stringify(mathis));
    mesCollections.mockRejectedValue({ code: 'unavailable' });
    const service = creer();
    await service.assurerChargement();
    await attendre();
    expect(service.etat()).toBe('pret');
    expect(service.active()).toEqual(mathis);
    expect(service.collections()).toEqual([mathis]);
  });

  it('sans collection retenue, signale l\'erreur et permet de réessayer', async () => {
    mesCollections.mockRejectedValueOnce({ code: 'unavailable' });
    const service = creer();
    await service.assurerChargement();
    expect(service.etat()).toBe('erreur');
    expect(service.active()).toBeNull();

    await service.assurerChargement();
    expect(mesCollections).toHaveBeenCalledTimes(2);
    expect(service.etat()).toBe('pret');
    expect(service.collections()).toEqual([mathis, zoe]);
  });

  it('sans aucune collection : prêt, rien à ouvrir', async () => {
    mesCollections.mockResolvedValue([]);
    const service = creer();
    await service.assurerChargement();
    expect(service.etat()).toBe('pret');
    expect(service.active()).toBeNull();
    expect(service.collections()).toEqual([]);
  });

  it('recharger garde la collection ouverte si elle est toujours là', async () => {
    const service = creer();
    await service.assurerChargement();
    service.choisir('z');
    mesCollections.mockResolvedValue([mathis, moi, zoe]);
    await service.recharger();
    expect(service.active()).toEqual(zoe);
    expect(service.collections()).toHaveLength(3);
  });

  it('repart de zéro pour un autre utilisateur', async () => {
    const service = creer();
    await service.assurerChargement();
    service.choisir('m');

    utilisateur.set({ uid: 'u2' });
    mesCollections.mockResolvedValue([zoe]);
    await service.assurerChargement();
    expect(mesCollections).toHaveBeenLastCalledWith('u2');
    expect(service.active()).toEqual(zoe);
  });

  it('se vide quand personne n\'est connecté', async () => {
    const service = creer();
    await service.assurerChargement();
    service.choisir('m');
    connecte.set(false);
    await service.assurerChargement();
    expect(service.etat()).toBe('inactif');
    expect(service.active()).toBeNull();
    expect(service.collections()).toEqual([]);
  });

  it('oublier efface la collection retenue', async () => {
    const service = creer();
    await service.assurerChargement();
    service.choisir('m');
    service.oublier();
    expect(localStorage.getItem(cleCollectionRetenue('u1'))).toBeNull();
    expect(service.active()).toBeNull();
  });
});
