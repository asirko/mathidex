import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import type { Mock } from 'vitest';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionCard, DetailsCarte, EstimatedPrice } from '../cartes/collection-card.models';
import { CollectionRepository, EcritureRefusee } from '../cartes/collection-repository';
import { CollectionPartagee } from '../collections/collections.models';
import { PrixEstimeService } from './prix-estime.service';
import { RafraichissementPrixService, cleDernierPassage } from './rafraichissement-prix.service';

const HIER = new Date(2026, 11, 22, 18);
const MATIN = new Date(2026, 11, 23, 8);
const SOIR = new Date(2026, 11, 23, 20);
const LENDEMAIN = new Date(2026, 11, 24, 8);

const mathis: CollectionPartagee = { id: 'm', name: 'Mathis', role: 'owner' };

const estimation = (eur: number, fetchedAt: Date): EstimatedPrice => ({
  eur,
  source: 'cardmarket',
  fetchedAt,
});

const FEU: DetailsCarte = { category: 'Pokémon', rarity: 'Commune', types: ['Feu'] };

function carte(
  id: string,
  estimatedPrice: EstimatedPrice | null,
  /** `null` : carte encore sans détails (ADR 0034). */
  details: DetailsCarte | null = FEU,
): CollectionCard {
  return {
    id: `${id}_normal`,
    tcgdexId: id,
    setId: 'base1',
    localId: '1',
    name: id,
    imageUrl: '',
    variant: 'normal',
    quantity: 1,
    addedAt: HIER,
    estimatedPrice,
    priceHistory: estimatedPrice
      ? [{ eur: estimatedPrice.eur, date: estimatedPrice.fetchedAt }]
      : [],
    ...(details && { details }),
  };
}

describe('RafraichissementPrixService', () => {
  let active: ReturnType<typeof signal<CollectionPartagee | null>>;
  let cartes: CollectionCard[];
  let ecouter: ReturnType<typeof vi.fn>;
  let mettreAJourDepuisTcgdex: ReturnType<typeof vi.fn>;
  let estimer: Mock<
    (id: string, variant: string, maintenant: Date) => Promise<EstimatedPrice | null>
  >;
  let lire: ReturnType<typeof vi.fn>;
  let service: RafraichissementPrixService;

  beforeEach(() => {
    localStorage.clear();
    active = signal<CollectionPartagee | null>(mathis);
    cartes = [carte('base1-1', estimation(2, HIER)), carte('base1-2', estimation(5, MATIN))];
    ecouter = vi.fn(() => of(cartes));
    mettreAJourDepuisTcgdex = vi.fn(async () => undefined);
    estimer = vi.fn(async (_id: string, _variant: string, maintenant: Date) =>
      estimation(3, maintenant),
    );
    // Le service lit prix et détails ensemble ; `estimer` simule la partie prix.
    lire = vi.fn(async (id: string, variant: string, maintenant: Date) => ({
      estimation: await estimer(id, variant, maintenant),
      details: FEU,
    }));
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CollectionActiveService,
          useValue: {
            active,
            peutModifier: () => {
              const a = active();
              return a !== null && a.role !== 'viewer';
            },
          },
        },
        { provide: CollectionRepository, useValue: { ecouter, mettreAJourDepuisTcgdex } },
        { provide: PrixEstimeService, useValue: { lire } },
      ],
    });
    service = TestBed.inject(RafraichissementPrixService);
  });

  it('relit seulement les cartes pas lues aujourd’hui et écrit leur nouveau prix', async () => {
    await expect(service.rafraichir('m', SOIR)).resolves.toEqual({
      statut: 'termine',
      relues: 1,
      ecrites: 1,
      echecs: 0,
    });
    expect(ecouter).toHaveBeenCalledWith('m');
    expect(estimer).toHaveBeenCalledExactlyOnceWith('base1-1', 'normal', SOIR);
    expect(mettreAJourDepuisTcgdex).toHaveBeenCalledWith('m', 'base1-1_normal', {
      estimatedPrice: estimation(3, SOIR),
      priceHistory: [
        { eur: 2, date: HIER },
        { eur: 3, date: SOIR },
      ],
    });
    expect(localStorage.getItem(cleDernierPassage('m'))).toBe(SOIR.toISOString());
  });

  it('ne repasse pas le même jour, mais repasse le lendemain', async () => {
    await service.rafraichir('m', MATIN);
    ecouter.mockClear();

    await expect(service.rafraichir('m', SOIR)).resolves.toEqual({ statut: 'inutile' });
    expect(ecouter).not.toHaveBeenCalled();

    await expect(service.rafraichir('m', LENDEMAIN)).resolves.toMatchObject({ statut: 'termine' });
    expect(ecouter).toHaveBeenCalled();
  });

  it('n’écrit rien pour une carte toujours sans prix', async () => {
    cartes = [carte('base1-4', null)];
    estimer.mockResolvedValue(null);

    await expect(service.rafraichir('m', MATIN)).resolves.toEqual({
      statut: 'termine',
      relues: 1,
      ecrites: 0,
      echecs: 0,
    });
    expect(mettreAJourDepuisTcgdex).not.toHaveBeenCalled();
  });

  it('recopie les détails des cartes qui n’en ont pas, même avec un prix du jour', async () => {
    cartes = [carte('base1-2', estimation(5, MATIN), null)];

    await expect(service.rafraichir('m', SOIR)).resolves.toEqual({
      statut: 'termine',
      relues: 1,
      ecrites: 1,
      echecs: 0,
    });
    expect(lire).toHaveBeenCalledExactlyOnceWith('base1-2', 'normal', SOIR);
    expect(mettreAJourDepuisTcgdex).toHaveBeenCalledExactlyOnceWith('m', 'base1-2_normal', {
      details: FEU,
    });
  });

  it('ne fait rien pour un lecteur', async () => {
    active.set({ ...mathis, role: 'viewer' });

    await expect(service.rafraichir('m', MATIN)).resolves.toEqual({ statut: 'inutile' });
    expect(ecouter).not.toHaveBeenCalled();
    expect(mettreAJourDepuisTcgdex).not.toHaveBeenCalled();
  });

  it('ne fait rien pour une autre collection que l’active', async () => {
    await expect(service.rafraichir('z', MATIN)).resolves.toEqual({ statut: 'inutile' });
    expect(ecouter).not.toHaveBeenCalled();
  });

  it('continue après une erreur de lecture du prix et reprendra plus tard', async () => {
    cartes = [carte('base1-1', null), carte('base1-2', null)];
    estimer.mockRejectedValueOnce(new Error('hors ligne'));

    await expect(service.rafraichir('m', MATIN)).resolves.toEqual({
      statut: 'termine',
      relues: 2,
      ecrites: 1,
      echecs: 1,
    });
    expect(localStorage.getItem(cleDernierPassage('m'))).toBeNull();
  });

  it('compte une écriture refusée comme un échec', async () => {
    mettreAJourDepuisTcgdex.mockRejectedValueOnce({ code: 'permission-denied' });

    await expect(service.rafraichir('m', SOIR)).resolves.toMatchObject({ echecs: 1 });
    expect(localStorage.getItem(cleDernierPassage('m'))).toBeNull();
  });

  it('s’arrête si l’enfant change de collection pendant le passage', async () => {
    cartes = [carte('base1-1', null), carte('base1-2', null)];
    estimer.mockImplementationOnce(async () => {
      active.set({ id: 'z', name: 'Zoé', role: 'owner' });
      return estimation(3, MATIN);
    });

    await expect(service.rafraichir('m', MATIN)).resolves.toEqual({ statut: 'interrompu' });
    expect(estimer).toHaveBeenCalledTimes(1);
    expect(mettreAJourDepuisTcgdex).not.toHaveBeenCalled();
    expect(localStorage.getItem(cleDernierPassage('m'))).toBeNull();
  });

  it('s’arrête si le repository refuse l’écriture (collection changée)', async () => {
    mettreAJourDepuisTcgdex.mockRejectedValueOnce(
      new EcritureRefusee('La collection ouverte a changé.'),
    );

    await expect(service.rafraichir('m', SOIR)).resolves.toEqual({ statut: 'interrompu' });
    expect(localStorage.getItem(cleDernierPassage('m'))).toBeNull();
  });

  it('ne lève pas si les cartes ne peuvent pas être lues', async () => {
    ecouter.mockReturnValue(throwError(() => new Error('refus')));

    await expect(service.rafraichir('m', MATIN)).resolves.toEqual({ statut: 'interrompu' });
  });

  it('ne lance pas deux passages en même temps pour la même collection', async () => {
    const premier = service.rafraichir('m', SOIR);
    await expect(service.rafraichir('m', SOIR)).resolves.toEqual({ statut: 'inutile' });
    await premier;
    expect(ecouter).toHaveBeenCalledTimes(1);
  });

  it('se lance quand une collection modifiable est ouverte', async () => {
    active.set(null);
    service.demarrer();
    TestBed.tick();
    expect(ecouter).not.toHaveBeenCalled();

    active.set(mathis);
    TestBed.tick();
    expect(ecouter).toHaveBeenCalledWith('m');
  });
});
