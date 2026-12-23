import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, take, toArray } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionPartagee } from '../collections/collections.models';
import { DocumentBrut } from '../collections/collections.service';
import {
  CARTES_FIRESTORE,
  CartesFirestore,
  CollectionRepository,
  EcritureRefusee,
  NouvelleCarte,
  planifierChangementVariante,
  preparerModification,
  idCarte,
  preparerAjout,
  versCartes,
} from './collection-repository';

const maintenant = new Date('2026-12-23T10:00:00Z');

const pikachu: NouvelleCarte = {
  tcgdexId: 'base1-58',
  setId: 'base1',
  localId: '58',
  name: 'Pikachu',
  imageUrl: 'https://assets.tcgdex.net/fr/base/base1/58',
  variant: 'normal',
  estimatedPrice: null,
};

const docPikachu: DocumentBrut = {
  id: 'p1',
  donnees: { ...preparerAjout(pikachu, maintenant) },
};

describe('préparation d’un ajout', () => {
  it('fixe la quantité à 1, la date d’ajout et un historique vide', () => {
    expect(preparerAjout(pikachu, maintenant)).toEqual({
      ...pikachu,
      quantity: 1,
      addedAt: maintenant,
      priceHistory: [],
    });
  });

  it('omet les champs facultatifs absents (Firestore refuse undefined)', () => {
    const donnees = preparerAjout({ ...pikachu, condition: undefined }, maintenant);
    expect('condition' in donnees).toBe(false);
    expect('verifiedPrice' in donnees).toBe(false);
  });

  it('garde l’état, la quantité et les prix fournis', () => {
    const verifiedPrice = { eur: 12, verifiedAt: maintenant };
    const estimatedPrice = { eur: 10, source: 'cardmarket' as const, fetchedAt: maintenant };
    const donnees = preparerAjout(
      { ...pikachu, quantity: 3, condition: 'nearMint', verifiedPrice, estimatedPrice },
      maintenant,
    );
    expect(donnees).toMatchObject({
      quantity: 3,
      condition: 'nearMint',
      verifiedPrice,
      estimatedPrice,
    });
  });

  it('refuse une carte qu’on ne saurait pas relire', () => {
    const invalides: NouvelleCarte[] = [
      { ...pikachu, tcgdexId: ' ' },
      { ...pikachu, name: '' },
      { ...pikachu, variant: 'shiny' as never },
      { ...pikachu, quantity: 0 },
      { ...pikachu, quantity: 1.5 },
      { ...pikachu, condition: 'neuve' as never },
    ];
    for (const carte of invalides) {
      expect(() => preparerAjout(carte, maintenant)).toThrow(EcritureRefusee);
    }
  });

  it('produit des données relues à l’identique', () => {
    expect(versCartes([docPikachu])).toEqual([{ id: 'p1', ...preparerAjout(pikachu, maintenant) }]);
  });

  it('écarte les documents mal formés à la lecture', () => {
    expect(versCartes([{ id: 'x', donnees: { name: 'Sans le reste' } }, docPikachu])).toHaveLength(
      1,
    );
  });
});

describe('id d’une carte', () => {
  it('assemble le tcgdexId et la variante', () => {
    expect(idCarte('swsh3-136', 'holo')).toBe('swsh3-136_holo');
    expect(idCarte('base1-58', 'firstEdition')).toBe('base1-58_firstEdition');
  });

  it('distingue les variantes d’une même carte', () => {
    expect(idCarte('base1-58', 'normal')).not.toBe(idCarte('base1-58', 'reverse'));
  });

  it('refuse ce qui ne ferait pas un id de document valide', () => {
    expect(() => idCarte('', 'normal')).toThrow(EcritureRefusee);
    expect(() => idCarte('base1/58', 'normal')).toThrow(EcritureRefusee);
    expect(() => idCarte('base1-58', 'shiny' as never)).toThrow(EcritureRefusee);
  });
});

describe('CollectionRepository', () => {
  const mathis: CollectionPartagee = { id: 'm', name: 'Mathis', role: 'owner' };
  let active: ReturnType<typeof signal<CollectionPartagee | null>>;
  let firestore: { [K in keyof CartesFirestore]: ReturnType<typeof vi.fn> };
  let ecoutes: {
    id: string;
    suivant: (d: DocumentBrut[]) => void;
    arreter: ReturnType<typeof vi.fn>;
  }[];

  function creer(): CollectionRepository {
    active = signal<CollectionPartagee | null>(mathis);
    ecoutes = [];
    firestore = {
      ecouter: vi.fn((id: string, suivant: (d: DocumentBrut[]) => void) => {
        const arreter = vi.fn();
        ecoutes.push({ id, suivant, arreter });
        return arreter;
      }),
      lire: vi.fn(async () => null),
      creer: vi.fn(async () => undefined),
      incrementer: vi.fn(async () => undefined),
      majPrix: vi.fn(async () => undefined),
      modifier: vi.fn(async () => undefined),
      changerVariante: vi.fn(async () => undefined),
      supprimer: vi.fn(async () => undefined),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: CARTES_FIRESTORE, useValue: firestore },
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
      ],
    });
    return TestBed.inject(CollectionRepository);
  }

  it('écoute les cartes d’une collection et arrête à la désinscription', () => {
    const repo = creer();
    const recues: unknown[] = [];
    const abonnement = repo.ecouter('m').subscribe((c) => recues.push(c));

    ecoutes[0].suivant([docPikachu, { id: 'x', donnees: {} }]);
    abonnement.unsubscribe();

    expect(ecoutes[0].id).toBe('m');
    expect(recues).toEqual([versCartes([docPikachu])]);
    expect(ecoutes[0].arreter).toHaveBeenCalled();
  });

  it('suit la collection active et change d’écoute quand elle change', async () => {
    const repo = creer();
    const valeurs = firstValueFrom(repo.cartes$.pipe(take(3), toArray()));

    TestBed.tick();
    ecoutes[0].suivant([docPikachu]);
    active.set(null);
    TestBed.tick();
    active.set({ id: 'z', name: 'Zoé', role: 'viewer' });
    TestBed.tick();
    ecoutes[1].suivant([docPikachu]);

    expect(await valeurs).toEqual([versCartes([docPikachu]), [], versCartes([docPikachu])]);
    expect(ecoutes.map((e) => e.id)).toEqual(['m', 'z']);
    expect(ecoutes[0].arreter).toHaveBeenCalled();
  });

  it('ajoute, incrémente et supprime dans la collection active', async () => {
    const repo = creer();

    await expect(repo.ajouter(pikachu, maintenant)).resolves.toEqual({
      statut: 'ajoutee',
      id: 'base1-58_normal',
    });
    await repo.incrementerQuantite('p1');
    await repo.incrementerQuantite('p1', 2);
    await repo.supprimer('p1');

    expect(firestore.lire).toHaveBeenCalledWith('m', 'base1-58_normal');
    expect(firestore.creer).toHaveBeenCalledWith(
      'm',
      'base1-58_normal',
      preparerAjout(pikachu, maintenant),
    );
    expect(firestore.incrementer.mock.calls).toEqual([
      ['m', 'p1', 1],
      ['m', 'p1', 2],
    ]);
    expect(firestore.supprimer).toHaveBeenCalledWith('m', 'p1');
  });

  it('n’écrit rien et renvoie la carte si elle est déjà dans la collection', async () => {
    const repo = creer();
    const dejaLa = { ...preparerAjout(pikachu, maintenant), quantity: 2 };
    firestore.lire.mockResolvedValueOnce(dejaLa);

    await expect(repo.ajouter({ ...pikachu, condition: 'played' })).resolves.toEqual({
      statut: 'dejaPresente',
      carte: { id: 'base1-58_normal', ...dejaLa },
    });
    expect(firestore.creer).not.toHaveBeenCalled();
    expect(firestore.incrementer).not.toHaveBeenCalled();
  });

  it('crée une autre carte pour une autre variante', async () => {
    const repo = creer();
    await expect(repo.ajouter({ ...pikachu, variant: 'reverse' })).resolves.toEqual({
      statut: 'ajoutee',
      id: 'base1-58_reverse',
    });
  });

  it('n’écrase pas une carte déjà là mais illisible', async () => {
    const repo = creer();
    firestore.lire.mockResolvedValueOnce({ name: 'Sans le reste' });
    await expect(repo.ajouter(pikachu)).rejects.toThrow(EcritureRefusee);
    expect(firestore.creer).not.toHaveBeenCalled();
  });

  it('refuse d’écrire sans collection ouverte', async () => {
    const repo = creer();
    active.set(null);
    await expect(repo.ajouter(pikachu)).rejects.toThrow('Aucune collection ouverte.');
    await expect(repo.supprimer('p1')).rejects.toThrow(EcritureRefusee);
    expect(firestore.creer).not.toHaveBeenCalled();
    expect(firestore.supprimer).not.toHaveBeenCalled();
  });

  it('refuse d’écrire pour un lecteur', async () => {
    const repo = creer();
    active.set({ id: 'z', name: 'Zoé', role: 'viewer' });
    await expect(repo.incrementerQuantite('p1')).rejects.toThrow(
      'Tu peux seulement regarder la collection de Zoé.',
    );
    expect(firestore.incrementer).not.toHaveBeenCalled();
  });

  it('refuse une quantité ajoutée qui n’est pas un entier positif', async () => {
    const repo = creer();
    await expect(repo.incrementerQuantite('p1', 0)).rejects.toThrow(EcritureRefusee);
    await expect(repo.incrementerQuantite('p1', -1)).rejects.toThrow(EcritureRefusee);
    expect(firestore.incrementer).not.toHaveBeenCalled();
  });

  describe('mise à jour des prix', () => {
    const prix = {
      estimatedPrice: { eur: 2, source: 'cardmarket' as const, fetchedAt: maintenant },
      priceHistory: [{ eur: 2, date: maintenant }],
    };

    it('écrit l’estimation et l’historique dans la collection active', async () => {
      const repo = creer();
      await repo.mettreAJourPrix('m', 'p1', prix);
      expect(firestore.majPrix).toHaveBeenCalledWith('m', 'p1', prix);
    });

    it('n’écrit rien si la collection ouverte a changé depuis la lecture', async () => {
      const repo = creer();
      active.set({ id: 'z', name: 'Zoé', role: 'editor' });
      await expect(repo.mettreAJourPrix('m', 'p1', prix)).rejects.toThrow(
        'La collection ouverte a changé.',
      );
      expect(firestore.majPrix).not.toHaveBeenCalled();
    });

    it('n’écrit rien pour un lecteur', async () => {
      const repo = creer();
      active.set({ id: 'm', name: 'Mathis', role: 'viewer' });
      await expect(repo.mettreAJourPrix('m', 'p1', prix)).rejects.toThrow(EcritureRefusee);
      expect(firestore.majPrix).not.toHaveBeenCalled();
    });
  });

  it('laisse remonter l’erreur Firestore (refus des règles, réseau)', async () => {
    const repo = creer();
    const refus = { code: 'permission-denied' };
    firestore.supprimer.mockRejectedValueOnce(refus);
    await expect(repo.supprimer('p1')).rejects.toBe(refus);
  });

  describe('fiche carte (E6-05)', () => {
    const carte = { id: 'base1-58_normal', ...preparerAjout(pikachu, maintenant), quantity: 2 };

    it('modifie la quantité et l’état, ou retire l’état', async () => {
      const repo = creer();
      await repo.modifier('p1', { quantity: 3 });
      await repo.modifier('p1', { condition: 'good' });
      await repo.modifier('p1', { condition: null });
      expect(firestore.modifier.mock.calls).toEqual([
        ['m', 'p1', { quantity: 3 }],
        ['m', 'p1', { condition: 'good' }],
        ['m', 'p1', { condition: null }],
      ]);
    });

    it('refuse une modification pour un lecteur', async () => {
      const repo = creer();
      active.set({ id: 'z', name: 'Zoé', role: 'viewer' });
      await expect(repo.modifier('p1', { quantity: 3 })).rejects.toThrow(EcritureRefusee);
      await expect(repo.changerVariante(carte, 'holo', null)).rejects.toThrow(EcritureRefusee);
      expect(firestore.modifier).not.toHaveBeenCalled();
      expect(firestore.changerVariante).not.toHaveBeenCalled();
    });

    it('déplace la carte vers une variante absente', async () => {
      const repo = creer();
      await expect(repo.changerVariante(carte, 'reverse', null)).resolves.toEqual({
        statut: 'change',
        id: 'base1-58_reverse',
      });
      expect(firestore.lire).toHaveBeenCalledWith('m', 'base1-58_reverse');
      expect(firestore.changerVariante).toHaveBeenCalledWith(
        'm',
        planifierChangementVariante(carte, 'reverse', null, null),
      );
    });

    it('demande confirmation avant de fusionner avec une variante déjà là', async () => {
      const repo = creer();
      const reverse = { ...preparerAjout({ ...pikachu, variant: 'reverse' }, maintenant) };
      firestore.lire.mockResolvedValue(reverse);

      await expect(repo.changerVariante(carte, 'reverse', null)).resolves.toEqual({
        statut: 'dejaPresente',
        carte: { id: 'base1-58_reverse', ...reverse },
      });
      expect(firestore.changerVariante).not.toHaveBeenCalled();

      await repo.changerVariante(carte, 'reverse', null, true);
      expect(firestore.changerVariante).toHaveBeenCalledWith('m', {
        type: 'fusion',
        ancienId: 'base1-58_normal',
        nouvelId: 'base1-58_reverse',
        champs: { quantity: 3 },
      });
    });

    it('ne fusionne pas avec une variante déjà là mais illisible', async () => {
      const repo = creer();
      firestore.lire.mockResolvedValue({ name: 'Sans le reste' });
      await expect(repo.changerVariante(carte, 'holo', null, true)).rejects.toThrow(
        EcritureRefusee,
      );
      expect(firestore.changerVariante).not.toHaveBeenCalled();
    });

    it('n’écrit rien si la variante ne change pas', async () => {
      const repo = creer();
      await expect(repo.changerVariante(carte, 'normal', null)).resolves.toEqual({
        statut: 'change',
        id: 'base1-58_normal',
      });
      expect(firestore.lire).not.toHaveBeenCalled();
      expect(firestore.changerVariante).not.toHaveBeenCalled();
    });
  });
});

describe('modification depuis la fiche', () => {
  it('garde les seuls champs fournis', () => {
    expect(preparerModification({ quantity: 4 })).toEqual({ quantity: 4 });
    expect(preparerModification({ condition: 'mint' })).toEqual({ condition: 'mint' });
    expect(preparerModification({ condition: null })).toEqual({ condition: null });
    expect(preparerModification({ quantity: 1, condition: 'poor' })).toEqual({
      quantity: 1,
      condition: 'poor',
    });
  });

  it('refuse une quantité nulle, négative ou décimale, un état inconnu ou rien', () => {
    const invalides = [
      { quantity: 0 },
      { quantity: -2 },
      { quantity: 1.5 },
      { condition: 'neuve' as never },
      {},
    ];
    for (const m of invalides) expect(() => preparerModification(m)).toThrow(EcritureRefusee);
  });
});

describe('changement de variante', () => {
  const estimation = { eur: 4.5, source: 'cardmarket' as const, fetchedAt: maintenant };
  const avant = new Date('2026-11-01T10:00:00Z');
  const carte = {
    id: 'base1-58_normal',
    ...preparerAjout(pikachu, avant),
    quantity: 2,
    condition: 'good' as const,
    estimatedPrice: { eur: 1, source: 'cardmarket' as const, fetchedAt: avant },
    verifiedPrice: { eur: 2, verifiedAt: avant },
    priceHistory: [{ eur: 1, date: avant }],
  };

  it('déplace la carte : date, quantité et état gardés, prix de la nouvelle variante', () => {
    expect(planifierChangementVariante(carte, 'holo', null, estimation)).toEqual({
      type: 'deplacement',
      ancienId: 'base1-58_normal',
      nouvelId: 'base1-58_holo',
      donnees: {
        ...preparerAjout({ ...pikachu, variant: 'holo', estimatedPrice: estimation }, avant),
        quantity: 2,
        condition: 'good',
      },
    });
  });

  it('omet l’état absent (Firestore refuse undefined)', () => {
    const sansEtat = { ...carte, condition: undefined };
    const plan = planifierChangementVariante(sansEtat, 'holo', null, null);
    expect(plan.type === 'deplacement' && 'condition' in plan.donnees).toBe(false);
  });

  it('fusionne : quantités additionnées, état de la carte existante prioritaire', () => {
    const existante = {
      ...carte,
      id: 'base1-58_reverse',
      variant: 'reverse' as const,
      quantity: 1,
      condition: 'mint' as const,
    };
    expect(planifierChangementVariante(carte, 'reverse', existante, estimation)).toEqual({
      type: 'fusion',
      ancienId: 'base1-58_normal',
      nouvelId: 'base1-58_reverse',
      champs: { quantity: 3, condition: 'mint' },
    });

    const sansEtat = { ...existante, condition: undefined };
    const plan = planifierChangementVariante(carte, 'reverse', sansEtat, estimation);
    expect(plan.type === 'fusion' && plan.champs.condition).toBe('good');
  });

  it('refuse la même variante ou une variante inconnue', () => {
    expect(() => planifierChangementVariante(carte, 'normal', null, null)).toThrow(
      EcritureRefusee,
    );
    expect(() => planifierChangementVariante(carte, 'shiny' as never, null, null)).toThrow(
      EcritureRefusee,
    );
  });
});
