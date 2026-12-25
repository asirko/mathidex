import { TestBed } from '@angular/core/testing';

import { CollectionCard } from '../../../data/cartes/collection-card.models';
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

const DEJA_LA: CollectionCard = {
  id: 'base1-58_normal',
  tcgdexId: 'base1-58',
  setId: 'base1',
  localId: '58',
  name: 'Pikachu',
  imageUrl: PIKACHU.image ?? '',
  variant: 'normal',
  quantity: 2,
  addedAt: new Date('2026-12-01'),
  estimatedPrice: null,
  priceHistory: [],
};

const NOUVELLE = nouvelleCarte(PIKACHU, 'normal', null);
const DOUBLON = { statut: 'doublon' as const, lignes: [DEJA_LA], nouvelle: NOUVELLE };

describe('ajout au scan : fonctions pures', () => {
  it('prépare la carte à écrire depuis l’index, avec son prix', () => {
    const prix = { eur: 4.5, source: 'cardmarket' as const, fetchedAt: MAINTENANT };
    expect(nouvelleCarte(PIKACHU, 'reverse', prix)).toEqual({
      tcgdexId: 'base1-58',
      setId: 'base1',
      localId: '58',
      name: 'Pikachu',
      imageUrl: 'https://assets.tcgdex.net/fr/base/base1/58',
      variant: 'reverse',
      estimatedPrice: prix,
    });
  });

  it('ajoute le type, la rareté et la catégorie quand on les connaît (ADR 0034)', () => {
    const details = { category: 'Pokémon', rarity: 'Commune', types: ['Électrique'] };
    expect(nouvelleCarte(PIKACHU, 'normal', null, details).details).toEqual(details);
    expect('details' in nouvelleCarte(PIKACHU, 'normal', null, null)).toBe(false);
  });

  it('écrit une image vide quand TCGdex n’en a pas', () => {
    expect(nouvelleCarte({ ...PIKACHU, image: undefined }, 'normal', null).imageUrl).toBe('');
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

  it('dit « Ajoutée ! » pour une nouvelle carte et le nombre pour une de plus', () => {
    expect(texteAjout({ statut: 'fait', quantite: 1 }, 'Pikachu', 'holo')).toEqual({
      titre: 'Ajoutée !',
      detail: 'Pikachu — Holo',
    });
    expect(texteAjout({ statut: 'fait', quantite: 3 }, 'Pikachu', 'normal').titre).toBe(
      'Tu en as 3 !',
    );
  });

  it('demande s’il faut en ajouter une quand la carte est déjà là', () => {
    const texte = texteAjout(
      { statut: 'doublon', lignes: [{ ...DEJA_LA, quantity: 1 }, DEJA_LA], nouvelle: NOUVELLE },
      'Pikachu',
      'normal',
    );
    expect(texte.titre).toBe('Tu as déjà Pikachu');
    expect(texte.detail).toBe('Normale, 3 exemplaires dans ta collection. En ajouter une ?');
    expect(
      texteAjout(
        { statut: 'doublon', lignes: [{ ...DEJA_LA, quantity: 1 }], nouvelle: NOUVELLE },
        'Pikachu',
        'normal',
      )
        .detail,
    ).toContain('1 exemplaire dans');
  });

  it('change la consigne selon l’étape de l’ajout', () => {
    expect(consigneAjout({ statut: 'enCours' })).toBe('J’ajoute la carte…');
    expect(consigneAjout({ statut: 'fait', quantite: 1 })).toBe('C’est noté !');
  });
});

describe('AjoutScanService', () => {
  let repository: {
    ajouter: ReturnType<typeof vi.fn>;
    ajouterUnExemplaire: ReturnType<typeof vi.fn>;
  };
  let prix: { lire: ReturnType<typeof vi.fn> };
  let enLigne: boolean;
  let service: AjoutScanService;

  beforeEach(() => {
    enLigne = true;
    repository = {
      ajouter: vi.fn().mockResolvedValue({ statut: 'ajoutee', id: 'base1-58_normal' }),
      ajouterUnExemplaire: vi.fn().mockResolvedValue(undefined),
    };
    prix = { lire: vi.fn().mockResolvedValue({ estimation: null, details: null }) };
    TestBed.configureTestingModule({
      providers: [
        { provide: CollectionRepository, useValue: repository },
        { provide: PrixEstimeService, useValue: prix },
        { provide: EN_LIGNE, useValue: () => enLigne },
      ],
    });
    service = TestBed.inject(AjoutScanService);
  });

  it('ajoute la carte avec le prix de la fiche, sans rappeler TCGdex', async () => {
    const etat = await service.ajouter(
      { carte: PIKACHU, variant: 'normal', fiche: FICHE },
      MAINTENANT,
    );
    expect(etat).toEqual({ statut: 'fait', quantite: 1 });
    expect(prix.lire).not.toHaveBeenCalled();
    expect(repository.ajouter).toHaveBeenCalledWith(
      expect.objectContaining({
        tcgdexId: 'base1-58',
        variant: 'normal',
        estimatedPrice: { eur: 4.5, source: 'cardmarket', fetchedAt: MAINTENANT },
        details: { category: 'Pokémon', rarity: 'Commune', types: ['Électrique'] },
      }),
      MAINTENANT,
    );
  });

  it('demande le prix quand la fiche manque, et ajoute sans prix si TCGdex ne répond pas', async () => {
    prix.lire.mockRejectedValue(new Error('hors ligne'));
    const etat = await service.ajouter({ carte: PIKACHU, variant: 'holo', fiche: undefined });
    expect(prix.lire).toHaveBeenCalledWith('base1-58', 'holo', expect.any(Date));
    expect(repository.ajouter.mock.calls[0][0].estimatedPrice).toBeNull();
    expect(repository.ajouter.mock.calls[0][0].details).toBeUndefined();
    expect(etat.statut).toBe('fait');
  });

  it('demande le prix et les détails ensemble quand la fiche manque', async () => {
    const details = { category: 'Pokémon', rarity: 'Rare', types: ['Électrique'] };
    prix.lire.mockResolvedValue({ estimation: null, details });
    await service.ajouter({ carte: PIKACHU, variant: 'holo', fiche: undefined });
    expect(prix.lire).toHaveBeenCalledTimes(1);
    expect(repository.ajouter.mock.calls[0][0].details).toEqual(details);
  });

  it('ne rappelle pas TCGdex quand la fiche dit qu’il n’y a pas de prix', async () => {
    await service.ajouter({ carte: PIKACHU, variant: 'firstEdition', fiche: FICHE });
    expect(prix.lire).not.toHaveBeenCalled();
    expect(repository.ajouter.mock.calls[0][0].estimatedPrice).toBeNull();
  });

  it('renvoie le doublon sans rien écrire de plus', async () => {
    repository.ajouter.mockResolvedValue({ statut: 'dejaPresente', lignes: [DEJA_LA] });
    const etat = await service.ajouter({ carte: PIKACHU, variant: 'normal', fiche: FICHE });
    expect(etat).toEqual({
      statut: 'doublon',
      lignes: [DEJA_LA],
      nouvelle: repository.ajouter.mock.calls[0][0],
    });
    expect(repository.ajouterUnExemplaire).not.toHaveBeenCalled();
  });

  it('ajoute un exemplaire après confirmation', async () => {
    const lignes = [DEJA_LA, { ...DEJA_LA, id: 'autre', quantity: 1 }];
    expect(await service.ajouterUnDePlus({ statut: 'doublon', lignes, nouvelle: NOUVELLE })).toEqual(
      { statut: 'fait', quantite: 4 },
    );
    expect(repository.ajouterUnExemplaire).toHaveBeenCalledWith(NOUVELLE, lignes);
  });

  it('n’essaie pas sans Internet', async () => {
    enLigne = false;
    expect(await service.ajouter({ carte: PIKACHU, variant: 'normal', fiche: FICHE })).toEqual({
      statut: 'erreur',
      message: PAS_DE_RESEAU,
    });
    expect(await service.ajouterUnDePlus(DOUBLON)).toEqual({
      statut: 'erreur',
      message: PAS_DE_RESEAU,
    });
    expect(repository.ajouter).not.toHaveBeenCalled();
    expect(repository.ajouterUnExemplaire).not.toHaveBeenCalled();
  });

  it('transforme un refus (lecteur) en message', async () => {
    repository.ajouter.mockRejectedValue(
      new EcritureRefusee('Tu peux seulement regarder la collection de Famille.'),
    );
    expect(await service.ajouter({ carte: PIKACHU, variant: 'normal', fiche: FICHE })).toEqual({
      statut: 'erreur',
      message: 'Tu peux seulement regarder la collection de Famille.',
    });
    repository.ajouterUnExemplaire.mockRejectedValue({ code: 'permission-denied' });
    const etat = await service.ajouterUnDePlus(DOUBLON);
    expect(etat.statut === 'erreur' && etat.message).toContain('pas le droit');
  });
});
