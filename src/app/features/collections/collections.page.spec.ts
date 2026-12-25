import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AdminService } from '../../core/admin.service';
import { AuthService } from '../../core/auth.service';
import { CollectionActiveService, EtatCollections } from '../../core/collection-active.service';
import { CollectionPartagee } from '../../data/collections/collections.models';
import { CollectionsPage } from './collections.page';

@Component({ template: 'page' })
class Page {}

const mathis: CollectionPartagee = { id: 'm', name: 'Mathis', role: 'editor' };
const zoe: CollectionPartagee = { id: 'z', name: 'Zoé', role: 'viewer' };

describe('CollectionsPage', () => {
  let etat: ReturnType<typeof signal<EtatCollections>>;
  let liste: ReturnType<typeof signal<CollectionPartagee[]>>;
  let active: ReturnType<typeof signal<CollectionPartagee | null>>;
  let service: Record<string, unknown>;
  let seDeconnecter: ReturnType<typeof vi.fn>;
  let admin: { estAdmin: ReturnType<typeof signal<boolean>>; verifier: ReturnType<typeof vi.fn> };

  async function demarrer(url: string) {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { seDeconnecter } },
        { provide: CollectionActiveService, useValue: service },
        { provide: AdminService, useValue: admin },
        provideRouter(
          [
            { path: 'collections', component: CollectionsPage },
            { path: 'collection', component: Page },
            { path: 'series', component: Page },
            { path: 'connexion', component: Page },
            { path: 'admin', component: Page },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    const harness = await RouterTestingHarness.create(url);
    return { el: harness.fixture.nativeElement as HTMLElement, harness };
  }

  const boutons = (el: HTMLElement) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].map((b) => b.textContent?.trim());
  const bouton = (el: HTMLElement, texte: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes(texte),
    )!;
  const url = () => TestBed.inject(Router).url;

  beforeEach(() => {
    TestBed.resetTestingModule();
    etat = signal<EtatCollections>('pret');
    liste = signal([mathis, zoe]);
    active = signal<CollectionPartagee | null>(null);
    seDeconnecter = vi.fn(async () => undefined);
    admin = { estAdmin: signal(false), verifier: vi.fn(async () => false) };
    service = {
      etat,
      collections: liste,
      active,
      assurerChargement: vi.fn(async () => undefined),
      recharger: vi.fn(async () => undefined),
      choisir: vi.fn((id: string) => {
        active.set(liste().find((c) => c.id === id) ?? null);
        return true;
      }),
      oublier: vi.fn(),
    };
  });

  it('liste les collections avec le rôle, et marque la collection ouverte', async () => {
    active.set(zoe);
    const { el } = await demarrer('/collections');
    expect(boutons(el).map((t) => t?.replace(/\s+/g, ''))).toEqual([
      'MathisÉditeur',
      'ZoéLecteur',
      'Medéconnecter',
    ]);
    expect(bouton(el, 'Zoé').getAttribute('aria-pressed')).toBe('true');
    expect(bouton(el, 'Mathis').getAttribute('aria-pressed')).toBe('false');
    expect(service['recharger']).toHaveBeenCalled();
  });

  it('ouvre la collection choisie puis revient à la page demandée', async () => {
    const { el, harness } = await demarrer('/collections?retour=%2Fseries');
    bouton(el, 'Mathis').click();
    expect(service['choisir']).toHaveBeenCalledWith('m');
    await vi.waitFor(async () => {
      await harness.fixture.whenStable();
      expect(url()).toBe('/series');
    });
  });

  it("revient à l'accueil sans page demandée", async () => {
    const { el, harness } = await demarrer('/collections');
    bouton(el, 'Zoé').click();
    await vi.waitFor(async () => {
      await harness.fixture.whenStable();
      expect(url()).toBe('/collection');
    });
  });

  it("dit qu'il n'y a aucune collection", async () => {
    liste.set([]);
    const { el } = await demarrer('/collections');
    expect(el.textContent).toContain("Aucune collection pour l'instant");
  });

  it("propose de réessayer après une erreur", async () => {
    etat.set('erreur');
    const { el } = await demarrer('/collections');
    expect(service['assurerChargement']).toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(
      'Impossible de charger tes collections',
    );
    bouton(el, 'Réessayer').click();
    expect(service['recharger']).toHaveBeenCalled();
  });

  it('déconnecte en oubliant la collection retenue', async () => {
    const { el, harness } = await demarrer('/collections');
    bouton(el, 'Me déconnecter').click();
    await vi.waitFor(async () => {
      await harness.fixture.whenStable();
      expect(url()).toBe('/connexion');
    });
    expect(service['oublier']).toHaveBeenCalled();
    expect(seDeconnecter).toHaveBeenCalledWith('/connexion');
  });

  describe('super-admin', () => {
    it("n'affiche pas le lien « Administration » aux autres", async () => {
      liste.set([]);
      const { el } = await demarrer('/collections');
      expect(admin.verifier).toHaveBeenCalled();
      expect(el.querySelector('a[href="/admin"]')).toBeNull();
      expect(el.textContent).toContain('Demande à un parent');
    });

    it('sans collection : lien « Administration » et message adapté', async () => {
      liste.set([]);
      admin.estAdmin.set(true);
      const { el } = await demarrer('/collections');
      expect(el.querySelector('a[href="/admin"]')?.textContent?.trim()).toBe('Administration');
      expect(el.textContent).toContain('Crée une invitation « nouvelle collection »');
      expect(el.textContent).not.toContain('Demande à un parent');
    });

    it('le lien reste là quand il y a des collections à choisir', async () => {
      admin.estAdmin.set(true);
      const { el } = await demarrer('/collections');
      expect(el.querySelector('a[href="/admin"]')).not.toBeNull();
    });
  });
});
