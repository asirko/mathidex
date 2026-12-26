import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AuthService } from '../../core/auth.service';
import { CollectionActiveService } from '../../core/collection-active.service';
import { InvitationService } from '../../data/invitations/invitation.service';
import { Invitation } from '../../data/invitations/invitations.models';
import { Membre } from '../../data/membres/membres.models';
import { MembresService } from '../../data/membres/membres.service';
import { MembresPage } from './membres.page';

const papa = { uid: 'papa', email: 'papa@example.com', displayName: 'Papa' };
const mathis = { id: 'mathis', name: 'Mathis', role: 'owner' as const };
const J1 = 'a'.repeat(43);
const J2 = 'b'.repeat(43);
const lien = (jeton: string) => `http://localhost/invitation/${jeton}`;

function invitation(jeton: string, champs: Partial<Invitation> = {}): Invitation {
  return {
    jeton,
    kind: 'member',
    collectionId: 'mathis',
    collectionName: 'Mathis',
    role: 'editor',
    createdBy: 'papa',
    createdByName: 'Papa',
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000 + 60_000),
    usedBy: null,
    usedAt: null,
    ...champs,
  };
}

@Component({ template: 'Collection' })
class CollectionFactice {}

describe('MembresPage', () => {
  let membres: Membre[];
  let liste: Invitation[];
  let membresService: Record<string, ReturnType<typeof vi.fn>>;
  let recharger: ReturnType<typeof vi.fn>;
  let invitations: Record<string, ReturnType<typeof vi.fn>>;
  let writeText: ReturnType<typeof vi.fn>;
  let share: ReturnType<typeof vi.fn> | undefined;

  async function demarrer() {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    Object.defineProperty(navigator, 'share', { value: share, configurable: true });
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { utilisateur: signal(papa) } },
        { provide: CollectionActiveService, useValue: { active: signal(mathis), recharger } },
        { provide: MembresService, useValue: membresService },
        { provide: InvitationService, useValue: invitations },
        provideRouter([
          { path: 'membres', component: MembresPage },
          { path: 'collection', component: CollectionFactice },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create('/membres');
    const el = harness.fixture.nativeElement as HTMLElement;
    const rafraichir = async () => {
      await new Promise((r) => setTimeout(r));
      harness.detectChanges();
      await harness.fixture.whenStable();
    };
    await rafraichir();
    return { el, rafraichir };
  }

  const texte = (el: Element) => el.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const section = (el: HTMLElement, titre: string) =>
    el.querySelector<HTMLElement>(`section[aria-labelledby="${titre}"]`)!;
  const lignes = (el: HTMLElement, titre: string) =>
    [...section(el, titre).querySelectorAll('.l-admin__invitation')].map(texte);
  const boutons = (el: Element, libelle: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].filter(
      (b) => texte(b) === libelle || texte(b).startsWith(libelle),
    );

  beforeEach(() => {
    TestBed.resetTestingModule();
    membres = [
      { uid: 'papa', nom: 'Papa', role: 'owner', moi: true },
      { uid: 'maman', nom: 'Maman', role: 'editor', moi: false },
      { uid: 'mamie', nom: 'Mamie', role: 'viewer', moi: false },
    ];
    liste = [
      invitation(J1),
      invitation('c'.repeat(43), { usedBy: 'x' }),
      invitation('d'.repeat(43), { collectionId: 'autre' }),
      invitation('e'.repeat(43), { kind: 'collection', role: 'owner' }),
    ];
    writeText = vi.fn(async () => undefined);
    share = undefined;
    membresService = {
      membres: vi.fn(async () => membres),
      retirer: vi.fn(async (_id: string, uid: string) => {
        membres = membres.filter((m) => m.uid !== uid);
      }),
      changerRole: vi.fn(async () => undefined),
      transferer: vi.fn(async () => undefined),
    };
    recharger = vi.fn(async () => undefined);
    invitations = {
      mesInvitations: vi.fn(async () => liste),
      inviterMembre: vi.fn(async () => {
        liste = [invitation(J2, { role: 'viewer' }), ...liste];
        return { jeton: J2, lien: lien(J2), collectionId: 'mathis' };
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

  it('liste les membres avec leur rôle ; pas de retrait pour soi', async () => {
    const { el } = await demarrer();
    expect(membresService['membres']).toHaveBeenCalledWith('mathis', 'papa');
    expect(texte(section(el, 'titre-membres'))).toContain('Membres de « Mathis »');
    const items = lignes(el, 'titre-membres');
    expect(items[0]).toBe('Papa (toi) · Propriétaire');
    expect(items[1]).toMatch(/^Maman Éditeur Lecteur/);
    expect(items[2]).toMatch(/^Mamie Éditeur Lecteur/);
    expect(boutons(section(el, 'titre-membres'), 'Retirer…')).toHaveLength(2);
    expect(rolesEnfonces(el)).toEqual({ Maman: 'Éditeur', Mamie: 'Lecteur' });
  });

  const rolesEnfonces = (el: HTMLElement) =>
    Object.fromEntries(
      [...section(el, 'titre-membres').querySelectorAll('[role="group"][aria-label^="Rôle de"]')].map(
        (g) => [
          g.getAttribute('aria-label')!.replace('Rôle de ', ''),
          texte(g.querySelector('[aria-pressed="true"]')!),
        ],
      ),
    );
  const groupeRole = (el: HTMLElement, nom: string) =>
    section(el, 'titre-membres').querySelector<HTMLElement>(`[aria-label="Rôle de ${nom}"]`)!;

  it('pas de choix de rôle pour soi ni pour le propriétaire', async () => {
    const { el } = await demarrer();
    expect(section(el, 'titre-membres').querySelector('[aria-label="Rôle de Papa"]')).toBeNull();
  });

  it('change le rôle d’un membre sur place, sans retrier la liste', async () => {
    const { el, rafraichir } = await demarrer();
    boutons(groupeRole(el, 'Mamie'), 'Éditeur')[0].click();
    await rafraichir();
    expect(membresService['changerRole']).toHaveBeenCalledWith('mathis', 'mamie', 'editor');
    expect(rolesEnfonces(el)).toEqual({ Maman: 'Éditeur', Mamie: 'Éditeur' });
    expect(lignes(el, 'titre-membres').map((l) => l.split(' ')[0])).toEqual([
      'Papa',
      'Maman',
      'Mamie',
    ]);

    boutons(groupeRole(el, 'Maman'), 'Lecteur')[0].click();
    await rafraichir();
    expect(membresService['changerRole']).toHaveBeenLastCalledWith('mathis', 'maman', 'viewer');
    expect(rolesEnfonces(el)).toEqual({ Maman: 'Lecteur', Mamie: 'Éditeur' });
  });

  it('ne réécrit pas le rôle déjà choisi', async () => {
    const { el, rafraichir } = await demarrer();
    boutons(groupeRole(el, 'Maman'), 'Éditeur')[0].click();
    await rafraichir();
    expect(membresService['changerRole']).not.toHaveBeenCalled();
  });

  it('affiche le refus d’un changement de rôle et garde l’ancien', async () => {
    membresService['changerRole'].mockRejectedValue({ code: 'permission-denied' });
    const { el, rafraichir } = await demarrer();
    boutons(groupeRole(el, 'Mamie'), 'Éditeur')[0].click();
    await rafraichir();
    expect(section(el, 'titre-membres').querySelector('[role="alert"]')?.textContent).toContain(
      "tu n'es pas propriétaire",
    );
    expect(rolesEnfonces(el)).toEqual({ Maman: 'Éditeur', Mamie: 'Lecteur' });
  });

  it('retire un membre après confirmation, « Garder » annule', async () => {
    const { el, rafraichir } = await demarrer();
    const zone = () => section(el, 'titre-membres');
    boutons(zone(), 'Retirer…')[1].click();
    await rafraichir();
    expect(texte(zone())).toContain('Mamie ne verra plus la collection.');
    boutons(zone(), 'Garder')[0].click();
    await rafraichir();
    expect(membresService['retirer']).not.toHaveBeenCalled();

    boutons(zone(), 'Retirer…')[1].click();
    await rafraichir();
    boutons(zone(), 'Retirer').find((b) => !texte(b).includes('…'))!.click();
    await rafraichir();
    expect(membresService['retirer']).toHaveBeenCalledWith('mathis', 'mamie');
    expect(lignes(el, 'titre-membres')).toHaveLength(2);
  });

  it('affiche le refus d’un retrait', async () => {
    membresService['retirer'].mockRejectedValue({ code: 'permission-denied' });
    const { el, rafraichir } = await demarrer();
    const zone = section(el, 'titre-membres');
    boutons(zone, 'Retirer…')[0].click();
    await rafraichir();
    boutons(zone, 'Retirer').find((b) => !texte(b).includes('…'))!.click();
    await rafraichir();
    expect(zone.querySelector('[role="alert"]')?.textContent).toContain(
      "tu n'es pas propriétaire",
    );
  });

  it('propose de donner la collection à chaque autre membre, pas à soi', async () => {
    const { el } = await demarrer();
    const liens = boutons(section(el, 'titre-membres'), 'Donner la collection…');
    expect(liens.map((b) => b.getAttribute('aria-label'))).toEqual([
      'Donner la collection à Maman',
      'Donner la collection à Mamie',
    ]);
  });

  it('donne la collection après confirmation, puis revient à la collection', async () => {
    const { el, rafraichir } = await demarrer();
    const zone = () => section(el, 'titre-membres');
    boutons(zone(), 'Donner la collection…')[0].click();
    await rafraichir();
    expect(texte(zone())).toContain(
      'Maman deviendra propriétaire. Tu deviendras éditeur et ne pourras plus gérer les membres.',
    );
    boutons(zone(), 'Garder')[0].click();
    await rafraichir();
    expect(membresService['transferer']).not.toHaveBeenCalled();
    expect(texte(zone())).not.toContain('deviendra propriétaire');

    boutons(zone(), 'Donner la collection…')[0].click();
    await rafraichir();
    boutons(zone(), 'Donner').find((b) => texte(b) === 'Donner')!.click();
    await rafraichir();
    expect(membresService['transferer']).toHaveBeenCalledWith('mathis', 'papa', 'maman');
    expect(recharger).toHaveBeenCalled();
    expect(TestBed.inject(Router).url).toBe('/collection');
  });

  it('affiche le refus d’un transfert et reste sur la page', async () => {
    membresService['transferer'].mockRejectedValue({ code: 'permission-denied' });
    const { el, rafraichir } = await demarrer();
    const zone = section(el, 'titre-membres');
    boutons(zone, 'Donner la collection…')[1].click();
    await rafraichir();
    boutons(zone, 'Donner').find((b) => texte(b) === 'Donner')!.click();
    await rafraichir();
    expect(zone.querySelector('[role="alert"]')?.textContent).toContain("tu n'es pas propriétaire");
    expect(recharger).not.toHaveBeenCalled();
    expect(TestBed.inject(Router).url).toBe('/membres');
  });

  it('une seule confirmation à la fois : retrait et transfert s’excluent', async () => {
    const { el, rafraichir } = await demarrer();
    const zone = () => section(el, 'titre-membres');
    boutons(zone(), 'Retirer…')[0].click();
    await rafraichir();
    boutons(zone(), 'Donner la collection…')[0].click();
    await rafraichir();
    expect(texte(zone())).toContain('Mamie deviendra propriétaire');
    expect(texte(zone())).not.toContain('ne verra plus la collection');
  });

  it('liste seulement les invitations « member » en attente de cette collection', async () => {
    const { el } = await demarrer();
    expect(invitations['mesInvitations']).toHaveBeenCalledWith('papa');
    const items = lignes(el, 'titre-attente');
    expect(items).toHaveLength(1);
    expect(items[0]).toContain('Éditeur · Expire dans 3 jours');
  });

  it('invite en lecteur par défaut, en éditeur au choix, et copie le lien', async () => {
    const { el, rafraichir } = await demarrer();
    const zone = section(el, 'titre-inviter');
    const [editeur, lecteur] = [...zone.querySelectorAll<HTMLButtonElement>('button.choix')];
    expect(lecteur.getAttribute('aria-pressed')).toBe('true');
    editeur.click();
    await rafraichir();
    expect(editeur.getAttribute('aria-pressed')).toBe('true');

    boutons(zone, 'Créer le lien')[0].click();
    await rafraichir();
    expect(invitations['inviterMembre']).toHaveBeenCalledWith(
      { id: 'mathis', name: 'Mathis' },
      'editor',
      papa,
      expect.any(Date),
    );
    expect(texte(zone)).toContain("Lien d'invitation (Éditeur) prêt à envoyer");
    expect(zone.querySelector<HTMLInputElement>('input[readonly]')!.value).toBe(lien(J2));
    expect(lignes(el, 'titre-attente')).toHaveLength(2);

    boutons(zone, 'Copier le lien')[0].click();
    await rafraichir();
    expect(writeText).toHaveBeenCalledWith(lien(J2));
    expect(texte(zone)).toContain('Copié !');
  });

  it('partage le lien quand le système sait partager', async () => {
    share = vi.fn(async () => undefined);
    const { el, rafraichir } = await demarrer();
    const zone = section(el, 'titre-inviter');
    boutons(zone, 'Créer le lien')[0].click();
    await rafraichir();
    boutons(zone, 'Partager')[0].click();
    await rafraichir();
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({ url: lien(J2), text: expect.stringContaining('en lecteur') }),
    );
  });

  it('sans partage du système : pas de bouton « Partager »', async () => {
    const { el, rafraichir } = await demarrer();
    boutons(section(el, 'titre-inviter'), 'Créer le lien')[0].click();
    await rafraichir();
    expect(boutons(el, 'Partager')).toHaveLength(0);
  });

  it('affiche le refus de création', async () => {
    invitations['inviterMembre'].mockRejectedValue({ code: 'permission-denied' });
    const { el, rafraichir } = await demarrer();
    const zone = section(el, 'titre-inviter');
    boutons(zone, 'Créer le lien')[0].click();
    await rafraichir();
    expect(zone.querySelector('[role="alert"]')?.textContent).toContain(
      "tu n'es pas propriétaire",
    );
  });

  it('révoque une invitation après confirmation', async () => {
    const { el, rafraichir } = await demarrer();
    const zone = () => section(el, 'titre-attente');
    boutons(zone(), 'Révoquer…')[0].click();
    await rafraichir();
    expect(texte(zone())).toContain('Le lien ne marchera plus.');
    boutons(zone(), 'Révoquer').find((b) => !texte(b).includes('…'))!.click();
    await rafraichir();
    expect(invitations['revoquer']).toHaveBeenCalledWith(J1);
    expect(texte(zone())).toContain('Aucune invitation en attente.');
  });

  it('erreurs de chargement : message et « Réessayer »', async () => {
    membresService['membres'].mockRejectedValueOnce({ code: 'unavailable' });
    invitations['mesInvitations'].mockRejectedValueOnce({ code: 'unavailable' });
    const { el, rafraichir } = await demarrer();
    expect(texte(section(el, 'titre-membres'))).toContain("Pas d'Internet");
    expect(texte(section(el, 'titre-attente'))).toContain("Pas d'Internet");
    boutons(section(el, 'titre-membres'), 'Réessayer')[0].click();
    boutons(section(el, 'titre-attente'), 'Réessayer')[0].click();
    await rafraichir();
    expect(lignes(el, 'titre-membres')).toHaveLength(3);
    expect(lignes(el, 'titre-attente')).toHaveLength(1);
  });
});
