import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { CollectionPartagee } from '../data/collections/collections.models';
import { AuthService } from './auth.service';
import {
  collectionActiveGuard,
  modificationGuard,
  proprietaireGuard,
} from './collection-active.guard';
import { CollectionActiveService } from './collection-active.service';

@Component({ template: 'page' })
class Page {}

describe('collectionActiveGuard', () => {
  let active: ReturnType<typeof signal<CollectionPartagee | null>>;
  let assurerChargement: ReturnType<typeof vi.fn>;

  async function naviguer(url: string): Promise<string> {
    TestBed.configureTestingModule({
      providers: [
        { provide: CollectionActiveService, useValue: { active, assurerChargement } },
        provideRouter([
          { path: 'collections', component: Page },
          {
            path: '',
            canActivateChild: [collectionActiveGuard],
            children: [
              { path: 'collection', component: Page },
              { path: 'series', component: Page },
            ],
          },
        ]),
      ],
    });
    await RouterTestingHarness.create(url);
    return TestBed.inject(Router).url;
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    active = signal(null);
    assurerChargement = vi.fn(async () => undefined);
  });

  it('laisse passer quand une collection est ouverte, après le chargement', async () => {
    assurerChargement.mockImplementation(async () =>
      active.set({ id: 'm', name: 'Mathis', role: 'owner' }),
    );
    expect(await naviguer('/series')).toBe('/series');
    expect(assurerChargement).toHaveBeenCalled();
  });

  it("renvoie vers le choix en gardant la page demandée", async () => {
    expect(await naviguer('/series')).toBe('/collections?retour=%2Fseries');
  });

  it("renvoie vers le choix sans paramètre pour l'accueil", async () => {
    expect(await naviguer('/collection')).toBe('/collections');
  });
});

describe('modificationGuard', () => {
  let active: ReturnType<typeof signal<CollectionPartagee | null>>;
  let authPrete: Promise<void>;

  async function naviguer(url: string): Promise<string> {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { attendrePret: () => authPrete } },
        {
          provide: CollectionActiveService,
          useValue: {
            active,
            assurerChargement: async () => undefined,
            peutModifier: () => active()?.role === 'owner' || active()?.role === 'editor',
          },
        },
        provideRouter([
          { path: 'collections', component: Page },
          { path: 'collection', component: Page },
          { path: 'scanner', component: Page, canActivate: [modificationGuard] },
        ]),
      ],
    });
    await RouterTestingHarness.create(url);
    return TestBed.inject(Router).url;
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    active = signal(null);
    authPrete = Promise.resolve();
  });

  it('laisse passer un membre qui peut modifier', async () => {
    active.set({ id: 'm', name: 'Mathis', role: 'editor' });
    expect(await naviguer('/scanner')).toBe('/scanner');
  });

  it('renvoie un lecteur à l’accueil', async () => {
    active.set({ id: 'm', name: 'Mathis', role: 'viewer' });
    expect(await naviguer('/scanner')).toBe('/collection');
  });

  it('renvoie vers le choix sans collection ouverte', async () => {
    expect(await naviguer('/scanner')).toBe('/collections?retour=%2Fscanner');
  });

  it("attend l'état initial d'Auth avant de lire la collection (rechargement)", async () => {
    // La session est restaurée, puis la collection ouverte, après le départ de la garde.
    authPrete = new Promise((resoudre) =>
      setTimeout(() => {
        active.set({ id: 'm', name: 'Mathis', role: 'owner' });
        resoudre();
      }),
    );
    expect(await naviguer('/scanner')).toBe('/scanner');
  });
});

describe('proprietaireGuard', () => {
  let active: ReturnType<typeof signal<CollectionPartagee | null>>;
  let assurerChargement: ReturnType<typeof vi.fn>;

  async function naviguer(url: string): Promise<string> {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CollectionActiveService,
          useValue: {
            active,
            assurerChargement,
            estProprietaire: () => active()?.role === 'owner',
          },
        },
        provideRouter([
          { path: 'collections', component: Page },
          { path: 'collection', component: Page },
          { path: 'membres', component: Page, canActivate: [proprietaireGuard] },
        ]),
      ],
    });
    await RouterTestingHarness.create(url);
    return TestBed.inject(Router).url;
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    active = signal(null);
    assurerChargement = vi.fn(async () => undefined);
  });

  it('laisse passer le propriétaire, après le chargement', async () => {
    assurerChargement.mockImplementation(async () =>
      active.set({ id: 'm', name: 'Mathis', role: 'owner' }),
    );
    expect(await naviguer('/membres')).toBe('/membres');
  });

  it('renvoie un éditeur ou un lecteur à l’accueil', async () => {
    active.set({ id: 'm', name: 'Mathis', role: 'editor' });
    expect(await naviguer('/membres')).toBe('/collection');
    TestBed.resetTestingModule();
    active.set({ id: 'm', name: 'Mathis', role: 'viewer' });
    expect(await naviguer('/membres')).toBe('/collection');
  });

  it('renvoie vers le choix sans collection ouverte', async () => {
    expect(await naviguer('/membres')).toBe('/collections?retour=%2Fmembres');
  });
});
