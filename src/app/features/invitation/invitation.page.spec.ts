import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { User } from '@angular/fire/auth';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AuthService } from '../../core/auth.service';
import { CollectionActiveService } from '../../core/collection-active.service';
import { ExamenInvitation, InvitationService } from '../../data/invitations/invitation.service';
import { Invitation, InvitationRefusee } from '../../data/invitations/invitations.models';
import { InvitationPage } from './invitation.page';

@Component({ template: 'page' })
class Page {}

const JETON = 'a'.repeat(43);
const zoe = { uid: 'uid-zoe', email: 'zoe@example.com', displayName: 'Zoé' } as User;

const invitation: Invitation = {
  jeton: JETON,
  kind: 'member',
  collectionId: 'col-mathis',
  collectionName: 'Mathis',
  role: 'viewer',
  createdBy: 'uid-papa',
  createdByName: 'Papa',
  createdAt: new Date('2026-12-23T10:00:00Z'),
  expiresAt: new Date('2026-12-30T10:00:00Z'),
  usedBy: null,
  usedAt: null,
};

describe('InvitationPage', () => {
  let utilisateur: ReturnType<typeof signal<User | null>>;
  let pret: ReturnType<typeof signal<boolean>>;
  let auth: Record<string, ReturnType<typeof vi.fn> | unknown>;
  let examiner: ReturnType<typeof vi.fn>;
  let accepter: ReturnType<typeof vi.fn>;
  let collections: Record<string, ReturnType<typeof vi.fn>>;

  async function demarrer() {
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: InvitationService, useValue: { examiner, accepter } },
        { provide: CollectionActiveService, useValue: collections },
        provideRouter(
          [
            { path: 'invitation/:jeton', component: InvitationPage },
            { path: 'collection', component: Page },
          ],
          withComponentInputBinding(),
        ),
      ],
    });
    const harness = await RouterTestingHarness.create(`/invitation/${JETON}`);
    const el = harness.fixture.nativeElement as HTMLElement;
    const rafraichir = async () => {
      await new Promise((r) => setTimeout(r));
      harness.detectChanges();
      await harness.fixture.whenStable();
    };
    await rafraichir();
    return { el, harness, rafraichir };
  }

  const texte = (el: HTMLElement) => el.textContent?.replace(/\s+/g, ' ') ?? '';
  const bouton = (el: HTMLElement, libelle: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes(libelle),
    );
  const url = () => TestBed.inject(Router).url;

  beforeEach(() => {
    TestBed.resetTestingModule();
    utilisateur = signal<User | null>(zoe);
    pret = signal(true);
    auth = {
      utilisateur,
      pret,
      seConnecter: vi.fn(async () => {
        utilisateur.set(zoe);
        return false;
      }),
      seDeconnecter: vi.fn(async () => utilisateur.set(null)),
      garderSessionHorsListe: vi.fn(),
      reverifier: vi.fn(async () => true),
    };
    examiner = vi.fn(async (): Promise<ExamenInvitation> => ({ statut: 'valide', invitation }));
    accepter = vi.fn(async () => ({
      collectionId: 'col-mathis',
      collectionName: 'Mathis',
      role: 'viewer',
    }));
    collections = {
      recharger: vi.fn(async () => undefined),
      choisir: vi.fn(() => true),
      oublier: vi.fn(),
    };
  });

  it('garde la session hors liste blanche tant que la page est ouverte', async () => {
    const { harness } = await demarrer();
    expect(auth['garderSessionHorsListe']).toHaveBeenLastCalledWith(true);
    harness.fixture.destroy();
    expect(auth['garderSessionHorsListe']).toHaveBeenLastCalledWith(false);
  });

  it("attend l'état initial de la session", async () => {
    pret.set(false);
    utilisateur.set(null);
    const { el } = await demarrer();
    expect(texte(el)).toContain("Chargement de l'invitation");
    expect(examiner).not.toHaveBeenCalled();
  });

  it('sans session : propose la connexion Google, puis examine l’invitation', async () => {
    utilisateur.set(null);
    const { el, rafraichir } = await demarrer();
    expect(texte(el)).toContain('Tu as reçu une invitation');
    expect(examiner).not.toHaveBeenCalled();

    bouton(el, 'Se connecter avec Google')!.click();
    await rafraichir();
    expect(auth['seConnecter']).toHaveBeenCalledOnce();
    expect(examiner).toHaveBeenCalledWith(JETON, zoe);
    expect(texte(el)).toContain('Accepter');
  });

  it('affiche une erreur de connexion quand aucune session ne s’est ouverte', async () => {
    utilisateur.set(null);
    (auth['seConnecter'] as ReturnType<typeof vi.fn>).mockRejectedValue({
      code: 'auth/network-request-failed',
    });
    const { el, rafraichir } = await demarrer();
    bouton(el, 'Se connecter avec Google')!.click();
    await rafraichir();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain("Pas d'Internet");
  });

  it("résume l'invitation : auteur, collection, rôle, expiration, compte utilisé", async () => {
    const { el } = await demarrer();
    const t = texte(el);
    expect(t).toContain("Papa t'invite à rejoindre la collection « Mathis » en tant que lecteur.");
    expect(t).toContain('sans les modifier');
    expect(t).toContain("Valable jusqu'au");
    expect(t).toContain('Connecté avec zoe@example.com');
  });

  it('accepte, relance le contrôle, ouvre la collection rejointe', async () => {
    const { el, rafraichir } = await demarrer();
    bouton(el, 'Accepter')!.click();
    await rafraichir();
    expect(accepter).toHaveBeenCalledWith(JETON, zoe);
    expect(auth['reverifier']).toHaveBeenCalledOnce();
    expect(collections['recharger']).toHaveBeenCalledOnce();
    expect(collections['choisir']).toHaveBeenCalledWith('col-mathis');
    expect(url()).toBe('/collection');
  });

  it.each([
    ['expiree', 'Invitation expirée'],
    ['utilisee', 'Invitation déjà utilisée'],
  ] as const)('invitation %s : explication, sans bouton Accepter', async (statut, titre) => {
    examiner.mockResolvedValue({ statut, invitation });
    const { el } = await demarrer();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain(titre);
    expect(bouton(el, 'Accepter')).toBeUndefined();
  });

  it('invitation introuvable', async () => {
    examiner.mockResolvedValue({ statut: 'introuvable' });
    const { el } = await demarrer();
    expect(texte(el)).toContain('Invitation introuvable');
  });

  it('déjà membre : ouvre la collection sans consommer l’invitation', async () => {
    examiner.mockResolvedValue({ statut: 'dejaMembre', invitation });
    const { el, rafraichir } = await demarrer();
    expect(texte(el)).toContain('Tu fais déjà partie de cette collection');
    bouton(el, 'Ouvrir la collection')!.click();
    await rafraichir();
    expect(accepter).not.toHaveBeenCalled();
    expect(collections['choisir']).toHaveBeenCalledWith('col-mathis');
    expect(url()).toBe('/collection');
  });

  it("refus à l'acceptation (utilisée entre-temps) : message, puis réexamen", async () => {
    accepter.mockRejectedValue(new InvitationRefusee('utilisee'));
    const { el, rafraichir } = await demarrer();
    bouton(el, 'Accepter')!.click();
    await rafraichir();
    expect(texte(el)).toContain('Invitation déjà utilisée');

    examiner.mockResolvedValue({ statut: 'utilisee', invitation });
    bouton(el, 'Réessayer')!.click();
    await rafraichir();
    expect(examiner).toHaveBeenCalledTimes(2);
  });

  it("ouverture impossible après l'acceptation : « Réessayer » rouvre sans réaccepter", async () => {
    (auth['reverifier'] as ReturnType<typeof vi.fn>).mockRejectedValueOnce({
      code: 'unavailable',
    });
    const { el, rafraichir } = await demarrer();
    bouton(el, 'Accepter')!.click();
    await rafraichir();
    expect(texte(el)).toContain("Pas d'Internet");

    bouton(el, 'Réessayer')!.click();
    await rafraichir();
    expect(accepter).toHaveBeenCalledOnce();
    expect(examiner).toHaveBeenCalledOnce();
    expect(url()).toBe('/collection');
  });

  it('erreur réseau à l’examen : « Réessayer » réexamine', async () => {
    examiner.mockRejectedValueOnce({ code: 'unavailable' });
    const { el, rafraichir } = await demarrer();
    expect(texte(el)).toContain("Pas d'Internet");
    bouton(el, 'Réessayer')!.click();
    await rafraichir();
    expect(texte(el)).toContain('Accepter');
  });

  it('changer de compte : déconnexion, retour à la connexion', async () => {
    const { el, rafraichir } = await demarrer();
    bouton(el, 'Changer de compte')!.click();
    await rafraichir();
    expect(collections['oublier']).toHaveBeenCalledOnce();
    expect(auth['seDeconnecter']).toHaveBeenCalledOnce();
    expect(texte(el)).toContain('Se connecter avec Google');
  });
});
