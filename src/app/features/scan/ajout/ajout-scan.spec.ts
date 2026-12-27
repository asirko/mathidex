import { TestBed } from '@angular/core/testing';

import { CollectionRepository, EcritureRefusee } from '../../../data/cartes/collection-repository';
import { PrixEstimeService } from '../../../data/prix/prix-estime.service';
import { CardmarketPriceStats, TcgdexCard } from '../../../data/tcgdex/tcgdex.models';
import { IndexedCard } from '../matching/card-index';
import {
  PAS_DE_RESEAU,
  consigneAjout,
  lectureDeLaFiche,
  messageErreurAjout,
  nouvelleCarte,
  texteAjout,
  texteExemplaires,
} from './ajout-scan';
import { AjoutScanService, EN_LIGNE } from './ajout-scan.service';

const MAINTENANT = new Date('2026-12-24T10:00:00Z');

const PIKACHU: IndexedCard = {
  id: 'base1-58',
  setId: 'base1',
  localId: '58',
  name: 'Pikachu',
  image: 'https://assets.tcgdex.net/fr/base/base1/58',
  key: 'pikachu',
  head: 'pikachu',
  number: '58',
};

const stats = (trend: number | null): CardmarketPriceStats => ({
  avg: null,
  low: null,
  trend,
  avg1: null,
  avg7: null,
  avg30: null,
});

const FICHE: TcgdexCard = {
  id: 'base1-58',
  localId: '58',
  name: 'Pikachu',
  category: 'Pokémon',
  rarity: 'Commune',
  types: ['Électrique'],
  dexIds: [25],
  set: { id: 'base1', name: 'Set de base', cardCount: { total: 102, official: 102 } },
  cardmarket: { updated: '2026-12-20', normal: stats(4.5), holo: stats(12) },
};

const UNE_NORMALE = [{ variant: 'normal' as const, quantite: 1 }];

describe('ajout au scan : fonctions pures', () => {
  it('prépare la carte à écrire depuis l’index, avec son prix', () => {
    const prix = { eur: 4.5, source: 'cardmarket' as const, fetchedAt: MAINTENANT };
    expect(nouvelleCarte(PIKACHU, { variant: 'reverse', quantite: 3 }, prix)).toEqual({
      tcgdexId: 'base1-58',
      setId: 'base1',
      localId: '58',
      name: 'Pikachu',
      imageUrl: 'https://assets.tcgdex.net/fr/base/base1/58',
      variant: 'reverse',
      quantity: 3,
      estimatedPrice: prix,
    });
  });

  it('ajoute le type, la rareté et la catégorie quand on les connaît (ADR 0034)', () => {
    const details = { category: 'Pokémon', rarity: 'Commune', types: ['Électrique'] };
    expect(nouvelleCarte(PIKACHU, UNE_NORMALE[0], null, details).details).toEqual(details);
    expect('details' in nouvelleCarte(PIKACHU, UNE_NORMALE[0], null, null)).toBe(false);
  });

  it('écrit une image vide quand TCGdex n’en a pas', () => {
    expect(nouvelleCarte({ ...PIKACHU, image: undefined }, UNE_NORMALE[0], null).imageUrl).toBe('');
  });

  it('tire le prix de la fiche déjà chargée, selon la variante', () => {
    expect(lectureDeLaFiche(FICHE, 'normal', MAINTENANT)?.estimation?.eur).toBe(4.5);
    expect(lectureDeLaFiche(FICHE, 'reverse', MAINTENANT)?.estimation?.eur).toBe(12);
    expect(lectureDeLaFiche(FICHE, 'firstEdition', MAINTENANT)?.estimation).toBeNull();
    expect(lectureDeLaFiche(undefined, 'normal', MAINTENANT)).toBeUndefined();
  });

  it('tire les détails de la fiche déjà chargée', () => {
    expect(lectureDeLaFiche(FICHE, 'normal', MAINTENANT)?.details).toEqual({
      category: 'Pokémon',
      rarity: 'Commune',
      types: ['Électrique'],
    });
  });

  it('explique les erreurs en mots d’enfant', () => {
    expect(messageErreurAjout(new EcritureRefusee('Aucune collection ouverte.'), true)).toBe(
      'Aucune collection ouverte.',
    );
    expect(messageErreurAjout({ code: 'permission-denied' }, true)).toContain('pas le droit');
    expect(messageErreurAjout({ code: 'unavailable' }, true)).toBe(PAS_DE_RESEAU);
    expect(messageErreurAjout(new Error('?'), false)).toBe(PAS_DE_RESEAU);
    expect(messageErreurAjout(new Error('?'), true)).toContain('Réessaie');
  });

  it('dit « Ajoutée ! » pour une carte, et le nombre pour plusieurs', () => {
    expect(texteAjout({ statut: 'fait' }, 'Pikachu', [{ variant: 'holo', quantite: 1 }])).toEqual({
      titre: 'Ajoutée !',
      detail: 'Pikachu — Holo',
    });
    expect(
      texteAjout({ statut: 'fait' }, 'Pikachu', [
        { variant: 'normal', quantite: 2 },
        { variant: 'reverse', quantite: 1 },
      ]),
    ).toEqual({ titre: '3 cartes ajoutées !', detail: 'Pikachu — 2 Normale, 1 Reverse' });
    expect(texteExemplaires([{ variant: 'holo', quantite: 4 }])).toBe('4 Holo');
  });

  it('change la consigne selon l’étape de l’ajout', () => {
    expect(consigneAjout({ statut: 'enCours' })).toBe('J’ajoute la carte…');
    expect(consigneAjout({ statut: 'fait' })).toBe('C’est noté !');
  });
});

describe('AjoutScanService', () => {
  let ajouterExemplaires: ReturnType<typeof vi.fn>;
  let prix: { lire: ReturnType<typeof vi.fn> };
  let enLigne: boolean;
  let service: AjoutScanService;

  beforeEach(() => {
    enLigne = true;
    ajouterExemplaires = vi.fn().mockResolvedValue(undefined);
    prix = { lire: vi.fn().mockResolvedValue({ estimation: null, details: null }) };
    TestBed.configureTestingModule({
      providers: [
        { provide: CollectionRepository, useValue: { ajouterExemplaires } },
        { provide: PrixEstimeService, useValue: prix },
        { provide: EN_LIGNE, useValue: () => enLigne },
      ],
    });
    service = TestBed.inject(AjoutScanService);
  });

  it('ajoute toutes les versions en une fois, chacune à son prix, sans rappeler TCGdex', async () => {
    const etat = await service.ajouter(
      {
        carte: PIKACHU,
        exemplaires: [
          { variant: 'normal', quantite: 3 },
          { variant: 'reverse', quantite: 1 },
        ],
        fiche: FICHE,
      },
      MAINTENANT,
    );
    expect(etat).toEqual({ statut: 'fait' });
    expect(prix.lire).not.toHaveBeenCalled();
    expect(ajouterExemplaires).toHaveBeenCalledOnce();
    expect(ajouterExemplaires).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          tcgdexId: 'base1-58',
          variant: 'normal',
          quantity: 3,
          estimatedPrice: { eur: 4.5, source: 'cardmarket', fetchedAt: MAINTENANT },
          details: { category: 'Pokémon', rarity: 'Commune', types: ['Électrique'] },
        }),
        expect.objectContaining({
          variant: 'reverse',
          quantity: 1,
          estimatedPrice: { eur: 12, source: 'cardmarket', fetchedAt: MAINTENANT },
        }),
      ],
      MAINTENANT,
    );
  });

  it('demande le prix quand la fiche manque, et ajoute sans prix si TCGdex ne répond pas', async () => {
    prix.lire.mockRejectedValue(new Error('hors ligne'));
    const etat = await service.ajouter({
      carte: PIKACHU,
      exemplaires: [{ variant: 'holo', quantite: 1 }],
      fiche: undefined,
    });
    expect(prix.lire).toHaveBeenCalledWith('base1-58', 'holo', expect.any(Date));
    const [[[nouvelle]]] = ajouterExemplaires.mock.calls;
    expect(nouvelle.estimatedPrice).toBeNull();
    expect(nouvelle.details).toBeUndefined();
    expect(etat.statut).toBe('fait');
  });

  it('demande le prix et les détails ensemble quand la fiche manque', async () => {
    const details = { category: 'Pokémon', rarity: 'Rare', types: ['Électrique'] };
    prix.lire.mockResolvedValue({ estimation: null, details });
    await service.ajouter({ carte: PIKACHU, exemplaires: UNE_NORMALE, fiche: undefined });
    expect(prix.lire).toHaveBeenCalledTimes(1);
    expect(ajouterExemplaires.mock.calls[0][0][0].details).toEqual(details);
  });

  it('n’essaie pas sans Internet', async () => {
    enLigne = false;
    expect(
      await service.ajouter({ carte: PIKACHU, exemplaires: UNE_NORMALE, fiche: FICHE }),
    ).toEqual({ statut: 'erreur', message: PAS_DE_RESEAU });
    expect(ajouterExemplaires).not.toHaveBeenCalled();
  });

  it('transforme un refus (lecteur) en message', async () => {
    const message = 'Tu peux seulement regarder la collection de Famille.';
    ajouterExemplaires.mockRejectedValueOnce(new EcritureRefusee(message));
    const saisie = { carte: PIKACHU, exemplaires: UNE_NORMALE, fiche: FICHE };
    expect(await service.ajouter(saisie)).toEqual({ statut: 'erreur', message });
    ajouterExemplaires.mockRejectedValueOnce({ code: 'permission-denied' });
    const etat = await service.ajouter(saisie);
    expect(etat.statut === 'erreur' && etat.message).toContain('pas le droit');
  });
});
