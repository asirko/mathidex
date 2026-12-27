import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom, take, toArray } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionPartagee } from '../collections/collections.models';
import { DocumentBrut } from '../collections/collections.service';
import {
  CARTES_FIRESTORE,
  GARDE_ECOUTE_MS,
  CartesFirestore,
  CollectionRepository,
  EcritureRefusee,
  NouvelleCarte,
  preparerModification,
  PRIX_VERIFIE_MAX,
  avecPrixDeLaSoeur,
  changementVersion,
  ligneQuiRecoit,
  parAnciennete,
  preparerAjout,
  preparerLotAjout,
  soeurDeVersion,
  versCartes,
  appliquerChangements,
  InstantaneCartes,
} from './collection-repository';
import { CollectionCard } from './collection-card.models';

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
    expect('details' in donnees).toBe(false);
  });

  it('garde les détails recopiés de TCGdex (ADR 0034)', () => {
    const details = { category: 'Pokémon', rarity: 'Commune', types: ['Électrique'] };
    expect(preparerAjout({ ...pikachu, details }, maintenant).details).toEqual(details);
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

/** Ligne de la collection : Pikachu, ajoutée le `jour` de décembre. */
function ligne(id: string, jour: number, champs: Partial<CollectionCard> = {}): CollectionCard {
  return {
    id,
    ...preparerAjout(pikachu, new Date(2026, 11, jour)),
    ...champs,
  };
}

describe('lignes d’une carte (ADR 0036)', () => {
  const prix = { eur: 3, source: 'cardmarket' as const, fetchedAt: maintenant };
  const historique = [{ eur: 3, date: maintenant }];

  it('range les lignes de la plus ancienne à la plus récente, puis par id', () => {
    const lignes = [ligne('c', 5), ligne('b', 2), ligne('a', 5)];
    expect(parAnciennete(lignes).map((l) => l.id)).toEqual(['b', 'a', 'c']);
  });

  it('donne l’exemplaire scanné à la plus ancienne ligne sans état', () => {
    const lignes = [ligne('bon', 1, { condition: 'good' }), ligne('recent', 9), ligne('ancien', 3)];
    expect(ligneQuiRecoit(lignes)?.id).toBe('ancien');
  });

  it('demande une nouvelle ligne quand toutes ont un état', () => {
    expect(ligneQuiRecoit([ligne('bon', 1, { condition: 'good' })])).toBeNull();
    expect(ligneQuiRecoit([])).toBeNull();
  });

  it('trouve la plus ancienne ligne d’une version, sauf celle qu’on modifie', () => {
    const lignes = [
      ligne('n1', 1),
      ligne('r2', 4, { variant: 'reverse' }),
      ligne('r1', 2, { variant: 'reverse' }),
    ];
    expect(soeurDeVersion(lignes, 'reverse')?.id).toBe('r1');
    expect(soeurDeVersion(lignes, 'reverse', 'r1')?.id).toBe('r2');
    expect(soeurDeVersion(lignes, 'holo')).toBeNull();
  });

  it('recopie le prix et l’historique de la sœur dans une nouvelle ligne', () => {
    const soeur = ligne('s', 1, { estimatedPrice: prix, priceHistory: historique });
    const lu = { ...prix, eur: 4 };
    expect(avecPrixDeLaSoeur({ ...pikachu, estimatedPrice: lu }, soeur)).toEqual({
      ...pikachu,
      estimatedPrice: prix,
      priceHistory: historique,
    });
    expect(avecPrixDeLaSoeur({ ...pikachu, estimatedPrice: lu }, null).estimatedPrice).toBe(lu);
  });

  it('garde le prix lu quand la sœur n’en a pas', () => {
    const soeur = ligne('s', 1, { priceHistory: historique });
    expect(avecPrixDeLaSoeur({ ...pikachu, estimatedPrice: prix }, soeur)).toMatchObject({
      estimatedPrice: prix,
      priceHistory: historique,
    });
  });

  it('prépare un changement de version, avec ou sans sœur', () => {
    const soeur = ligne('s', 1, {
      variant: 'holo',
      estimatedPrice: prix,
      priceHistory: historique,
    });
    expect(changementVersion('holo', soeur, null)).toEqual({
      variant: 'holo',
      estimatedPrice: prix,
      priceHistory: historique,
    });
    expect(changementVersion('holo', null, prix)).toEqual({
      variant: 'holo',
      estimatedPrice: prix,
      priceHistory: [],
    });
    expect(changementVersion('holo', null, null).estimatedPrice).toBeNull();
    expect(() => changementVersion('shiny' as never, null, null)).toThrow(EcritureRefusee);
  });

  it('écrit l’historique recopié à l’ajout', () => {
    expect(
      preparerAjout({ ...pikachu, priceHistory: historique }, maintenant).priceHistory,
    ).toEqual(historique);
  });
});

describe('appliquerChangements', () => {
  it('écarte un document mal formé, puis le reprend une fois corrigé', () => {
    const lignes = new Map<string, CollectionCard | null>();
    expect(
      appliquerChangements(lignes, {
        ids: ['x', 'p1'],
        changements: [
          { type: 'ajout', id: 'x', donnees: { name: 'Sans le reste' } },
          { type: 'ajout', id: 'p1', donnees: docPikachu.donnees },
        ],
      }).map((c) => c.id),
    ).toEqual(['p1']);
    expect(
      appliquerChangements(lignes, {
        ids: ['x', 'p1'],
        changements: [{ type: 'modif', id: 'x', donnees: docPikachu.donnees }],
      }).map((c) => c.id),
    ).toEqual(['x', 'p1']);
  });

  it('écarte une ligne marquée supprimée, même avant l’heure du serveur', () => {
    const lignes = new Map<string, CollectionCard | null>();
    appliquerChangements(lignes, {
      ids: ['p1'],
      changements: [{ type: 'ajout', id: 'p1', donnees: docPikachu.donnees }],
    });
    const donnees = docPikachu.donnees as object;
    expect(
      appliquerChangements(lignes, {
        ids: ['p1'],
        changements: [{ type: 'modif', id: 'p1', donnees: { ...donnees, deletedAt: null } }],
      }),
    ).toEqual([]);
    expect(lignes.has('p1')).toBe(false);
  });

  it('suit l’ordre des ids, même quand seul l’ordre change', () => {
    const lignes = new Map<string, CollectionCard | null>();
    appliquerChangements(lignes, {
      ids: ['a', 'b'],
      changements: [
        { type: 'ajout', id: 'a', donnees: docPikachu.donnees },
        { type: 'ajout', id: 'b', donnees: docPikachu.donnees },
      ],
    });
    expect(
      appliquerChangements(lignes, { ids: ['b', 'a'], changements: [] }).map((c) => c.id),
    ).toEqual(['b', 'a']);
  });
});

describe('CollectionRepository', () => {
  const mathis: CollectionPartagee = { id: 'm', name: 'Mathis', role: 'owner' };
  let active: ReturnType<typeof signal<CollectionPartagee | null>>;
  let firestore: { [K in keyof CartesFirestore]: ReturnType<typeof vi.fn> };
  let ecoutes: {
    id: string;
    suivant: (d: DocumentBrut[], depuisLeCache?: boolean) => void;
    brut: (i: InstantaneCartes) => void;
    arreter: ReturnType<typeof vi.fn>;
  }[];

  function creer(): CollectionRepository {
    active = signal<CollectionPartagee | null>(mathis);
    ecoutes = [];
    firestore = {
      ecouter: vi.fn((id: string, suivant: (i: InstantaneCartes) => void) => {
        const arreter = vi.fn();
        // Le faux reçoit la liste entière et la transmet comme Firestore : tous les
        // documents présents comme changés, les absents comme retirés.
        let avant: string[] = [];
        const complet = (documents: DocumentBrut[], depuisLeCache?: boolean) => {
          const ids = documents.map((d) => d.id);
          const retraits = avant
            .filter((a) => !ids.includes(a))
            .map((a) => ({ type: 'retrait' as const, id: a }));
          avant = ids;
          suivant({
            ids,
            changements: [
              ...retraits,
              ...documents.map((d) => ({ type: 'modif' as const, id: d.id, donnees: d.donnees })),
            ],
            depuisLeCache,
          });
        };
        ecoutes.push({ id, suivant: complet, brut: suivant, arreter });
        return arreter;
      }),
      chercher: vi.fn(async () => []),
      creer: vi.fn(async () => 'nouvel-id'),
      ajouterLot: vi.fn(async () => undefined),
      majTcgdex: vi.fn(async () => undefined),
      lirePrixRelusLe: vi.fn(async () => null),
      noterPrixRelus: vi.fn(async () => undefined),
      modifier: vi.fn(async () => undefined),
      changerVersion: vi.fn(async () => undefined),
      supprimer: vi.fn(async () => undefined),
      supprimeesAvant: vi.fn(async () => ['vieille']),
      effacer: vi.fn(async () => undefined),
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

  afterEach(() => vi.useRealTimers());

  it('écoute les cartes d’une collection et arrête un peu après la désinscription', () => {
    vi.useFakeTimers();
    const repo = creer();
    const recues: unknown[] = [];
    const abonnement = repo.ecouter('m').subscribe((c) => recues.push(c));

    ecoutes[0].suivant([docPikachu, { id: 'x', donnees: {} }]);
    abonnement.unsubscribe();

    expect(ecoutes[0].id).toBe('m');
    expect(recues).toEqual([versCartes([docPikachu])]);
    expect(ecoutes[0].arreter).not.toHaveBeenCalled();
    vi.advanceTimersByTime(GARDE_ECOUTE_MS);
    expect(ecoutes[0].arreter).toHaveBeenCalled();
  });

  it('partage une seule écoute entre les abonnés et donne la dernière liste aux nouveaux', () => {
    vi.useFakeTimers();
    const repo = creer();
    const premier: unknown[] = [];
    const second: unknown[] = [];
    const a = repo.ecouter('m').subscribe((c) => premier.push(c));
    ecoutes[0].suivant([docPikachu]);
    const b = repo.ecouter('m').subscribe((c) => second.push(c));

    expect(firestore.ecouter).toHaveBeenCalledOnce();
    expect(second).toEqual([versCartes([docPikachu])]);
    expect(second[0]).toBe(premier[0]);

    // Retour sur un écran dans le délai de garde : la même écoute, sans relecture.
    a.unsubscribe();
    b.unsubscribe();
    vi.advanceTimersByTime(GARDE_ECOUTE_MS - 1);
    const c = repo.ecouter('m').subscribe();
    expect(firestore.ecouter).toHaveBeenCalledOnce();
    c.unsubscribe();
  });

  it('ne reconvertit que les lignes changées et garde les autres objets', () => {
    const repo = creer();
    const recues: CollectionCard[][] = [];
    repo.ecouter('m').subscribe((c) => recues.push(c));
    const salameche = { ...preparerAjout(pikachu, maintenant), name: 'Salamèche' };

    ecoutes[0].brut({
      ids: ['s1', 'p1'],
      changements: [
        { type: 'ajout', id: 's1', donnees: salameche },
        { type: 'ajout', id: 'p1', donnees: docPikachu.donnees },
      ],
    });
    ecoutes[0].brut({
      ids: ['s1', 'p1'],
      changements: [{ type: 'modif', id: 's1', donnees: { ...salameche, quantity: 2 } }],
    });
    ecoutes[0].brut({ ids: ['p1'], changements: [{ type: 'retrait', id: 's1' }] });

    expect(recues.map((l) => l.map((c) => c.id))).toEqual([['s1', 'p1'], ['s1', 'p1'], ['p1']]);
    expect(recues[1][0].quantity).toBe(2);
    expect(recues[1][0]).not.toBe(recues[0][0]);
    expect(recues[1][1]).toBe(recues[0][1]);
    expect(recues[2][0]).toBe(recues[0][1]);
  });

  it('n’émet pas une liste vide lue dans le cache avant la réponse du serveur', () => {
    const repo = creer();
    const recues: unknown[] = [];
    repo.ecouter('m').subscribe((c) => recues.push(c));

    ecoutes[0].suivant([], true);
    expect(recues).toEqual([]);
    ecoutes[0].suivant([docPikachu], true);
    ecoutes[0].suivant([], false);
    expect(recues).toEqual([versCartes([docPikachu]), []]);
  });

  it('repart d’une nouvelle écoute après une erreur', () => {
    const repo = creer();
    const erreurs: unknown[] = [];
    firestore.ecouter.mockImplementationOnce(
      (_id: string, _s: unknown, erreur: (e: unknown) => void) => {
        erreur(new Error('refus'));
        return vi.fn();
      },
    );
    repo.ecouter('m').subscribe({ error: (e) => erreurs.push(e) });
    repo.ecouter('m').subscribe();

    expect(erreurs).toHaveLength(1);
    expect(firestore.ecouter).toHaveBeenCalledTimes(2);
  });

  it('suit la collection active et change d’écoute quand elle change', async () => {
    vi.useFakeTimers();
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
    vi.advanceTimersByTime(GARDE_ECOUTE_MS);
    expect(ecoutes[0].arreter).toHaveBeenCalled();
  });

  describe('exemplaires scannés (ADR 0036, ADR 0052)', () => {
    it('crée une ligne par version, avec sa quantité, en un seul lot', async () => {
      const repo = creer();
      const normales = { ...pikachu, quantity: 3 };
      const holo = { ...pikachu, variant: 'holo' as const };
      await repo.ajouterExemplaires([normales, holo], maintenant);

      expect(firestore.chercher).toHaveBeenCalledWith('m', 'base1-58');
      expect(firestore.ajouterLot.mock.calls).toEqual([
        [
          'm',
          {
            creations: [preparerAjout(normales, maintenant), preparerAjout(holo, maintenant)],
            increments: [],
          },
        ],
      ]);
    });

    it('augmente la ligne sans état de la version déjà là, pas celle d’une autre version', () => {
      const lot = preparerLotAjout(
        [
          { ...pikachu, quantity: 2 },
          { ...pikachu, variant: 'reverse' },
        ],
        [ligne('bon', 1, { condition: 'good' }), ligne('sans', 2)],
        maintenant,
      );
      expect(lot.increments).toEqual([{ carteId: 'sans', n: 2 }]);
      expect(lot.creations.map((c) => c.variant)).toEqual(['reverse']);
    });

    it('crée une ligne sans état, au prix de ses sœurs, quand toutes ont un état', () => {
      const prix = { eur: 3, source: 'cardmarket' as const, fetchedAt: maintenant };
      const historique = [{ eur: 3, date: maintenant }];
      expect(
        preparerLotAjout(
          [{ ...pikachu, quantity: 4 }],
          [ligne('bon', 1, { condition: 'good', estimatedPrice: prix, priceHistory: historique })],
          maintenant,
        ),
      ).toEqual({
        creations: [
          preparerAjout(
            { ...pikachu, quantity: 4, estimatedPrice: prix, priceHistory: historique },
            maintenant,
          ),
        ],
        increments: [],
      });
    });

    it('ignore les lignes supprimées', async () => {
      const repo = creer();
      const donnees = { ...preparerAjout(pikachu, maintenant), deletedAt: new Date() };
      firestore.chercher.mockResolvedValue([{ id: 's', donnees }]);
      await expect(repo.lignesDeCarte('base1-58')).resolves.toEqual([]);
      await repo.ajouterExemplaires([pikachu], maintenant);
      expect(firestore.ajouterLot).toHaveBeenCalledWith('m', {
        creations: [preparerAjout(pikachu, maintenant)],
        increments: [],
      });
    });

    it('n’écrit rien si une ligne est illisible ou une quantité impossible', async () => {
      const repo = creer();
      firestore.chercher.mockResolvedValueOnce([{ id: 'x', donnees: { name: 'Sans le reste' } }]);
      await expect(repo.ajouterExemplaires([pikachu])).rejects.toThrow(EcritureRefusee);
      await expect(repo.ajouterExemplaires([])).rejects.toThrow(EcritureRefusee);
      await expect(
        repo.ajouterExemplaires([pikachu, { ...pikachu, quantity: 0 }]),
      ).rejects.toThrow(EcritureRefusee);
      await expect(
        repo.ajouterExemplaires([pikachu, { ...pikachu, tcgdexId: 'base1-4' }]),
      ).rejects.toThrow(EcritureRefusee);
      expect(firestore.ajouterLot).not.toHaveBeenCalled();
    });

    it('rend toutes les versions possédées d’une carte, des plus anciennes aux plus récentes', async () => {
      const repo = creer();
      firestore.chercher.mockResolvedValueOnce([
        { id: 'r', donnees: preparerAjout({ ...pikachu, variant: 'holo' }, new Date(2026, 11, 9)) },
        { id: 'a', donnees: preparerAjout(pikachu, new Date(2026, 11, 1)) },
      ]);
      const lignes = await repo.lignesDeCarte('base1-58');
      expect(lignes.map((l) => [l.id, l.variant])).toEqual([
        ['a', 'normal'],
        ['r', 'holo'],
      ]);
    });
  });

  it('supprime dans la collection active', async () => {
    const repo = creer();
    await repo.supprimer('p1');
    expect(firestore.supprimer).toHaveBeenCalledWith('m', 'p1');
  });

  it('crée une ligne sans chercher de doublon (fiche)', async () => {
    const repo = creer();
    await expect(repo.creerLigne(pikachu, maintenant)).resolves.toBe('nouvel-id');
    expect(firestore.chercher).not.toHaveBeenCalled();
    expect(firestore.creer).toHaveBeenCalledWith('m', preparerAjout(pikachu, maintenant));
  });

  it('change la version d’une ligne, et refuse une version inconnue', async () => {
    const repo = creer();
    const champs = { variant: 'holo' as const, estimatedPrice: null, priceHistory: [] };
    await repo.changerVersion('p1', champs);
    expect(firestore.changerVersion).toHaveBeenCalledWith('m', 'p1', champs);
    await expect(
      repo.changerVersion('p1', { ...champs, variant: 'shiny' as never }),
    ).rejects.toThrow(EcritureRefusee);
  });

  it('refuse d’écrire sans collection ouverte', async () => {
    const repo = creer();
    active.set(null);
    await expect(repo.ajouterExemplaires([pikachu])).rejects.toThrow('Aucune collection ouverte.');
    await expect(repo.lignesDeCarte('base1-58')).resolves.toEqual([]);
    await expect(repo.supprimer('p1')).rejects.toThrow(EcritureRefusee);
    expect(firestore.ajouterLot).not.toHaveBeenCalled();
    expect(firestore.supprimer).not.toHaveBeenCalled();
  });

  it('cherche et efface les lignes supprimées pour le propriétaire seulement', async () => {
    const repo = creer();
    const avant = new Date(2026, 10, 1);
    await expect(repo.supprimeesAvant('m', avant)).resolves.toEqual(['vieille']);
    await repo.effacer('m', ['vieille']);
    expect(firestore.supprimeesAvant).toHaveBeenCalledWith('m', avant);
    expect(firestore.effacer).toHaveBeenCalledWith('m', ['vieille']);

    await repo.effacer('m', []);
    const trop = Array.from({ length: 501 }, (_, i) => `c${i}`);
    await expect(repo.effacer('m', trop)).rejects.toThrow(EcritureRefusee);
    expect(firestore.effacer).toHaveBeenCalledOnce();

    await expect(repo.effacer('autre', ['x'])).rejects.toThrow(EcritureRefusee);
    active.set({ id: 'm', name: 'Mathis', role: 'editor' });
    await expect(repo.supprimeesAvant('m', avant)).rejects.toThrow(EcritureRefusee);
    await expect(repo.effacer('m', ['x'])).rejects.toThrow(EcritureRefusee);
    expect(firestore.effacer).toHaveBeenCalledOnce();
  });

  it('refuse d’écrire pour un lecteur', async () => {
    const repo = creer();
    active.set({ id: 'z', name: 'Zoé', role: 'viewer' });
    await expect(repo.ajouterExemplaires([pikachu])).rejects.toThrow(
      'Tu peux seulement regarder la collection de Zoé.',
    );
    expect(firestore.ajouterLot).not.toHaveBeenCalled();
  });

  describe('mise à jour des prix', () => {
    const prix = {
      estimatedPrice: { eur: 2, source: 'cardmarket' as const, fetchedAt: maintenant },
      priceHistory: [{ eur: 2, date: maintenant }],
    };

    it('écrit l’estimation et l’historique dans la collection active', async () => {
      const repo = creer();
      await repo.mettreAJourDepuisTcgdex('m', [{ carteId: 'p1', champs: prix }]);
      expect(firestore.majTcgdex).toHaveBeenCalledWith('m', [{ carteId: 'p1', champs: prix }]);
    });

    it('refuse un lot de plus de 500 lignes et n’envoie pas un lot vide', async () => {
      const repo = creer();
      const majs = Array.from({ length: 501 }, (_, i) => ({ carteId: `p${i}`, champs: prix }));
      await expect(repo.mettreAJourDepuisTcgdex('m', majs)).rejects.toThrow(EcritureRefusee);
      await repo.mettreAJourDepuisTcgdex('m', []);
      expect(firestore.majTcgdex).not.toHaveBeenCalled();
    });

    it('n’écrit rien si la collection ouverte a changé depuis la lecture', async () => {
      const repo = creer();
      active.set({ id: 'z', name: 'Zoé', role: 'editor' });
      await expect(
        repo.mettreAJourDepuisTcgdex('m', [{ carteId: 'p1', champs: prix }]),
      ).rejects.toThrow('La collection ouverte a changé.');
      expect(firestore.majTcgdex).not.toHaveBeenCalled();
    });

    it('note la date du passage dans la collection active seulement', async () => {
      const repo = creer();
      await repo.noterPrixRelus('m', maintenant);
      expect(firestore.noterPrixRelus).toHaveBeenCalledWith('m', maintenant);
      active.set({ id: 'z', name: 'Zoé', role: 'editor' });
      await expect(repo.noterPrixRelus('m', maintenant)).rejects.toThrow(EcritureRefusee);
      expect(firestore.noterPrixRelus).toHaveBeenCalledOnce();
    });

    it('n’écrit rien pour un lecteur', async () => {
      const repo = creer();
      active.set({ id: 'm', name: 'Mathis', role: 'viewer' });
      await expect(
        repo.mettreAJourDepuisTcgdex('m', [{ carteId: 'p1', champs: prix }]),
      ).rejects.toThrow(EcritureRefusee);
      expect(firestore.majTcgdex).not.toHaveBeenCalled();
    });
  });

  it('laisse remonter l’erreur Firestore (refus des règles, réseau)', async () => {
    const repo = creer();
    const refus = { code: 'permission-denied' };
    firestore.supprimer.mockRejectedValueOnce(refus);
    await expect(repo.supprimer('p1')).rejects.toBe(refus);
  });

  describe('fiche carte (E6-05)', () => {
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

    it('enregistre ou retire le prix vérifié (E8-04)', async () => {
      const repo = creer();
      const verifiedPrice = { eur: 8, verifiedAt: maintenant };
      await repo.modifier('p1', { verifiedPrice });
      await repo.modifier('p1', { verifiedPrice: null });
      expect(firestore.modifier.mock.calls).toEqual([
        ['m', 'p1', { verifiedPrice }],
        ['m', 'p1', { verifiedPrice: null }],
      ]);
    });

    it('refuse une modification pour un lecteur', async () => {
      const repo = creer();
      active.set({ id: 'z', name: 'Zoé', role: 'viewer' });
      await expect(repo.modifier('p1', { quantity: 3 })).rejects.toThrow(EcritureRefusee);
      expect(firestore.modifier).not.toHaveBeenCalled();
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

  it('garde un prix vérifié valide, ou son retrait', () => {
    const verifiedPrice = { eur: 12.5, verifiedAt: maintenant };
    const plafond = { eur: PRIX_VERIFIE_MAX, verifiedAt: maintenant };
    expect(preparerModification({ verifiedPrice })).toEqual({ verifiedPrice });
    expect(preparerModification({ verifiedPrice: plafond })).toEqual({ verifiedPrice: plafond });
    expect(preparerModification({ verifiedPrice: null })).toEqual({ verifiedPrice: null });
  });

  it('refuse un prix vérifié nul, négatif, trop grand, non fini ou sans date valide', () => {
    const invalides = [
      { eur: 0, verifiedAt: maintenant },
      { eur: -1, verifiedAt: maintenant },
      { eur: PRIX_VERIFIE_MAX + 0.01, verifiedAt: maintenant },
      { eur: Number.NaN, verifiedAt: maintenant },
      { eur: Number.POSITIVE_INFINITY, verifiedAt: maintenant },
      { eur: 3, verifiedAt: new Date('invalide') },
    ];
    for (const verifiedPrice of invalides) {
      expect(() => preparerModification({ verifiedPrice })).toThrow(EcritureRefusee);
    }
  });
});
