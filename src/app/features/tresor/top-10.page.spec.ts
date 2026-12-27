import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionCard } from '../../data/cartes/collection-card.models';
import { CalculTresorService } from './calcul/calcul-tresor.service';
import { EtatTresor } from './calcul/planification';
import { Tresor, calculerTresor } from './calculs/calcul-tresor';
import { versEntreeTresor } from './calculs/entree-tresor';
import { Top10Page } from './top-10.page';

const maintenant = new Date();

function carte(id: string, eur: number | null, quantity = 1): CollectionCard {
  return {
    id,
    tcgdexId: `sv01-${id}`,
    setId: 'sv01',
    localId: id,
    name: `Carte ${id}`,
    imageUrl: '',
    variant: 'normal',
    quantity,
    addedAt: new Date(maintenant.getTime() - 90 * 24 * 3600 * 1000),
    estimatedPrice: eur === null ? null : { eur, source: 'cardmarket', fetchedAt: maintenant },
    priceHistory: [],
  };
}

const tresor = (cartes: CollectionCard[]): Tresor =>
  calculerTresor(versEntreeTresor(cartes, maintenant));

describe('Top10Page', () => {
  let etats: Subject<EtatTresor>;
  let abonnements: number;

  async function afficher(etat?: EtatTresor) {
    const fixture = TestBed.createComponent(Top10Page);
    await fixture.whenStable();
    if (etat) etats.next(etat);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    etats = new Subject();
    abonnements = 0;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CollectionActiveService, useValue: { active: () => ({ id: 'm' }) } },
        {
          provide: CalculTresorService,
          useValue: {
            suivre: () => {
              abonnements++;
              return etats;
            },
          },
        },
      ],
    });
  });

  it('annonce le calcul en attendant le résultat', async () => {
    const el = await afficher();
    expect(el.textContent).toContain('Calcul du top 10…');
  });

  it('range les 10 cartes les plus précieuses, vers leur fiche', async () => {
    const cartes = Array.from({ length: 12 }, (_, i) => carte(String(i), i + 1, i === 11 ? 2 : 1));
    const el = await afficher({ statut: 'pret', tresor: tresor(cartes), ms: 1 });
    const liens = [...el.querySelectorAll<HTMLAnchorElement>('.l-tresor__top a')];
    expect(liens).toHaveLength(10);
    expect(liens[0].getAttribute('href')).toBe('/collection/sv01-11');
    expect(liens[0].textContent).toContain('×2');
    expect(liens[9].getAttribute('href')).toBe('/collection/sv01-2');
    expect(el.textContent).toContain('Tes 10 meilleures cartes font');
  });

  it('attend que les cartes aient un prix', async () => {
    const el = await afficher({ statut: 'pret', tresor: tresor([carte('1', null)]), ms: 1 });
    expect(el.textContent).toContain('Pas encore de top 10');
  });

  it('propose de réessayer après une erreur', async () => {
    const el = await afficher({ statut: 'erreur', tresor: null });
    (el.querySelector('button') as HTMLButtonElement).click();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(abonnements).toBe(2);
  });
});
