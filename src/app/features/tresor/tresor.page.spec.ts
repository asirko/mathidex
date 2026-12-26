import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionCard } from '../../data/cartes/collection-card.models';
import { CalculTresorService } from './calcul/calcul-tresor.service';
import { EtatTresor } from './calcul/planification';
import { Tresor, calculerTresor } from './calculs/calcul-tresor';
import { versEntreeTresor } from './calculs/entree-tresor';
import { TresorPage } from './tresor.page';

const maintenant = new Date();

function carte(id: string, eur: number): CollectionCard {
  return {
    id,
    tcgdexId: `sv01-${id}`,
    setId: 'sv01',
    localId: id,
    name: `Carte ${id}`,
    imageUrl: '',
    variant: 'normal',
    quantity: 1,
    addedAt: new Date(maintenant.getTime() - 90 * 24 * 3600 * 1000),
    estimatedPrice: { eur, source: 'cardmarket', fetchedAt: maintenant },
    priceHistory: [],
  };
}

const tresor = (cartes: CollectionCard[]): Tresor =>
  calculerTresor(versEntreeTresor(cartes, maintenant));

describe('TresorPage', () => {
  let etats: Subject<EtatTresor>;
  let abonnements: number;

  async function afficher(etat?: EtatTresor) {
    const fixture = TestBed.createComponent(TresorPage);
    // La page s'abonne au premier rendu ; l'état arrive ensuite, comme du worker.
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
        { provide: CollectionActiveService, useValue: { peutModifier: signal(true) } },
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

  it('annonce le calcul en attendant le premier résultat', async () => {
    const el = await afficher();
    expect(el.textContent).toContain('Calcul du trésor…');
  });

  it('invite à scanner une collection vide', async () => {
    const el = await afficher({ statut: 'pret', tresor: tresor([]), ms: 1 });
    expect(el.textContent).toContain('Ton trésor est vide');
    expect(el.querySelector('a[href="/scanner"]')).not.toBeNull();
  });

  it('montre la valeur, le podium vers les fiches et la part du top 10', async () => {
    const cartes = Array.from({ length: 12 }, (_, i) => carte(String(i), i + 1));
    const el = await afficher({ statut: 'pret', tresor: tresor(cartes), ms: 1 });
    expect(el.querySelector('.l-tresor__valeur')?.textContent?.replace(/\s/g, '')).toBe('78,00€');
    const liens = [...el.querySelectorAll('.l-tresor__podium a')].map((a) => a.getAttribute('href'));
    expect(liens).toEqual(['/collection/sv01-11', '/collection/sv01-10', '/collection/sv01-9']);
    expect(el.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('96');
  });

  it("garde l'ancien résultat pendant un recalcul", async () => {
    const t = tresor([carte('1', 5)]);
    const el = await afficher({ statut: 'calcul', tresor: t });
    expect(el.textContent).toContain('Ton trésor vaut');
    expect(el.textContent).toContain('Mise à jour…');
  });

  it('propose de réessayer après une erreur', async () => {
    const el = await afficher({ statut: 'erreur', tresor: null });
    expect(el.textContent).toContain('Impossible de calculer le trésor');
    (el.querySelector('button') as HTMLButtonElement).click();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(abonnements).toBe(2);
  });
});
