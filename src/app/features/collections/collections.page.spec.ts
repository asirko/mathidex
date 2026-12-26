import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AdminService } from '../../core/admin.service';
import { AuthService } from '../../core/auth.service';
import { CollectionActiveService, EtatCollections } from '../../core/collection-active.service';
import { CollectionPartagee } from '../../data/collections/collections.models';
import { CollectionsService } from '../../data/collections/collections.service';
import { InvitationService } from '../../data/invitations/invitation.service';
import { CollectionsPage } from './collections.page';

@Component({ template: 'page' })
class Page {}

const mathis: CollectionPartagee = { id: 'm', name: 'Mathis', role: 'editor' };
const zoe: CollectionPartagee = { id: 'z', name: 'Zoé', role: 'viewer' };
const lea: CollectionPartagee = { id: 'l', name: 'Collection de Léa', role: 'owner' };

describe('CollectionsPage', () => {
  let etat: ReturnType<typeof signal<EtatCollections>>;
  let liste: ReturnType<typeof signal<CollectionPartagee[]>>;
  let active: ReturnType<typeof signal<CollectionPartagee | null>>;
  let service: Record<string, unknown>;
  let seDeconnecter: ReturnType<typeof vi.fn>;
  let admin: { estAdmin: ReturnType<typeof signal<boolean>>; verifier: ReturnType<typeof vi.fn> };
  let gestion: Record<string, ReturnType<typeof vi.fn>>;
  let invitations: { creerCollectionPourMoi: ReturnType<typeof vi.fn> };
  const moi = { uid: 'moi', email: 'moi@example.com', displayName: 'Moi' };

  async function demarrer(url: string) {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { seDeconnecter, utilisateur: signal(moi) } },
        { provide: CollectionsService, useValue: gestion },
        { provide: InvitationService, useValue: invitations },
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
    gestion = {
      renommer: vi.fn(async (_id: string, nom: string) => nom.trim()),
      quitter: vi.fn(async () => undefined),
      supprimer: vi.fn(async () => undefined),
    };
    invitations = {
      creerCollectionPourMoi: vi.fn(async () => ({
        collectionId: 'n',
        collectionName: 'À moi',
        role: 'owner',
      })),
    };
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
      'Quitter…',
      'ZoéLecteur',
      'Quitter…',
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

  describe('gestion (ADR 0045)', () => {
    const saisir = (el: HTMLElement, nom: string, valeur: string) => {
      const champ = el.querySelector<HTMLInputElement>(`input[name="${nom}"]`)!;
      champ.value = valeur;
      champ.dispatchEvent(new Event('input'));
    };
    const parLibelle = (el: HTMLElement, libelle: string) =>
      el.querySelector<HTMLButtonElement>(`button[aria-label="${libelle}"]`)!;

    it('lien de retour vers la collection ouverte', async () => {
      active.set(zoe);
      const { el } = await demarrer('/collections');
      const retour = el.querySelector('a[href="/collection"]');
      expect(retour?.textContent).toContain('Retour à « Zoé »');
    });

    it('propose renommer et supprimer pour sa collection, quitter pour les autres', async () => {
      liste.set([lea, zoe]);
      const { el } = await demarrer('/collections');
      expect(parLibelle(el, 'Renommer Collection de Léa')).not.toBeNull();
      expect(parLibelle(el, 'Supprimer Collection de Léa')).not.toBeNull();
      expect(parLibelle(el, 'Quitter Collection de Léa')).toBeNull();
      expect(parLibelle(el, 'Quitter Zoé')).not.toBeNull();
      expect(parLibelle(el, 'Renommer Zoé')).toBeNull();
    });

    it('renomme sa collection puis relit la liste', async () => {
      liste.set([lea]);
      const { el, harness } = await demarrer('/collections');
      parLibelle(el, 'Renommer Collection de Léa').click();
      harness.detectChanges();
      expect(el.querySelector<HTMLInputElement>('input[name="nom"]')!.value).toBe(
        'Collection de Léa',
      );
      saisir(el, 'nom', '  Léa  ');
      harness.detectChanges();
      bouton(el, 'Enregistrer').click();
      await vi.waitFor(() => expect(service['recharger']).toHaveBeenCalledTimes(2));
      expect(gestion['renommer']).toHaveBeenCalledWith('l', '  Léa  ');
      harness.detectChanges();
      expect(el.querySelector('input[name="nom"]')).toBeNull();
    });

    it('n’enregistre pas un nom vide', async () => {
      liste.set([lea]);
      const { el, harness } = await demarrer('/collections');
      parLibelle(el, 'Renommer Collection de Léa').click();
      harness.detectChanges();
      saisir(el, 'nom', '   ');
      harness.detectChanges();
      expect(bouton(el, 'Enregistrer').disabled).toBe(true);
    });

    it('supprime seulement après avoir retapé le nom', async () => {
      liste.set([lea]);
      const { el, harness } = await demarrer('/collections');
      parLibelle(el, 'Supprimer Collection de Léa').click();
      harness.detectChanges();
      expect(el.textContent).toContain('Toutes ses cartes seront effacées');
      const supprimer = () => bouton(el, 'Supprimer');
      expect(supprimer().disabled).toBe(true);
      saisir(el, 'confirmation', 'collection de lé');
      harness.detectChanges();
      expect(supprimer().disabled).toBe(true);
      saisir(el, 'confirmation', 'collection de léa');
      harness.detectChanges();
      supprimer().click();
      await vi.waitFor(() => expect(gestion['supprimer']).toHaveBeenCalledWith('l', 'moi'));
      await vi.waitFor(() => expect(service['recharger']).toHaveBeenCalledTimes(2));
    });

    it('« Garder » referme la suppression sans rien effacer', async () => {
      liste.set([lea]);
      const { el, harness } = await demarrer('/collections');
      parLibelle(el, 'Supprimer Collection de Léa').click();
      harness.detectChanges();
      bouton(el, 'Garder').click();
      harness.detectChanges();
      expect(el.querySelector('input[name="confirmation"]')).toBeNull();
      expect(gestion['supprimer']).not.toHaveBeenCalled();
    });

    it('quitte une collection après confirmation', async () => {
      const { el, harness } = await demarrer('/collections');
      parLibelle(el, 'Quitter Zoé').click();
      harness.detectChanges();
      expect(el.textContent).toContain('il faudra une nouvelle invitation');
      const confirmer = [...el.querySelectorAll<HTMLButtonElement>('button')].find(
        (b) => b.textContent?.trim() === 'Quitter',
      )!;
      confirmer.click();
      await vi.waitFor(() => expect(gestion['quitter']).toHaveBeenCalledWith('z', 'moi'));
    });

    it('affiche l’erreur et garde la confirmation ouverte', async () => {
      gestion['quitter'].mockRejectedValueOnce({ code: 'unavailable' });
      const { el, harness } = await demarrer('/collections');
      parLibelle(el, 'Quitter Zoé').click();
      harness.detectChanges();
      [...el.querySelectorAll<HTMLButtonElement>('button')]
        .find((b) => b.textContent?.trim() === 'Quitter')!
        .click();
      await vi.waitFor(async () => {
        await harness.fixture.whenStable();
        expect(el.querySelector('[role="alert"]')?.textContent).toContain("Pas d'Internet");
      });
      expect(el.textContent).toContain('Quitter « Zoé » ?');
    });
  });

  describe('super-admin', () => {
    it('crée sa collection et l’ouvre (E4-13)', async () => {
      admin.estAdmin.set(true);
      liste.set([]);
      service['recharger'] = vi.fn(async () => liste.set([{ id: 'n', name: 'À moi', role: 'owner' }]));
      const { el, harness } = await demarrer('/collections');
      const champ = el.querySelector<HTMLInputElement>('input[name="nouvelle"]')!;
      champ.value = ' À moi ';
      champ.dispatchEvent(new Event('input'));
      harness.detectChanges();
      bouton(el, 'Créer').click();
      await vi.waitFor(async () => {
        await harness.fixture.whenStable();
        expect(url()).toBe('/collection');
      });
      expect(invitations.creerCollectionPourMoi).toHaveBeenCalledWith('À moi', moi);
      expect(service['choisir']).toHaveBeenCalledWith('n');
    });

    it('n’affiche pas la création aux autres', async () => {
      const { el } = await demarrer('/collections');
      expect(el.querySelector('input[name="nouvelle"]')).toBeNull();
    });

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
      expect(el.textContent).toContain('Crée ta collection ci-dessous');
      expect(el.textContent).not.toContain('Demande à un parent');
    });

    it('le lien reste là quand il y a des collections à choisir', async () => {
      admin.estAdmin.set(true);
      const { el } = await demarrer('/collections');
      expect(el.querySelector('a[href="/admin"]')).not.toBeNull();
    });
  });
});
