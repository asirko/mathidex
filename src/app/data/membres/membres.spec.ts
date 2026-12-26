import { TestBed } from '@angular/core/testing';

import { Invitation } from '../invitations/invitations.models';
import {
  Membre,
  NOM_INCONNU,
  invitationsMembresEnAttente,
  peutChangerRole,
  peutRecevoirPropriete,
  peutRetirer,
  versMembres,
} from './membres.models';
import { MEMBRES_FIRESTORE, MembresService } from './membres.service';

const maintenant = new Date('2026-12-24T10:00:00Z');
const JOUR = 24 * 60 * 60 * 1000;

function invitation(champs: Partial<Invitation> = {}): Invitation {
  return {
    jeton: 'a'.repeat(43),
    kind: 'member',
    collectionId: 'mathis',
    collectionName: 'Mathis',
    role: 'viewer',
    createdBy: 'papa',
    createdByName: 'Papa',
    createdAt: maintenant,
    expiresAt: new Date(maintenant.getTime() + 3 * JOUR),
    usedBy: null,
    usedAt: null,
    ...champs,
  };
}

describe('versMembres', () => {
  it('trie owner, éditeurs puis lecteurs, par nom à la française', () => {
    const membres = versMembres(
      {
        members: { z: 'viewer', papa: 'owner', e: 'editor', a: 'viewer', b: 'editor' },
        memberNames: { z: 'Zoé', papa: 'Papa', e: 'Émile', a: 'Élodie', b: 'Bruno' },
      },
      'papa',
    );
    expect(membres.map((m) => [m.nom, m.role])).toEqual([
      ['Papa', 'owner'],
      ['Bruno', 'editor'],
      ['Émile', 'editor'],
      ['Élodie', 'viewer'],
      ['Zoé', 'viewer'],
    ]);
    expect(membres.filter((m) => m.moi).map((m) => m.uid)).toEqual(['papa']);
  });

  it('donne « Sans nom » sans memberNames ou avec un nom vide', () => {
    expect(versMembres({ members: { a: 'editor' } }, 'x')[0].nom).toBe(NOM_INCONNU);
    expect(versMembres({ members: { a: 'editor' }, memberNames: { a: '  ' } }, 'x')[0].nom).toBe(
      NOM_INCONNU,
    );
    expect(versMembres({ members: { a: 'editor' }, memberNames: 'x' }, 'x')[0].nom).toBe(
      NOM_INCONNU,
    );
  });

  it('ignore les rôles inconnus et les documents mal formés', () => {
    expect(versMembres({ members: { a: 'admin', b: 3, c: 'viewer' } }, 'x').map((m) => m.uid)).toEqual(
      ['c'],
    );
    expect(versMembres(null, 'x')).toEqual([]);
    expect(versMembres({ members: 'owner' }, 'x')).toEqual([]);
    expect(versMembres({}, 'x')).toEqual([]);
  });
});

describe('peutRetirer', () => {
  const membre = (champs: Partial<Membre>): Membre => ({
    uid: 'u',
    nom: 'N',
    role: 'editor',
    moi: false,
    ...champs,
  });

  it('retire un éditeur ou un lecteur, jamais soi-même ni un owner', () => {
    expect(peutRetirer(membre({ role: 'editor' }))).toBe(true);
    expect(peutRetirer(membre({ role: 'viewer' }))).toBe(true);
    expect(peutRetirer(membre({ role: 'owner', moi: true }))).toBe(false);
    expect(peutRetirer(membre({ role: 'owner' }))).toBe(false);
    expect(peutRetirer(membre({ role: 'editor', moi: true }))).toBe(false);
  });
});

describe('peutChangerRole', () => {
  const membre = (champs: Partial<Membre>): Membre => ({
    uid: 'u',
    nom: 'N',
    role: 'editor',
    moi: false,
    ...champs,
  });

  it('change un éditeur ou un lecteur, jamais soi-même ni un owner', () => {
    expect(peutChangerRole(membre({ role: 'editor' }))).toBe(true);
    expect(peutChangerRole(membre({ role: 'viewer' }))).toBe(true);
    expect(peutChangerRole(membre({ role: 'owner', moi: true }))).toBe(false);
    expect(peutChangerRole(membre({ role: 'owner' }))).toBe(false);
    expect(peutChangerRole(membre({ role: 'viewer', moi: true }))).toBe(false);
  });
});

describe('peutRecevoirPropriete', () => {
  const membre = (champs: Partial<Membre>): Membre => ({
    uid: 'u',
    nom: 'N',
    role: 'editor',
    moi: false,
    ...champs,
  });

  it('un éditeur ou un lecteur peut recevoir la collection, ni soi ni un owner', () => {
    expect(peutRecevoirPropriete(membre({ role: 'editor' }))).toBe(true);
    expect(peutRecevoirPropriete(membre({ role: 'viewer' }))).toBe(true);
    expect(peutRecevoirPropriete(membre({ role: 'owner' }))).toBe(false);
    expect(peutRecevoirPropriete(membre({ role: 'owner', moi: true }))).toBe(false);
  });
});

describe('invitationsMembresEnAttente', () => {
  it('garde les invitations « member » valides de cette collection', () => {
    const valide = invitation({ jeton: 'v'.repeat(43) });
    const liste = [
      valide,
      invitation({ usedBy: 'mamie' }),
      invitation({ expiresAt: new Date(maintenant.getTime() - 1) }),
      invitation({ collectionId: 'autre' }),
      invitation({ kind: 'collection', role: 'owner' }),
    ];
    expect(invitationsMembresEnAttente(liste, 'mathis', maintenant)).toEqual([valide]);
  });
});

describe('MembresService', () => {
  it('lit la collection, retire un membre, change un rôle et transfère', async () => {
    const firestore = {
      lireCollection: vi.fn(async () => ({
        members: { papa: 'owner', mamie: 'viewer' },
        memberNames: { papa: 'Papa', mamie: 'Mamie' },
      })),
      retirer: vi.fn(async () => undefined),
      changerRole: vi.fn(async () => undefined),
      transferer: vi.fn(async () => undefined),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: MEMBRES_FIRESTORE, useValue: firestore }],
    });
    const service = TestBed.inject(MembresService);

    expect((await service.membres('mathis', 'papa')).map((m) => m.nom)).toEqual(['Papa', 'Mamie']);
    expect(firestore.lireCollection).toHaveBeenCalledWith('mathis');

    await service.retirer('mathis', 'mamie');
    expect(firestore.retirer).toHaveBeenCalledWith('mathis', 'mamie');

    await service.changerRole('mathis', 'mamie', 'editor');
    expect(firestore.changerRole).toHaveBeenCalledWith('mathis', 'mamie', 'editor');

    await service.transferer('mathis', 'papa', 'mamie');
    expect(firestore.transferer).toHaveBeenCalledWith('mathis', 'papa', 'mamie');
  });

  it('donne une liste vide pour une collection absente', async () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: MEMBRES_FIRESTORE,
          useValue: {
            lireCollection: async () => null,
            retirer: async () => undefined,
            changerRole: async () => undefined,
            transferer: async () => undefined,
          },
        },
      ],
    });
    expect(await TestBed.inject(MembresService).membres('x', 'papa')).toEqual([]);
  });
});
