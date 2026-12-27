import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';

import { CollectionActiveService } from '../../core/collection-active.service';
import { CollectionCard } from '../../data/cartes/collection-card.models';
import { TcgdexService } from '../../data/tcgdex/tcgdex.service';
import { CalculTresorService } from './calcul/calcul-tresor.service';
import { EtatTresor } from './calcul/planification';
import { Tresor, calculerTresor } from './calculs/calcul-tresor';
import { versEntreeTresor } from './calculs/entree-tresor';
import { TresorPage } from './tresor.page';

const maintenant = new Date();

function carte(id: string, eur: number, ajouteeIlYA = 90): CollectionCard {
  return {
    id,
    tcgdexId: `sv01-${id}`,
    setId: 'sv01',
    localId: id,
    name: `Carte ${id}`,
    imageUrl: '',
    variant: 'normal',
    quantity: 1,
    addedAt: new Date(maintenant.getTime() - ajouteeIlYA * 24 * 3600 * 1000),
    estimatedPrice: { eur, source: 'cardmarket', fetchedAt: maintenant },
    priceHistory: [],
  };
}

const tresor = (cartes: CollectionCard[]): Tresor =>
  calculerTresor(versEntreeTresor(cartes, maintenant));

describe('TresorPage', () => {
  let etats: Subject<EtatTresor>;
  let abonnements: number;

  async function afficher(etat?: EtatTresor, par?: string) {
    const fixture = TestBed.createComponent(TresorPage);
    if (par) fixture.componentRef.setInput('par', par);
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
        {
          provide: TcgdexService,
          useValue: {
            getSets: () => Promise.resolve([{ id: 'sv01', name: 'Écarlate et Violet' }]),
          },
        },
        { provide: CollectionActiveService, useValue: { peutModifier: signal(true), active: () => ({ id: 'm' }) } },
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
    const liens = [...el.querySelectorAll('.l-tresor__podium a')].map((a) =>
      a.getAttribute('href'),
    );
    expect(liens).toEqual(['/collection/sv01-11', '/collection/sv01-10', '/collection/sv01-9']);
    expect(el.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('96');
    expect(el.querySelector('a[href="/tresor/top-10"]')?.textContent?.trim()).toBe(
      'Voir le top 10',
    );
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

  it('dessine la courbe, les tranches de prix et la valeur par rareté', async () => {
    const cartes = [carte('1', 0.5), carte('2', 3), carte('3', 25)];
    const el = await afficher({ statut: 'pret', tresor: tresor(cartes), ms: 1 });
    const libelles = [...el.querySelectorAll('svg[role="img"]')].map((g) =>
      g.getAttribute('aria-label'),
    );
    expect(libelles[0]).toMatch(/^Le trésor dans le temps : de /);
    expect(libelles[1]).toBe(
      'Exemplaires par tranche de prix : < 1 € 1, 1 à 5 € 1, 5 à 20 € 0, ≥ 20 € 1',
    );
    expect(libelles[2]).toMatch(/^Valeur par rareté : Sans rareté /);
    expect(el.querySelector('.puce[aria-pressed="true"]')?.textContent?.trim()).toBe('Rareté');
  });

  it('remplace une courbe trop courte par un message', async () => {
    const el = await afficher({ statut: 'pret', tresor: tresor([carte('1', 5, 0)]), ms: 1 });
    expect(el.textContent).toContain('La courbe se dessinera au fil des semaines');
  });

  it('change de découpage avec les puces, séries nommées', async () => {
    const el = await afficher({ statut: 'pret', tresor: tresor([carte('1', 5)]), ms: 1 });
    const serie = [...el.querySelectorAll<HTMLButtonElement>('.puce')].find(
      (b) => b.textContent?.trim() === 'Série',
    )!;
    serie.click();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(serie.getAttribute('aria-pressed')).toBe('true');
    const barres = el.querySelectorAll('svg[role="img"]')[2];
    expect(barres.getAttribute('aria-label')?.replace(/\s/g, ' ')).toBe(
      'Valeur par série : Écarlate et Violet 5,00 €',
    );
  });

  it('montre ce qui bouge cette semaine, vers la fiche', async () => {
    const jour = 24 * 3600 * 1000;
    const monte = {
      ...carte('1', 5),
      priceHistory: [
        { eur: 2, date: new Date(maintenant.getTime() - 10 * jour) },
        { eur: 5, date: new Date(maintenant.getTime() - 2 * jour) },
      ],
    };
    const el = await afficher({ statut: 'pret', tresor: tresor([monte, carte('2', 3)]), ms: 1 });
    const lien = el.querySelector<HTMLAnchorElement>('.l-tresor__mouvement')!;
    expect(lien.getAttribute('href')).toBe('/collection/sv01-1');
    expect(lien.getAttribute('aria-label')?.replace(/\s/g, ' ')).toBe(
      'Carte 1 monte de 3,00 €, 5,00 € maintenant',
    );
    expect(lien.querySelector('.l-tresor__ecart')?.textContent).toContain('↗');
  });

  it("dit quand aucun prix n'a bougé depuis 7 jours", async () => {
    const el = await afficher({ statut: 'pret', tresor: tresor([carte('1', 5)]), ms: 1 });
    expect(el.textContent).toContain("Aucun prix n'a bougé depuis 7 jours.");
  });

  it('ne propose pas le top 10 quand le podium montre déjà tout', async () => {
    const el = await afficher({
      statut: 'pret',
      tresor: tresor([carte('1', 5), carte('2', 3)]),
      ms: 1,
    });
    expect(el.querySelector('a[href="/tresor/top-10"]')).toBeNull();
  });

  it('arrive sur la répartition demandée par un raccourci (?par=serie)', async () => {
    const el = await afficher({ statut: 'pret', tresor: tresor([carte('1', 5)]), ms: 1 }, 'serie');
    expect(el.querySelector('.puce[aria-pressed="true"]')?.textContent?.trim()).toBe('Série');
  });

  it('retrouve le découpage choisi au retour, sauf si un raccourci en demande un autre', async () => {
    const pret: EtatTresor = { statut: 'pret', tresor: tresor([carte('1', 5)]), ms: 1 };
    const choisi = (el: HTMLElement) =>
      el.querySelector('.puce[aria-pressed="true"]')?.textContent?.trim();
    const el = await afficher(pret);
    [...el.querySelectorAll<HTMLButtonElement>('.puce')]
      .find((b) => b.textContent?.trim() === 'Type')!
      .click();
    expect(choisi(await afficher(pret))).toBe('Type');
    expect(choisi(await afficher(pret, 'serie'))).toBe('Série');
  });

  it('ignore un découpage inconnu', async () => {
    const el = await afficher(
      { statut: 'pret', tresor: tresor([carte('1', 5)]), ms: 1 },
      'n-importe',
    );
    expect(el.querySelector('.puce[aria-pressed="true"]')?.textContent?.trim()).toBe('Rareté');
  });
});
