import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { AppUpdateService } from '../../core/app-update.service';
import { NouveautesService } from '../../core/nouveautes/nouveautes.service';
import { Annonces } from './annonces';

describe('Annonces', () => {
  const textes = signal<readonly string[]>([]);
  const versionPrete = signal(false);
  const lu = vi.fn(() => textes.set([]));
  const appliquer = vi.fn();

  beforeAll(() => {
    // jsdom n'implémente pas les dialogues modaux.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
    };
  });

  function creer(): HTMLElement {
    TestBed.configureTestingModule({
      imports: [Annonces],
      providers: [
        { provide: NouveautesService, useValue: { textes, lu } },
        { provide: AppUpdateService, useValue: { versionPrete, appliquer } },
      ],
    });
    const fixture = TestBed.createComponent(Annonces);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function dialogue(el: HTMLElement, titre: string): HTMLDialogElement {
    return el.querySelector<HTMLDialogElement>(`dialog[aria-labelledby="${titre}"]`)!;
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    textes.set([]);
    versionPrete.set(false);
    lu.mockClear();
    appliquer.mockClear();
  });

  it('ne montre rien sans nouveauté ni nouvelle version', () => {
    const el = creer();
    expect(dialogue(el, 'titre-nouveautes').open).toBe(false);
    expect(dialogue(el, 'titre-mise-a-jour').open).toBe(false);
  });

  it('liste les nouveautés et les marque lues à la fermeture', () => {
    textes.set(['Tu peux trier par rareté.', 'Les filtres se replient.']);
    const el = creer();
    const d = dialogue(el, 'titre-nouveautes');
    expect(d.open).toBe(true);
    expect([...d.querySelectorAll('li')].map((li) => li.textContent?.trim())).toEqual([
      'Tu peux trier par rareté.',
      'Les filtres se replient.',
    ]);

    d.querySelector<HTMLButtonElement>('button')!.click();
    expect(d.open).toBe(false);
    expect(lu).toHaveBeenCalled();
  });

  it('prévient d’une nouvelle version et recharge seulement au clic', () => {
    const el = creer();
    versionPrete.set(true);
    TestBed.tick();
    const d = dialogue(el, 'titre-mise-a-jour');
    expect(d.open).toBe(true);
    expect(appliquer).not.toHaveBeenCalled();

    d.querySelector<HTMLButtonElement>('button')!.click();
    expect(appliquer).toHaveBeenCalled();
  });
});
