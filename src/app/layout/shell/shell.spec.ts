import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AdminService } from '../../core/admin.service';
import { AuthService } from '../../core/auth.service';
import { CollectionActiveService } from '../../core/collection-active.service';
import { ThemeService } from '../../core/theme.service';
import { RafraichissementPrixService } from '../../data/prix/rafraichissement-prix.service';
import { Shell } from './shell';
import { TitreEnteteService } from './titre-entete.service';

@Component({ template: '' })
class PageVide {}

describe('Shell', () => {
  let connecte: ReturnType<typeof signal<boolean>>;
  let seDeconnecter: ReturnType<typeof vi.fn>;
  let admin: { estAdmin: ReturnType<typeof signal<boolean>>; verifier: ReturnType<typeof vi.fn> };
  let collections: {
    bandeau: ReturnType<typeof signal<string | null>>;
    plusieurs: ReturnType<typeof signal<boolean>>;
    peutModifier: ReturnType<typeof signal<boolean>>;
    oublier: ReturnType<typeof vi.fn>;
  };

  async function demarrer(url: string): Promise<{ el: HTMLElement; harness: RouterTestingHarness }> {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { pret: signal(true), connecte, seDeconnecter } },
        { provide: CollectionActiveService, useValue: collections },
        { provide: AdminService, useValue: admin },
        { provide: RafraichissementPrixService, useValue: { demarrer: vi.fn() } },
        provideRouter([
          { path: 'connexion', component: PageVide },
          { path: 'collections', component: PageVide },
          {
            path: '',
            component: Shell,
            children: [
              { path: 'collection', component: PageVide },
              { path: 'series', component: PageVide, data: { titre: 'Séries' } },
              { path: 'collection/:id', component: PageVide, data: { retour: '/collection' } },
            ],
          },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create(url);
    return { el: harness.fixture.nativeElement as HTMLElement, harness };
  }

  const bouton = (el: HTMLElement, libelle: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.getAttribute('aria-label') === libelle || b.textContent?.trim() === libelle,
    )!;
  const url = () => TestBed.inject(Router).url;

  beforeEach(() => {
    TestBed.resetTestingModule();
    connecte = signal(true);
    seDeconnecter = vi.fn(async () => connecte.set(false));
    admin = { estAdmin: signal(false), verifier: vi.fn(async () => false) };
    collections = {
      bandeau: signal(null),
      plusieurs: signal(false),
      peutModifier: signal(true),
      oublier: vi.fn(),
    };
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    // jsdom n'implémente pas les dialogues modaux.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
    };
    localStorage.clear();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('propose les 3 entrées de navigation, Scanner au milieu', async () => {
    const { el } = await demarrer('/collection');
    const liens = [...el.querySelectorAll('nav a')].map((a) => a.textContent?.trim());
    expect(liens).toEqual(['Collection', 'Scanner', 'Séries']);
  });

  it('marque la page courante', async () => {
    const { el } = await demarrer('/series');
    const courant = el.querySelector('nav a[aria-current="page"]');
    expect(courant?.textContent?.trim()).toBe('Séries');
  });

  it("affiche le titre de la page, ou le logo s'il n'y en a pas", async () => {
    expect((await demarrer('/collection')).el.querySelector('h1')?.textContent?.trim()).toBe(
      'Mathidex',
    );
    TestBed.resetTestingModule();
    expect((await demarrer('/series')).el.querySelector('h1')?.textContent?.trim()).toBe('Séries');
  });

  it('montre le titre fixé par la page et le bouton Retour demandé par la route', async () => {
    const { el, harness } = await demarrer('/collection/pika');
    expect(el.querySelector('a[aria-label="Retour"]')?.getAttribute('href')).toBe('/collection');
    TestBed.inject(TitreEnteteService).titre.set('Pikachu');
    harness.detectChanges();
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Pikachu');

    TestBed.inject(TitreEnteteService).titre.set(null);
    await harness.navigateByUrl('/series');
    expect(el.querySelector('a[aria-label="Retour"]')).toBeNull();
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Séries');
  });

  it('le bouton de thème bascule entre clair et sombre', async () => {
    const { el } = await demarrer('/collection');
    const theme = TestBed.inject(ThemeService);
    expect(theme.actif()).toBe('sombre');
    el.querySelector<HTMLButtonElement>('header button')?.click();
    expect(theme.actif()).toBe('clair');
  });

  it('demande confirmation avant de déconnecter, et « Rester » annule', async () => {
    const { el } = await demarrer('/series');
    const dialogue = el.querySelector('dialog')!;
    expect(dialogue.open).toBe(false);

    bouton(el, 'Se déconnecter').click();
    expect(dialogue.open).toBe(true);
    expect(seDeconnecter).not.toHaveBeenCalled();

    bouton(el, 'Rester').click();
    expect(dialogue.open).toBe(false);
    expect(seDeconnecter).not.toHaveBeenCalled();
  });

  it('se déconnecte après confirmation et ramène sur /connexion', async () => {
    const { el, harness } = await demarrer('/series');
    bouton(el, 'Se déconnecter').click();
    bouton(el, 'Me déconnecter').click();
    expect(seDeconnecter).toHaveBeenCalledTimes(1);
    expect(collections.oublier).toHaveBeenCalledTimes(1);

    await vi.waitFor(async () => {
      await harness.fixture.whenStable();
      expect(url()).toBe('/connexion');
    });
  });

  it('une session fermée ailleurs ramène sur /connexion en gardant la page', async () => {
    const { harness } = await demarrer('/series');
    connecte.set(false);
    await vi.waitFor(async () => {
      await harness.fixture.whenStable();
      expect(url()).toBe('/connexion?retour=%2Fseries');
    });
  });

  it("n'affiche ni bandeau ni bouton de changement dans sa seule collection", async () => {
    const { el } = await demarrer('/collection');
    expect(el.querySelector('.bandeau')).toBeNull();
    expect(bouton(el, 'Changer de collection')).toBeUndefined();
  });

  it('affiche le bandeau quand la collection ouverte est celle de quelqu\'un d\'autre', async () => {
    collections.bandeau.set('Tu modifies la collection de Mathis');
    const { el } = await demarrer('/collection');
    expect(el.querySelector('.bandeau')?.textContent?.trim()).toBe(
      'Tu modifies la collection de Mathis',
    );
  });

  it('masque « Scanner » pour un lecteur', async () => {
    collections.peutModifier.set(false);
    const { el } = await demarrer('/collection');
    const liens = [...el.querySelectorAll('nav a')].map((a) => a.textContent?.trim());
    expect(liens).toEqual(['Collection', 'Séries']);
  });

  it('change de collection en gardant la page courante', async () => {
    collections.plusieurs.set(true);
    const { el, harness } = await demarrer('/series');
    bouton(el, 'Changer de collection').click();
    await vi.waitFor(async () => {
      await harness.fixture.whenStable();
      expect(url()).toBe('/collections?retour=%2Fseries');
    });
  });

  describe('super-admin', () => {
    it("vérifie le rôle et n'affiche pas le lien pour un utilisateur ordinaire", async () => {
      const { el } = await demarrer('/collection');
      expect(admin.verifier).toHaveBeenCalled();
      expect(el.querySelector('a[aria-label="Administration"]')).toBeNull();
    });

    it('affiche le lien « Administration » vers /admin pour le super-admin', async () => {
      admin.estAdmin.set(true);
      const { el } = await demarrer('/collection');
      const lien = el.querySelector<HTMLAnchorElement>('a[aria-label="Administration"]');
      expect(lien?.getAttribute('href')).toBe('/admin');
    });
  });
});
