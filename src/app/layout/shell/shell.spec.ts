import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AdminService } from '../../core/admin.service';
import { MODE_DEVELOPPEMENT } from '../../core/mode-developpement';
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
  let utilisateur: ReturnType<typeof signal<{ displayName: string | null; email: string | null } | null>>;
  let developpement: boolean;
  let admin: { estAdmin: ReturnType<typeof signal<boolean>>; verifier: ReturnType<typeof vi.fn> };
  let collections: {
    bandeau: ReturnType<typeof signal<string | null>>;
    estProprietaire: ReturnType<typeof signal<boolean>>;
    peutModifier: ReturnType<typeof signal<boolean>>;
    oublier: ReturnType<typeof vi.fn>;
    etat: ReturnType<typeof signal<string>>;
    active: ReturnType<typeof signal<{ id: string } | null>>;
  };

  async function demarrer(url: string): Promise<{ el: HTMLElement; harness: RouterTestingHarness }> {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: { pret: signal(true), connecte, seDeconnecter, utilisateur },
        },
        { provide: CollectionActiveService, useValue: collections },
        { provide: AdminService, useValue: admin },
        { provide: MODE_DEVELOPPEMENT, useValue: developpement },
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
              { path: 'tresor', component: PageVide, data: { titre: 'Trésor' } },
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
  const boutonCompte = (el: HTMLElement) =>
    el.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')!;
  const menu = (el: HTMLElement) => el.querySelector<HTMLElement>('[role="menu"]');
  const actions = (el: HTMLElement) =>
    [...(menu(el)?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])].map((a) =>
      a.textContent?.trim(),
    );
  const action = (el: HTMLElement, libelle: string) =>
    [...(menu(el)?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])].find(
      (a) => a.textContent?.trim() === libelle,
    );
  async function ouvrirMenu(el: HTMLElement, harness: RouterTestingHarness): Promise<void> {
    boutonCompte(el).click();
    harness.detectChanges();
    await harness.fixture.whenStable();
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
    connecte = signal(true);
    seDeconnecter = vi.fn(async () => connecte.set(false));
    utilisateur = signal<{ displayName: string | null; email: string | null } | null>({
      displayName: 'Zoé Martin',
      email: 'zoe@example.com',
    });
    developpement = false;
    admin = { estAdmin: signal(false), verifier: vi.fn(async () => false) };
    collections = {
      bandeau: signal(null),
      estProprietaire: signal(false),
      peutModifier: signal(true),
      oublier: vi.fn(),
      etat: signal('pret'),
      active: signal<{ id: string } | null>({ id: 'm' }),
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

  it('propose les 5 entrées de navigation, Scanner au milieu', async () => {
    const { el } = await demarrer('/collection');
    const liens = [...el.querySelectorAll('nav a')].map((a) => a.textContent?.trim());
    expect(liens).toEqual(['Collection', 'Pokédex', 'Scanner', 'Séries', 'Trésor']);
  });

  it('marque la page courante', async () => {
    const { el } = await demarrer('/series');
    const courant = el.querySelector('nav a[aria-current="page"]');
    expect(courant?.textContent?.trim()).toBe('Séries');
  });

  it('marque Trésor, rangé avec Séries dans la cellule de droite', async () => {
    const { el } = await demarrer('/tresor');
    const courant = el.querySelector('nav a[aria-current="page"]');
    expect(courant?.textContent?.trim()).toBe('Trésor');
    expect(courant?.parentElement?.classList).toContain('nav__groupe');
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

  describe("menu de l'utilisateur", () => {
    it('affiche le nom Google, sinon l’e-mail', async () => {
      const { el } = await demarrer('/collection');
      expect(boutonCompte(el).textContent).toContain('Zoé Martin');
      expect(boutonCompte(el).getAttribute('aria-expanded')).toBe('false');
      expect(menu(el)).toBeNull();

      TestBed.resetTestingModule();
      utilisateur.set({ displayName: null, email: 'zoe@example.com' });
      expect(boutonCompte((await demarrer('/collection')).el).textContent).toContain(
        'zoe@example.com',
      );
    });

    it('ouvre le menu : identité et actions, sans collection à changer ni admin', async () => {
      const { el, harness } = await demarrer('/collection');
      await ouvrirMenu(el, harness);
      expect(boutonCompte(el).getAttribute('aria-expanded')).toBe('true');
      expect(menu(el)?.textContent).toContain('zoe@example.com');
      expect(actions(el)).toEqual(['Mes collections', 'Passer en clair', 'Se déconnecter']);
      expect(document.activeElement?.textContent?.trim()).toBe('Mes collections');
    });

    it('toutes les actions : mes collections, membres et administration', async () => {
      collections.estProprietaire.set(true);
      admin.estAdmin.set(true);
      const { el, harness } = await demarrer('/collection');
      expect(admin.verifier).toHaveBeenCalled();
      await ouvrirMenu(el, harness);
      expect(actions(el)).toEqual([
        'Mes collections',
        'Passer en clair',
        'Membres',
        'Administration',
        "Banc d'essai",
        'Se déconnecter',
      ]);
      expect(action(el, 'Membres')?.getAttribute('href')).toBe('/membres');
      expect(action(el, 'Administration')?.getAttribute('href')).toBe('/admin');
      expect(action(el, "Banc d'essai")?.getAttribute('href')).toBe('/ocr-bench');
    });

    it("montre le banc d'essai en développement, même sans être super-admin", async () => {
      developpement = true;
      const { el, harness } = await demarrer('/collection');
      await ouvrirMenu(el, harness);
      expect(actions(el)).toEqual([
        'Mes collections',
        'Passer en clair',
        "Banc d'essai",
        'Se déconnecter',
      ]);
    });

    it('bascule le thème sans fermer le menu', async () => {
      const { el, harness } = await demarrer('/collection');
      const theme = TestBed.inject(ThemeService);
      expect(theme.actif()).toBe('sombre');
      await ouvrirMenu(el, harness);
      action(el, 'Passer en clair')!.click();
      harness.detectChanges();
      expect(theme.actif()).toBe('clair');
      expect(actions(el)).toContain('Passer en sombre');
    });

    it('se ferme avec Échap (focus rendu au bouton), un clic dehors, ou un 2e clic', async () => {
      const { el, harness } = await demarrer('/collection');
      await ouvrirMenu(el, harness);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      harness.detectChanges();
      expect(menu(el)).toBeNull();
      expect(document.activeElement).toBe(boutonCompte(el));

      await ouvrirMenu(el, harness);
      el.querySelector<HTMLElement>('main')!.click();
      harness.detectChanges();
      expect(menu(el)).toBeNull();

      await ouvrirMenu(el, harness);
      await ouvrirMenu(el, harness);
      expect(menu(el)).toBeNull();
    });

    it('flèches : passe d’une action à l’autre, en boucle', async () => {
      admin.estAdmin.set(true);
      const { el, harness } = await demarrer('/collection');
      await ouvrirMenu(el, harness);
      const touche = (key: string) =>
        menu(el)!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      touche('ArrowDown');
      expect(document.activeElement?.textContent?.trim()).toBe('Passer en clair');
      touche('End');
      expect(document.activeElement?.textContent?.trim()).toBe('Se déconnecter');
      touche('ArrowDown');
      expect(document.activeElement?.textContent?.trim()).toBe('Mes collections');
      touche('ArrowUp');
      expect(document.activeElement?.textContent?.trim()).toBe('Se déconnecter');
    });

    it('demande confirmation avant de déconnecter, et « Rester » annule', async () => {
      const { el, harness } = await demarrer('/series');
      const dialogue = el.querySelector('dialog')!;
      await ouvrirMenu(el, harness);
      action(el, 'Se déconnecter')!.click();
      harness.detectChanges();
      expect(dialogue.open).toBe(true);
      expect(menu(el)).toBeNull();
      expect(seDeconnecter).not.toHaveBeenCalled();

      bouton(el, 'Rester').click();
      expect(dialogue.open).toBe(false);
      expect(seDeconnecter).not.toHaveBeenCalled();
    });

    it('se déconnecte après confirmation et ramène sur /connexion', async () => {
      const { el, harness } = await demarrer('/series');
      await ouvrirMenu(el, harness);
      action(el, 'Se déconnecter')!.click();
      bouton(el, 'Me déconnecter').click();
      expect(seDeconnecter).toHaveBeenCalledExactlyOnceWith('/connexion');
      expect(collections.oublier).toHaveBeenCalledTimes(1);
      await vi.waitFor(async () => {
        await harness.fixture.whenStable();
        expect(url()).toBe('/connexion');
      });
    });

    it('ouvre « Mes collections », même avec une seule collection, en gardant la page', async () => {
      const { el, harness } = await demarrer('/series');
      await ouvrirMenu(el, harness);
      action(el, 'Mes collections')!.click();
      await vi.waitFor(async () => {
        await harness.fixture.whenStable();
        expect(url()).toBe('/collections?retour=%2Fseries');
      });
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

  it("renvoie au choix de la collection si la collection ouverte n'est plus accessible", async () => {
    const { harness } = await demarrer('/series');
    collections.active.set(null);
    await vi.waitFor(async () => {
      await harness.fixture.whenStable();
      expect(url()).toBe('/collections?retour=%2Fseries');
    });
  });

  it("reste sur la page tant que la collection ouverte est là", async () => {
    const { harness } = await demarrer('/series');
    await harness.fixture.whenStable();
    expect(url()).toBe('/series');
  });

  it("n'affiche pas de bandeau dans sa propre collection", async () => {
    const { el } = await demarrer('/collection');
    expect(el.querySelector('.bandeau')).toBeNull();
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
    expect(liens).toEqual(['Collection', 'Pokédex', 'Séries', 'Trésor']);
  });
});
