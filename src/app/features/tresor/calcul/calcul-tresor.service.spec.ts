import { TestBed } from '@angular/core/testing';
import { Subject, firstValueFrom, filter } from 'rxjs';
import { signal } from '@angular/core';

import { CollectionActiveService } from '../../../core/collection-active.service';
import { CollectionCard } from '../../../data/cartes/collection-card.models';
import { CollectionRepository } from '../../../data/cartes/collection-repository';
import { CollectionPartagee } from '../../../data/collections/collections.models';
import { CalculTresorService } from './calcul-tresor.service';

function carte(id: string, eur: number, quantity = 1): CollectionCard {
  return {
    id,
    tcgdexId: `x-${id}`,
    setId: 'x',
    localId: id,
    name: `Carte ${id}`,
    imageUrl: '',
    variant: 'normal',
    quantity,
    addedAt: new Date(2026, 0, 1),
    estimatedPrice: { eur, source: 'cardmarket', fetchedAt: new Date(2026, 0, 1) },
    priceHistory: [{ eur, date: new Date(2026, 0, 1) }],
  };
}

describe('CalculTresorService', () => {
  let active: ReturnType<typeof signal<CollectionPartagee | null>>;
  let cartes: Subject<CollectionCard[]>;
  let ecoutees: string[];

  beforeEach(() => {
    active = signal<CollectionPartagee | null>({ id: 'a', name: 'A', role: 'owner' });
    cartes = new Subject();
    ecoutees = [];
    TestBed.configureTestingModule({
      providers: [
        { provide: CollectionActiveService, useValue: { active } },
        {
          provide: CollectionRepository,
          useValue: {
            ecouter: (id: string) => {
              ecoutees.push(id);
              return cartes;
            },
          },
        },
      ],
    });
  });

  it('calcule le trésor de la collection active, même sans Worker', async () => {
    const service = TestBed.inject(CalculTresorService);
    const pret = firstValueFrom(service.suivre().pipe(filter((e) => e.statut === 'pret')));
    TestBed.tick();
    expect(ecoutees).toEqual(['a']);
    cartes.next([carte('1', 2.5, 2), carte('2', 10)]);
    const etat = await pret;
    expect(etat.statut === 'pret' && etat.tresor.valeurEur).toBe(15);
  });

  it("n'écoute rien sans collection active", () => {
    active.set(null);
    const service = TestBed.inject(CalculTresorService);
    const etats: unknown[] = [];
    service.suivre().subscribe((e) => etats.push(e));
    TestBed.tick();
    expect(ecoutees).toEqual([]);
    expect(etats).toEqual([]);
  });
});
