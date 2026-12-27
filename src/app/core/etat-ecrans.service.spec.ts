import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { NavigationStart, Router } from '@angular/router';
import { Subject } from 'rxjs';

import { CollectionActiveService } from './collection-active.service';
import { EtatEcransService, garderDefilement } from './etat-ecrans.service';

const pret = signal(true);
const ailleurs = signal(false);

@Component({ selector: 'app-page', template: '', changeDetection: ChangeDetectionStrategy.OnPush })
class Page {
  constructor() {
    garderDefilement(() => 'page', pret, ailleurs);
  }
}

@Component({
  selector: 'app-hote',
  imports: [Page],
  template: `<main class="l-app__contenu">@if (ouverte()) { <app-page /> }</main>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Hote {
  readonly ouverte = signal(true);
}

describe('EtatEcransService', () => {
  let navigation: Subject<unknown>;
  const active = signal<{ id: string } | null>({ id: 'a' });

  beforeEach(() => {
    navigation = new Subject();
    active.set({ id: 'a' });
    pret.set(true);
    ailleurs.set(false);
    TestBed.configureTestingModule({
      providers: [
        { provide: CollectionActiveService, useValue: { active } },
        { provide: Router, useValue: { events: navigation } },
      ],
    });
  });

  it('rend le choix gardé, à part pour chaque collection', () => {
    const etats = TestBed.inject(EtatEcransService);
    etats.etat('filtre', 'x').set('y');
    expect(etats.etat('filtre', 'x')()).toBe('y');
    active.set({ id: 'b' });
    expect(etats.etat('filtre', 'x')()).toBe('x');
    active.set({ id: 'a' });
    expect(etats.etat('filtre', 'x')()).toBe('y');
  });

  async function defilerPuisQuitter() {
    const fixture = TestBed.createComponent(Hote);
    await fixture.whenStable();
    const zone = (fixture.nativeElement as HTMLElement).querySelector('main')!;
    zone.scrollTop = 420;
    navigation.next(new NavigationStart(1, '/ailleurs'));
    fixture.componentInstance.ouverte.set(false);
    await fixture.whenStable();
    // Un autre écran défile dans la même zone : la position gardée n'en dépend pas.
    zone.scrollTop = 7;
    navigation.next(new NavigationStart(1, '/ailleurs'));
    return { fixture, zone };
  }

  it('remet le défilement au retour, une fois la page remplie', async () => {
    const { fixture, zone } = await defilerPuisQuitter();
    pret.set(false);
    fixture.componentInstance.ouverte.set(true);
    await fixture.whenStable();
    expect(zone.scrollTop).toBe(7);
    pret.set(true);
    await fixture.whenStable();
    expect(zone.scrollTop).toBe(420);
  });

  it('laisse la page défiler elle-même quand elle le demande', async () => {
    const { fixture, zone } = await defilerPuisQuitter();
    ailleurs.set(true);
    fixture.componentInstance.ouverte.set(true);
    await fixture.whenStable();
    expect(zone.scrollTop).toBe(7);
  });
});
