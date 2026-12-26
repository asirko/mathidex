import { TestBed } from '@angular/core/testing';

import {
  ALEATOIRE,
  INVITATIONS_FIRESTORE,
  InvitationService,
  InvitationsFirestore,
  ORIGINE_APP,
} from './invitation.service';
import {
  InvitationRefusee,
  RaisonRefus,
  Utilisateur,
  encoderBase64Url,
  expirationInvitation,
} from './invitations.models';

const maintenant = new Date('2026-12-23T10:00:00Z');
const JOUR = 24 * 60 * 60 * 1000;
const JETON = 'j'.repeat(43);
const ts = (d: Date) => ({ toDate: () => d });

/** Octets fixes : 0, 1, 2… ; le jeton et l'id de collection sont donc prévisibles. */
const aleatoire = (n: number) => Uint8Array.from({ length: n }, (_, i) => i % 256);
const JETON_PREVU = encoderBase64Url(aleatoire(32));

const papa: Utilisateur = { uid: 'papa', email: 'papa@example.com', displayName: 'Papa' };
const mamie: Utilisateur = { uid: 'mamie', email: 'Mamie@Example.com', displayName: 'Mamie' };

function document(champs: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: 'member',
    collectionId: 'mathis',
    collectionName: 'Mathis',
    role: 'viewer',
    createdBy: 'papa',
    createdByName: 'Papa',
    createdAt: ts(maintenant),
    expiresAt: ts(new Date(maintenant.getTime() + 7 * JOUR)),
    usedBy: null,
    usedAt: null,
    ...champs,
  };
}

function faux(surcharges: Partial<InvitationsFirestore> = {}) {
  const firestore = {
    creer: vi.fn(async () => undefined),
    lire: vi.fn(async (): Promise<unknown> => document()),
    listerCreeesPar: vi.fn(async () => []),
    accepter: vi.fn(async () => undefined),
    supprimer: vi.fn(async () => undefined),
    estMembre: vi.fn(async () => false),
    ...surcharges,
  } satisfies InvitationsFirestore;
  TestBed.configureTestingModule({
    providers: [
      { provide: INVITATIONS_FIRESTORE, useValue: firestore },
      { provide: ORIGINE_APP, useValue: 'https://mathidex.fr' },
      { provide: ALEATOIRE, useValue: aleatoire },
    ],
  });
  return { firestore, service: TestBed.inject(InvitationService) };
}

async function raison(promesse: Promise<unknown>): Promise<RaisonRefus> {
  const erreur = await promesse.then(
    () => null,
    (e: unknown) => e,
  );
  expect(erreur).toBeInstanceOf(InvitationRefusee);
  return (erreur as InvitationRefusee).raison;
}

describe('InvitationService : création', () => {
  it('crée une invitation « nouvelle collection » et renvoie le lien', async () => {
    const { firestore, service } = faux();

    const creee = await service.creerInvitationCollection('Léa', papa, maintenant);

    expect(creee.jeton).toBe(JETON_PREVU);
    expect(creee.lien).toBe(`https://mathidex.fr/invitation/${JETON_PREVU}`);
    expect(creee.collectionId).toMatch(/^[A-Za-z0-9]{20}$/);
    expect(firestore.creer).toHaveBeenCalledWith(JETON_PREVU, {
      kind: 'collection',
      collectionId: creee.collectionId,
      collectionName: 'Léa',
      role: 'owner',
      createdBy: 'papa',
      createdByName: 'Papa',
      expiresAt: expirationInvitation(maintenant),
      usedBy: null,
      usedAt: null,
    });
  });

  it('invite un membre dans sa collection', async () => {
    const { firestore, service } = faux();

    const creee = await service.inviterMembre(
      { id: 'mathis', name: 'Mathis' },
      'viewer',
      papa,
      maintenant,
    );

    expect(creee.collectionId).toBe('mathis');
    expect(firestore.creer).toHaveBeenCalledWith(
      JETON_PREVU,
      expect.objectContaining({ kind: 'member', collectionId: 'mathis', role: 'viewer' }),
    );
  });

  it('crée la collection du super-admin et l’accepte aussitôt (E4-13)', async () => {
    let stockee: Record<string, unknown> | null = null;
    const { firestore, service } = faux({
      creer: vi.fn(async (_jeton: string, donnees: object) => {
        stockee = { ...donnees, createdAt: ts(maintenant) };
      }),
      lire: vi.fn(async (): Promise<unknown> => stockee),
    });

    const rejointe = await service.creerCollectionPourMoi('Ma collection', papa, maintenant);

    expect(rejointe).toEqual({
      collectionId: expect.stringMatching(/^[A-Za-z0-9]{20}$/),
      collectionName: 'Ma collection',
      role: 'owner',
    });
    expect(firestore.lire).toHaveBeenCalledWith(JETON_PREVU);
    expect(firestore.accepter).toHaveBeenCalledWith(
      expect.objectContaining({
        jeton: JETON_PREVU,
        uid: 'papa',
        collection: expect.objectContaining({ action: 'creer', id: rejointe.collectionId }),
      }),
    );
  });

  it("n'écrit rien pour un nom de collection vide", async () => {
    const { firestore, service } = faux();
    expect(await raison(service.creerInvitationCollection(' ', papa))).toBe('invalide');
    expect(firestore.creer).not.toHaveBeenCalled();
  });
});

describe('InvitationService : lecture', () => {
  it('lit une invitation par son jeton', async () => {
    const { firestore, service } = faux();
    const invitation = await service.lire(JETON);
    expect(firestore.lire).toHaveBeenCalledWith(JETON);
    expect(invitation).toMatchObject({ jeton: JETON, kind: 'member', collectionName: 'Mathis' });
  });

  it('renvoie null pour un jeton mal formé, sans requête, ou un document absent', async () => {
    const { firestore, service } = faux({ lire: vi.fn(async () => null) });
    expect(await service.lire('court')).toBeNull();
    expect(firestore.lire).not.toHaveBeenCalled();
    expect(await service.lire(JETON)).toBeNull();
  });

  it("examine l'invitation pour l'invité", async () => {
    expect((await faux().service.examiner(JETON, mamie, maintenant)).statut).toBe('valide');

    TestBed.resetTestingModule();
    const { service } = faux({ estMembre: vi.fn(async () => true) });
    expect((await service.examiner(JETON, mamie, maintenant)).statut).toBe('dejaMembre');

    TestBed.resetTestingModule();
    const usee = faux({ lire: vi.fn(async () => document({ usedBy: 'autre' })) });
    expect((await usee.service.examiner(JETON, mamie, maintenant)).statut).toBe('utilisee');

    TestBed.resetTestingModule();
    const absente = faux({ lire: vi.fn(async () => null) });
    expect(await absente.service.examiner(JETON, mamie)).toEqual({ statut: 'introuvable' });
  });

  it('liste ses invitations, les plus récentes d’abord, sans les documents illisibles', async () => {
    const { firestore, service } = faux({
      listerCreeesPar: vi.fn(async () => [
        { id: 'a'.repeat(43), donnees: document({ createdAt: ts(new Date(0)) }) },
        { id: 'b'.repeat(43), donnees: { cassee: true } },
        { id: 'c'.repeat(43), donnees: document() },
      ]),
    });
    const invitations = await service.mesInvitations('papa');
    expect(firestore.listerCreeesPar).toHaveBeenCalledWith('papa');
    expect(invitations.map((i) => i.jeton[0])).toEqual(['c', 'a']);
  });
});

describe('InvitationService : acceptation', () => {
  it('accepte en un seul lot et renvoie la collection rejointe', async () => {
    const { firestore, service } = faux();

    const rejointe = await service.accepter(JETON, mamie, maintenant);

    expect(rejointe).toEqual({ collectionId: 'mathis', collectionName: 'Mathis', role: 'viewer' });
    expect(firestore.estMembre).toHaveBeenCalledWith('mathis', 'mamie');
    expect(firestore.accepter).toHaveBeenCalledTimes(1);
    expect(firestore.accepter).toHaveBeenCalledWith({
      jeton: JETON,
      uid: 'mamie',
      cleEmail: 'mamie@example.com',
      collection: {
        action: 'rejoindre',
        id: 'mathis',
        uid: 'mamie',
        role: 'viewer',
        nom: 'Mamie',
        jeton: JETON,
      },
    });
  });

  it("ne consomme pas l'invitation de quelqu'un qui est déjà membre", async () => {
    const { firestore, service } = faux({ estMembre: vi.fn(async () => true) });
    expect(await raison(service.accepter(JETON, mamie, maintenant))).toBe('dejaMembre');
    expect(firestore.accepter).not.toHaveBeenCalled();
  });

  it("refuse avant d'écrire une invitation expirée, utilisée ou introuvable", async () => {
    const cas: [unknown, RaisonRefus][] = [
      [document({ expiresAt: ts(maintenant) }), 'expiree'],
      [document({ usedBy: 'autre', usedAt: ts(maintenant) }), 'utilisee'],
      [null, 'introuvable'],
    ];
    for (const [donnees, attendue] of cas) {
      TestBed.resetTestingModule();
      const { firestore, service } = faux({ lire: vi.fn(async () => donnees) });
      expect(await raison(service.accepter(JETON, mamie, maintenant))).toBe(attendue);
      expect(firestore.accepter).not.toHaveBeenCalled();
    }
  });

  it("explique un refus des règles quand l'invitation a servi entre-temps", async () => {
    const lire = vi
      .fn<() => Promise<unknown>>()
      .mockResolvedValueOnce(document())
      .mockResolvedValueOnce(document({ usedBy: 'autre' }));
    const refus = { code: 'permission-denied' };
    const { service } = faux({ lire, accepter: vi.fn(() => Promise.reject(refus)) });
    expect(await raison(service.accepter(JETON, mamie, maintenant))).toBe('utilisee');
  });

  it('laisse remonter un refus inexpliqué ou une erreur réseau', async () => {
    const refus = { code: 'permission-denied' };
    const { service } = faux({ accepter: vi.fn(() => Promise.reject(refus)) });
    await expect(service.accepter(JETON, mamie, maintenant)).rejects.toBe(refus);

    TestBed.resetTestingModule();
    const reseau = { code: 'unavailable' };
    const hors = faux({ accepter: vi.fn(() => Promise.reject(reseau)) });
    await expect(hors.service.accepter(JETON, mamie, maintenant)).rejects.toBe(reseau);
    expect(hors.firestore.lire).toHaveBeenCalledTimes(1);
  });
});

describe('InvitationService : révocation', () => {
  it('supprime l’invitation', async () => {
    const { firestore, service } = faux();
    await service.revoquer(JETON);
    expect(firestore.supprimer).toHaveBeenCalledWith(JETON);
  });

  it('refuse un jeton mal formé', async () => {
    const { firestore, service } = faux();
    expect(await raison(service.revoquer('../collections/mathis'))).toBe('invalide');
    expect(firestore.supprimer).not.toHaveBeenCalled();
  });
});
