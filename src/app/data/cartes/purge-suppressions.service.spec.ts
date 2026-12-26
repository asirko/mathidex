import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionPartagee } from '../collections/collections.models';
import { CollectionRepository } from './collection-repository';
import { PLAFOND_ECRITURES, cleEcrituresDuJour } from './ecritures-du-jour';
import {
  DELAI_PURGE_JOURS,
  PurgeSuppressionsService,
  TAILLE_LOT_PURGE,
  cleDernierePurge,
} from './purge-suppressions.service';

const MATIN = new Date(2026, 11, 23, 8);
const SOIR = new Date(2026, 11, 23, 20);
const LENDEMAIN = new Date(2026, 11, 24, 8);

const mathis: CollectionPartagee = { id: 'm', name: 'Mathis', role: 'owner' };
const ids = (n: number) => Array.from({ length: n }, (_, i) => `c${i}`);

describe('PurgeSuppressionsService', () => {
  let active: ReturnType<typeof signal<CollectionPartagee | null>>;
  let supprimeesAvant: ReturnType<typeof vi.fn>;
  let effacer: ReturnType<typeof vi.fn>;
  let service: PurgeSuppressionsService;

  beforeEach(() => {
    localStorage.clear();
    active = signal<CollectionPartagee | null>(mathis);
    supprimeesAvant = vi.fn(async (): Promise<string[]> => ids(3));
    effacer = vi.fn(async () => undefined);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CollectionActiveService,
          useValue: { active, estProprietaire: computed(() => active()?.role === 'owner') },
        },
        { provide: CollectionRepository, useValue: { supprimeesAvant, effacer } },
      ],
    });
    service = TestBed.inject(PurgeSuppressionsService);
  });

  afterEach(() => localStorage.clear());

  it(`efface les lignes supprimées depuis plus de ${DELAI_PURGE_JOURS} jours`, async () => {
    await expect(service.purger('m', SOIR)).resolves.toEqual({ statut: 'termine', effacees: 3 });
    const avant: Date = supprimeesAvant.mock.calls[0][1];
    expect(SOIR.getTime() - avant.getTime()).toBe(DELAI_PURGE_JOURS * 24 * 3600 * 1000);
    expect(effacer).toHaveBeenCalledWith('m', ids(3));
    expect(JSON.parse(localStorage.getItem(cleEcrituresDuJour('m'))!).n).toBe(3);
  });

  it(`efface par lots de ${TAILLE_LOT_PURGE}`, async () => {
    supprimeesAvant.mockResolvedValueOnce(ids(TAILLE_LOT_PURGE + 1));
    await service.purger('m', SOIR);
    expect(effacer.mock.calls.map(([, lot]) => lot.length)).toEqual([TAILLE_LOT_PURGE, 1]);
  });

  it('ne repasse pas le même jour, mais le lendemain', async () => {
    await service.purger('m', MATIN);
    await expect(service.purger('m', SOIR)).resolves.toEqual({ statut: 'inutile' });
    await service.purger('m', LENDEMAIN);
    expect(supprimeesAvant).toHaveBeenCalledTimes(2);
  });

  it('ne fait rien pour un éditeur ou un lecteur', async () => {
    active.set({ id: 'm', name: 'Mathis', role: 'editor' });
    await expect(service.purger('m', SOIR)).resolves.toEqual({ statut: 'inutile' });
    expect(supprimeesAvant).not.toHaveBeenCalled();
  });

  it('s’arrête au plafond d’écritures du jour, partagé avec le passage des prix', async () => {
    localStorage.setItem(
      cleEcrituresDuJour('m'),
      JSON.stringify({ jour: MATIN.toISOString(), n: PLAFOND_ECRITURES - 2 }),
    );
    await expect(service.purger('m', SOIR)).resolves.toEqual({ statut: 'plafond', effacees: 2 });
    expect(effacer).toHaveBeenCalledWith('m', ['c0', 'c1']);
    expect(localStorage.getItem(cleDernierePurge('m'))).toBeNull();
  });

  it('ne retient pas une purge interrompue par une erreur', async () => {
    effacer.mockRejectedValueOnce(new Error('permission-denied'));
    await expect(service.purger('m', SOIR)).resolves.toEqual({ statut: 'interrompu', effacees: 0 });
    expect(localStorage.getItem(cleDernierePurge('m'))).toBeNull();
  });
});
