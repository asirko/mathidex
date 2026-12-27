import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import type { Mock } from 'vitest';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionCard, DetailsCarte, EstimatedPrice } from '../cartes/collection-card.models';
import { CollectionRepository, EcritureRefusee } from '../cartes/collection-repository';
import { CollectionPartagee } from '../collections/collections.models';
import { PrixEstimeService } from './prix-estime.service';
import { versionARelire } from './rafraichissement-prix';
import {
  LECTURES_SIMULTANEES,
  PLAFOND_ECRITURES,
  RafraichissementPrixService,
  TAILLE_LOT,
  cleDernierPassage,
  cleEcrituresDuJour,
} from './rafraichissement-prix.service';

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
  let prixRelusLe: ReturnType<typeof vi.fn>;
  let noterPrixRelus: ReturnType<typeof vi.fn>;
  let estimer: Mock<
    (id: string, variant: string, maintenant: Date) => Promise<EstimatedPrice | null>
  >;
  let lire: ReturnType<typeof vi.fn>;
  let service: RafraichissementPrixService;

  beforeEach(() => {
    localStorage.clear();
    active = signal<CollectionPartagee | null>(mathis);
    // base1-2 vaut déjà 3 € : la nouvelle lecture (3 €) ne change pas son prix.
    cartes = [carte('base1-1', estimation(2, HIER)), carte('base1-2', estimation(3, MATIN))];
    ecouter = vi.fn(() => of(cartes));
    mettreAJourDepuisTcgdex = vi.fn(async () => undefined);
    prixRelusLe = vi.fn(async (): Promise<Date | null> => null);
    noterPrixRelus = vi.fn(async () => undefined);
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
        {
          provide: CollectionRepository,
          useValue: { ecouter, mettreAJourDepuisTcgdex, prixRelusLe, noterPrixRelus },
        },
        { provide: PrixEstimeService, useValue: { lire } },
      ],
    });
    service = TestBed.inject(RafraichissementPrixService);
  });

  afterEach(() => localStorage.clear());

  it('relit toutes les cartes et n’écrit que les prix qui changent', async () => {
    await expect(service.rafraichir('m', SOIR)).resolves.toEqual({
      statut: 'termine',
      relues: 2,
      ecrites: 1,
      echecs: 0,
    });
    expect(ecouter).toHaveBeenCalledWith('m');
    expect(estimer).toHaveBeenCalledTimes(2);
    expect(mettreAJourDepuisTcgdex).toHaveBeenCalledWith('m', [
      {
        carteId: 'base1-1_normal',
        champs: {
          estimatedPrice: estimation(3, SOIR),
          priceHistory: [
            { eur: 2, date: HIER },
            { eur: 3, date: SOIR },
          ],
        },
      },
    ]);
    expect(noterPrixRelus).toHaveBeenCalledExactlyOnceWith('m', SOIR);
    expect(localStorage.getItem(cleDernierPassage('m'))).toBe(SOIR.toISOString());
  });

  it('ne relit rien si un autre appareil a fini le passage aujourd’hui', async () => {
    prixRelusLe.mockResolvedValue(MATIN);

    await expect(service.rafraichir('m', SOIR)).resolves.toEqual({ statut: 'inutile' });
    expect(ecouter).not.toHaveBeenCalled();
    expect(noterPrixRelus).not.toHaveBeenCalled();
    expect(localStorage.getItem(cleDernierPassage('m'))).toBe(SOIR.toISOString());
  });

  it('ne retient pas le passage si sa date n’a pas pu être notée', async () => {
    noterPrixRelus.mockRejectedValueOnce(new Error('hors ligne'));

    await expect(service.rafraichir('m', SOIR)).resolves.toMatchObject({ echecs: 1 });
    expect(localStorage.getItem(cleDernierPassage('m'))).toBeNull();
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
    // Une version sans prix n'est relue qu'un jour sur sept : on prend le sien.
    const sonJour = Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 23 + i, 8)).find(
      (jour) => versionARelire(cartes, jour),
    );

    await expect(service.rafraichir('m', sonJour)).resolves.toEqual({
      statut: 'termine',
      relues: 1,
      ecrites: 0,
      echecs: 0,
    });
    expect(mettreAJourDepuisTcgdex).not.toHaveBeenCalled();
  });

  it('recopie les détails des cartes qui n’en ont pas, même avec un prix inchangé', async () => {
    cartes = [carte('base1-2', estimation(3, MATIN), null)];

    await expect(service.rafraichir('m', SOIR)).resolves.toEqual({
      statut: 'termine',
      relues: 1,
      ecrites: 1,
      echecs: 0,
    });
    expect(lire).toHaveBeenCalledExactlyOnceWith('base1-2', 'normal', SOIR);
    expect(mettreAJourDepuisTcgdex).toHaveBeenCalledExactlyOnceWith('m', [
      { carteId: 'base1-2_normal', champs: { details: FEU } },
    ]);
  });

  it('lit une seule fois la fiche d’une version et écrit ses lignes dans le même lot', async () => {
    const etat = { ...carte('base1-1', estimation(2, HIER)), id: 'ligne-etat' };
    cartes = [carte('base1-1', estimation(2, HIER)), etat];

    await expect(service.rafraichir('m', SOIR)).resolves.toMatchObject({ relues: 2, ecrites: 2 });
    expect(lire).toHaveBeenCalledExactlyOnceWith('base1-1', 'normal', SOIR);
    expect(mettreAJourDepuisTcgdex).toHaveBeenCalledOnce();
    expect(
      mettreAJourDepuisTcgdex.mock.calls[0][1].map((m: { carteId: string }) => m.carteId),
    ).toEqual(['base1-1_normal', 'ligne-etat']);
  });

  it(`écrit par lots de ${TAILLE_LOT} lignes au plus`, async () => {
    cartes = Array.from({ length: TAILLE_LOT + 1 }, (_, i) =>
      carte(`base1-${i}`, estimation(2, HIER)),
    );

    await expect(service.rafraichir('m', SOIR)).resolves.toMatchObject({
      ecrites: TAILLE_LOT + 1,
      echecs: 0,
    });
    expect(mettreAJourDepuisTcgdex.mock.calls.map((appel) => appel[1].length)).toEqual([
      TAILLE_LOT,
      1,
    ]);
  });

  it('s’arrête au plafond d’écritures du jour, sans retenir le passage', async () => {
    cartes = Array.from({ length: PLAFOND_ECRITURES + 10 }, (_, i) =>
      carte(`base1-${i}`, estimation(2, HIER)),
    );

    await expect(service.rafraichir('m', MATIN)).resolves.toEqual({
      statut: 'plafond',
      ecrites: PLAFOND_ECRITURES,
      echecs: 0,
    });
    expect(noterPrixRelus).not.toHaveBeenCalled();
    expect(localStorage.getItem(cleDernierPassage('m'))).toBeNull();

    // Même jour : plus rien n'est écrit ; le lendemain, le compteur repart de zéro (les
    // cartes du test n'ont pas reçu leurs écritures : elles changent encore toutes).
    mettreAJourDepuisTcgdex.mockClear();
    await expect(service.rafraichir('m', SOIR)).resolves.toEqual({
      statut: 'plafond',
      ecrites: 0,
      echecs: 0,
    });
    expect(mettreAJourDepuisTcgdex).not.toHaveBeenCalled();
    await expect(service.rafraichir('m', LENDEMAIN)).resolves.toMatchObject({
      ecrites: PLAFOND_ECRITURES,
    });
    expect(JSON.parse(localStorage.getItem(cleEcrituresDuJour('m'))!).n).toBe(PLAFOND_ECRITURES);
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
    cartes = [carte('base1-1', estimation(2, HIER)), carte('base1-2', estimation(2, HIER))];
    estimer.mockRejectedValueOnce(new Error('hors ligne'));

    await expect(service.rafraichir('m', MATIN)).resolves.toEqual({
      statut: 'termine',
      relues: 2,
      ecrites: 1,
      echecs: 1,
    });
    expect(localStorage.getItem(cleDernierPassage('m'))).toBeNull();
  });

  it(`lit au plus ${LECTURES_SIMULTANEES} fiches à la fois et écrit dans l'ordre des versions`, async () => {
    cartes = Array.from({ length: 10 }, (_, i) => carte(`base1-${i + 1}`, estimation(2, HIER)));
    let enVol = 0;
    let auPlus = 0;
    estimer.mockImplementation(async (id: string, _v: string, maintenant: Date) => {
      enVol++;
      auPlus = Math.max(auPlus, enVol);
      // Les premières fiches répondent le plus tard : l'ordre des écritures n'en dépend pas.
      await new Promise((fin) => setTimeout(fin, 20 - Number(id.split('-')[1])));
      enVol--;
      return estimation(3, maintenant);
    });

    await expect(service.rafraichir('m', SOIR)).resolves.toMatchObject({ ecrites: 10, echecs: 0 });
    expect(auPlus).toBe(LECTURES_SIMULTANEES);
    const ecrites = mettreAJourDepuisTcgdex.mock.calls.flatMap(([, lot]) =>
      (lot as { carteId: string }[]).map((m) => m.carteId),
    );
    expect(ecrites).toEqual(cartes.map((c) => c.id));
  });

  it('compte une écriture refusée comme un échec', async () => {
    mettreAJourDepuisTcgdex.mockRejectedValueOnce({ code: 'permission-denied' });

    await expect(service.rafraichir('m', SOIR)).resolves.toMatchObject({ echecs: 1 });
    expect(localStorage.getItem(cleDernierPassage('m'))).toBeNull();
  });

  it('s’arrête si l’enfant change de collection pendant le passage', async () => {
    cartes = [carte('base1-1', estimation(2, HIER)), carte('base1-2', estimation(2, HIER))];
    estimer.mockImplementationOnce(async () => {
      active.set({ id: 'z', name: 'Zoé', role: 'owner' });
      return estimation(3, MATIN);
    });

    await expect(service.rafraichir('m', MATIN)).resolves.toEqual({ statut: 'interrompu' });
    // Les deux fiches sont lues à l'avance (E11-04), mais rien n'est écrit.
    expect(estimer).toHaveBeenCalledTimes(2);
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
    await vi.waitFor(() => expect(ecouter).toHaveBeenCalledWith('m'));
  });
});
