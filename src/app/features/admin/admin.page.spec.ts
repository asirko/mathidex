import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AuthService } from '../../core/auth.service';
import { InvitationService } from '../../data/invitations/invitation.service';
import { Invitation, InvitationRefusee } from '../../data/invitations/invitations.models';
import { AdminPage } from './admin.page';

@Component({ template: 'page' })
class Page {}

const papa = { uid: 'uid-papa', email: 'papa@example.com', displayName: 'Papa' };
const J1 = 'a'.repeat(43);
const J2 = 'b'.repeat(43);
const lien = (jeton: string) => `http://localhost/invitation/${jeton}`;

function invitation(jeton: string, nom: string, champs: Partial<Invitation> = {}): Invitation {
  return {
    jeton,
    kind: 'collection',
    collectionId: `col-${jeton.slice(0, 3)}`,
    collectionName: nom,
    role: 'owner',
    createdBy: 'uid-papa',
    createdByName: 'Papa',
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000 + 60_000),
    usedBy: null,
    usedAt: null,
    ...champs,
  };
}

describe('AdminPage', () => {
  let service: Record<string, ReturnType<typeof vi.fn>>;
  let liste: Invitation[];
  let writeText: ReturnType<typeof vi.fn>;
  let share: ReturnType<typeof vi.fn> | undefined;

  async function demarrer() {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { utilisateur: signal(papa) } },
        { provide: InvitationService, useValue: service },
        provideRouter([
          { path: 'admin', component: AdminPage },
          { path: 'collection', component: Page },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create('/admin');
    const el = harness.fixture.nativeElement as HTMLElement;
    const rafraichir = async () => {
      await new Promise((r) => setTimeout(r));
      harness.detectChanges();
      await harness.fixture.whenStable();
    };
    await rafraichir();
    return { el, rafraichir };
  }

  const texte = (el: HTMLElement) => el.textContent?.replace(/\s+/g, ' ') ?? '';
  const boutons = (el: HTMLElement, libelle: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].filter((b) =>
      b.textContent?.includes(libelle),
    );
  const saisir = (el: HTMLElement, valeur: string) => {
    const champ = el.querySelector<HTMLInputElement>('input[name="nom"]')!;
    champ.value = valeur;
    champ.dispatchEvent(new Event('input'));
  };

  beforeEach(() => {
    TestBed.resetTestingModule();
    liste = [
      invitation(J1, 'Zoé'),
      invitation('c'.repeat(43), 'Utilisée', { usedBy: 'uid-x' }),
      invitation('d'.repeat(43), 'Membre', { kind: 'member', role: 'viewer' }),
    ];
    writeText = vi.fn(async () => undefined);
    share = undefined;
    service = {
      mesInvitations: vi.fn(async () => liste),
      creerInvitationCollection: vi.fn(async () => {
        liste = [invitation(J2, 'Léo'), ...liste];
        return { jeton: J2, lien: lien(J2), collectionId: 'col-bbb' };
      }),
      revoquer: vi.fn(async (jeton: string) => {
        liste = liste.filter((i) => i.jeton !== jeton);
      }),
      lien: vi.fn(lien),
    };
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'clipboard');
    Reflect.deleteProperty(navigator, 'share');
  });

  it('liste les invitations « collection » en attente seulement', async () => {
    const { el } = await demarrer();
    expect(service['mesInvitations']).toHaveBeenCalledWith('uid-papa');
    const items = [...el.querySelectorAll('.l-admin__invitation')].map((li) =>
      li.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toContain('Zoé');
    expect(items[0]).toContain('Expire dans 3 jours');
  });

  it('dit quand rien n’est en attente', async () => {
    liste = [];
    const { el } = await demarrer();
    expect(texte(el)).toContain('Aucune invitation en attente.');
  });

  it('ne crée rien sans nom', async () => {
    const { el } = await demarrer();
    saisir(el, '   ');
    const [creer] = boutons(el, 'Créer le lien');
    expect(creer.disabled).toBe(true);
  });

  it('crée une invitation, montre le lien, et la copie', async () => {
    const { el, rafraichir } = await demarrer();
    saisir(el, '  Léo ');
    await rafraichir();
    boutons(el, 'Créer le lien')[0].click();
    await rafraichir();

    expect(service['creerInvitationCollection']).toHaveBeenCalledWith(
      'Léo',
      papa,
      expect.any(Date),
    );
    expect(texte(el)).toContain('Lien pour « Léo » prêt à envoyer');
    const champLien = el.querySelector<HTMLInputElement>('input[readonly]')!;
    expect(champLien.value).toBe(lien(J2));
    expect(el.querySelector<HTMLInputElement>('input[name="nom"]')!.value).toBe('');
    expect(el.querySelectorAll('.l-admin__invitation')).toHaveLength(2);

    boutons(el, 'Copier le lien')[0].click();
    await rafraichir();
    expect(writeText).toHaveBeenCalledWith(lien(J2));
    expect(texte(el)).toContain('Copié !');
  });

  it("propose « Partager » quand le système sait partager", async () => {
    share = vi.fn(async () => undefined);
    const { el, rafraichir } = await demarrer();
    saisir(el, 'Léo');
    await rafraichir();
    boutons(el, 'Créer le lien')[0].click();
    await rafraichir();
    boutons(el, 'Partager')[0].click();
    await rafraichir();
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Invitation Mathidex', url: lien(J2) }),
    );
  });

  it('sans partage du système : pas de bouton « Partager »', async () => {
    const { el, rafraichir } = await demarrer();
    saisir(el, 'Léo');
    await rafraichir();
    boutons(el, 'Créer le lien')[0].click();
    await rafraichir();
    expect(boutons(el, 'Partager')).toHaveLength(0);
  });

  it('affiche le refus de création', async () => {
    service['creerInvitationCollection'].mockRejectedValue({ code: 'permission-denied' });
    const { el, rafraichir } = await demarrer();
    saisir(el, 'Léo');
    await rafraichir();
    boutons(el, 'Créer le lien')[0].click();
    await rafraichir();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain("n'est pas super-admin");
  });

  it('affiche le message d’une invitation invalide', async () => {
    service['creerInvitationCollection'].mockRejectedValue(
      new InvitationRefusee('invalide', 'Nom trop long.'),
    );
    const { el, rafraichir } = await demarrer();
    saisir(el, 'Léo');
    await rafraichir();
    boutons(el, 'Créer le lien')[0].click();
    await rafraichir();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Nom trop long.');
  });

  it('révoque après confirmation, « Garder » annule', async () => {
    const { el, rafraichir } = await demarrer();
    boutons(el, 'Révoquer…')[0].click();
    await rafraichir();
    boutons(el, 'Garder')[0].click();
    await rafraichir();
    expect(service['revoquer']).not.toHaveBeenCalled();

    boutons(el, 'Révoquer…')[0].click();
    await rafraichir();
    expect(texte(el)).toContain('Le lien ne marchera plus.');
    boutons(el, 'Révoquer').find((b) => !b.textContent?.includes('…'))!.click();
    await rafraichir();
    expect(service['revoquer']).toHaveBeenCalledWith(J1);
    expect(texte(el)).toContain('Aucune invitation en attente.');
  });

  it('erreur de chargement : message et « Réessayer »', async () => {
    service['mesInvitations'].mockRejectedValueOnce({ code: 'unavailable' });
    const { el, rafraichir } = await demarrer();
    expect(texte(el)).toContain("Pas d'Internet");
    boutons(el, 'Réessayer')[0].click();
    await rafraichir();
    expect(el.querySelectorAll('.l-admin__invitation')).toHaveLength(1);
  });
});
