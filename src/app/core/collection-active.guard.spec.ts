import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { CollectionPartagee } from '../data/collections/collections.models';
import { collectionActiveGuard } from './collection-active.guard';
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
