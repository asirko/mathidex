import {
  DUREE_INVITATION_MS,
  Invitation,
  InvitationRefusee,
  MARGE_HORLOGE_MS,
  Utilisateur,
  cleEmail,
  encoderBase64Url,
  estJeton,
  etatInvitation,
  expirationInvitation,
  genererIdCollection,
  genererJeton,
  invitationsEnAttente,
  lienInvitation,
  messageRefus,
  nomAffiche,
  preparerAcceptation,
  preparerInvitationCollection,
  preparerInvitationMembre,
  trierInvitations,
  versDate,
  versInvitation,
} from './invitations.models';

const maintenant = new Date('2026-12-23T10:00:00Z');
const JOUR = 24 * 60 * 60 * 1000;
const JETON = 'a'.repeat(43);

/** Octets fixes : 0, 1, 2… (modulo 256). */
const aleatoireSuite = (n: number) => Uint8Array.from({ length: n }, (_, i) => i % 256);

const papa: Utilisateur = { uid: 'papa', email: 'papa@example.com', displayName: 'Papa' };
const mamie: Utilisateur = { uid: 'mamie', email: 'Mamie@Example.com', displayName: 'Mamie' };

function invitation(champs: Partial<Invitation> = {}): Invitation {
  return {
    jeton: JETON,
    kind: 'member',
    collectionId: 'mathis',
    collectionName: 'Mathis',
    role: 'viewer',
    createdBy: 'papa',
    createdByName: 'Papa',
    createdAt: maintenant,
    expiresAt: new Date(maintenant.getTime() + 7 * JOUR),
    usedBy: null,
    usedAt: null,
    ...champs,
  };
}

describe('jeton et lien', () => {
  it('encode en base64url sans remplissage', () => {
    expect(encoderBase64Url(new Uint8Array([]))).toBe('');
    expect(encoderBase64Url(new Uint8Array([0xfb, 0xff]))).toBe('-_8');
    expect(encoderBase64Url(new TextEncoder().encode('Mathis'))).toBe('TWF0aGlz');
  });

  it('génère un jeton de 32 octets : 43 caractères base64url', () => {
    const jeton = genererJeton(aleatoireSuite);
    expect(jeton).toHaveLength(43);
    expect(estJeton(jeton)).toBe(true);
    expect(jeton).toBe(encoderBase64Url(aleatoireSuite(32)));
  });

  it("tire le jeton au hasard avec l'aléa du navigateur", () => {
    const a = genererJeton();
    const b = genererJeton();
    expect(estJeton(a)).toBe(true);
    expect(a).not.toBe(b);
  });

  it('refuse un aléa trop court', () => {
    expect(() => genererJeton(() => new Uint8Array(16))).toThrow();
  });

  it('reconnaît un jeton, et seulement lui', () => {
    expect(estJeton(JETON)).toBe(true);
    expect(estJeton('a'.repeat(42))).toBe(false);
    expect(estJeton('a'.repeat(44))).toBe(false);
    expect(estJeton('a'.repeat(42) + '/')).toBe(false);
    expect(estJeton('a'.repeat(42) + '=')).toBe(false);
    expect(estJeton(undefined)).toBe(false);
  });

  it('génère un id de collection alphanumérique de 20 caractères, sans biais', () => {
    expect(genererIdCollection()).toMatch(/^[A-Za-z0-9]{20}$/);
    // Les octets ≥ 248 sont rejetés : seuls 0 et 1 restent ici.
    const id = genererIdCollection((n) =>
      Uint8Array.from({ length: n }, (_, i) => (i % 2 ? 250 : 1)),
    );
    expect(id).toBe('B'.repeat(20));
  });

  it("construit le lien sous /invitation/, avec ou sans barre finale à l'origine", () => {
    expect(lienInvitation('https://mathidex.fr', JETON)).toBe(
      `https://mathidex.fr/invitation/${JETON}`,
    );
    expect(lienInvitation('http://localhost:4200/', JETON)).toBe(
      `http://localhost:4200/invitation/${JETON}`,
    );
  });

  it('refuse de construire un lien avec un jeton mal formé', () => {
    expect(() => lienInvitation('https://mathidex.fr', '../admin')).toThrow(InvitationRefusee);
  });
});

describe('lecture et validité', () => {
  it('convertit un Timestamp ou une Date, rien d’autre', () => {
    expect(versDate(maintenant)).toBe(maintenant);
    expect(versDate({ toDate: () => maintenant })).toBe(maintenant);
    expect(versDate(new Date('invalide'))).toBeNull();
    expect(versDate(null)).toBeNull();
    expect(versDate('2026-12-23')).toBeNull();
  });

  it('convertit un document Firestore', () => {
    const ts = (d: Date) => ({ toDate: () => d });
    const donnees = {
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
    };
    expect(versInvitation(JETON, donnees)).toEqual(invitation());
    expect(versInvitation(JETON, { ...donnees, createdAt: null })?.createdAt).toBeNull();
  });

  it('rejette un document mal formé ou incohérent', () => {
    const ok = {
      kind: 'collection',
      collectionId: 'c',
      collectionName: 'Léa',
      role: 'owner',
      createdBy: 'admin',
      createdByName: 'Admin',
      expiresAt: maintenant,
      usedBy: null,
    };
    expect(versInvitation(JETON, ok)).not.toBeNull();
    expect(versInvitation(JETON, null)).toBeNull();
    expect(versInvitation(JETON, { ...ok, role: 'editor' })).toBeNull();
    expect(versInvitation(JETON, { ...ok, kind: 'member' })).toBeNull();
    expect(versInvitation(JETON, { ...ok, kind: 'autre' })).toBeNull();
    expect(versInvitation(JETON, { ...ok, collectionId: '' })).toBeNull();
    expect(versInvitation(JETON, { ...ok, expiresAt: 'demain' })).toBeNull();
    expect(versInvitation(JETON, { ...ok, usedBy: 42 })).toBeNull();
    expect(versInvitation(JETON, { ...ok, usedBy: undefined })).toBeNull();
  });

  it('est valide jusqu’à son expiration, exclue', () => {
    const inv = invitation({ expiresAt: new Date(maintenant.getTime() + 1) });
    expect(etatInvitation(inv, maintenant)).toBe('valide');
    expect(etatInvitation(inv, new Date(maintenant.getTime() + 1))).toBe('expiree');
  });

  it('a déjà servi dès que usedBy est renseigné, même expirée', () => {
    const inv = invitation({ usedBy: 'mamie', expiresAt: new Date(0) });
    expect(etatInvitation(inv, maintenant)).toBe('utilisee');
  });

  it('garde les invitations en attente et trie les plus récentes d’abord', () => {
    const vieille = invitation({ jeton: 'v'.repeat(43), createdAt: new Date(0) });
    const utilisee = invitation({ jeton: 'u'.repeat(43), usedBy: 'mamie' });
    const enCours = invitation({ jeton: 'e'.repeat(43), createdAt: null });
    const expiree = invitation({ jeton: 'x'.repeat(43), expiresAt: maintenant });
    const liste = [vieille, utilisee, enCours, expiree];
    expect(invitationsEnAttente(liste, maintenant)).toEqual([vieille, enCours]);
    expect(trierInvitations(liste).map((i) => i.jeton[0])).toEqual(['e', 'u', 'x', 'v']);
  });

  it('a un message français pour chaque refus', () => {
    expect(messageRefus('expiree')).toContain('expiré');
    expect(messageRefus('utilisee')).toContain('déjà servi');
    expect(messageRefus('dejaMembre')).toContain('déjà partie');
    expect(new InvitationRefusee('introuvable').message).toBe(messageRefus('introuvable'));
  });
});

describe('création', () => {
  it('expire 7 jours après, moins la marge d’horloge', () => {
    const expiration = expirationInvitation(maintenant).getTime() - maintenant.getTime();
    expect(expiration).toBe(DUREE_INVITATION_MS - MARGE_HORLOGE_MS);
    expect(expiration).toBeLessThan(7 * JOUR);
    expect(expiration).toBeGreaterThan(7 * JOUR - 60 * 60 * 1000);
  });

  it('prépare une invitation « nouvelle collection » en owner', () => {
    expect(preparerInvitationCollection('  Léa ', 'idCollection', papa, maintenant)).toEqual({
      kind: 'collection',
      collectionId: 'idCollection',
      collectionName: 'Léa',
      role: 'owner',
      createdBy: 'papa',
      createdByName: 'Papa',
      expiresAt: expirationInvitation(maintenant),
      usedBy: null,
      usedAt: null,
    });
  });

  it('refuse un nom de collection vide ou trop long', () => {
    expect(() => preparerInvitationCollection('  ', 'c', papa, maintenant)).toThrow(
      InvitationRefusee,
    );
    expect(() => preparerInvitationCollection('x'.repeat(101), 'c', papa, maintenant)).toThrow(
      InvitationRefusee,
    );
    expect(() =>
      preparerInvitationCollection('x'.repeat(100), 'c', papa, maintenant),
    ).not.toThrow();
  });

  it('prépare une invitation de membre avec le nom exact de la collection', () => {
    const donnees = preparerInvitationMembre(
      { id: 'mathis', name: 'Mathis ' },
      'editor',
      papa,
      maintenant,
    );
    expect(donnees).toMatchObject({
      kind: 'member',
      collectionId: 'mathis',
      collectionName: 'Mathis ',
      role: 'editor',
      createdBy: 'papa',
    });
  });

  it('n’invite jamais en owner', () => {
    expect(() =>
      preparerInvitationMembre({ id: 'm', name: 'M' }, 'owner' as 'editor', papa, maintenant),
    ).toThrow(InvitationRefusee);
  });

  it('nomme l’utilisateur par son nom Google, sinon son e-mail, en 100 unités UTF-16 au plus', () => {
    expect(nomAffiche({ displayName: '  Mamie ', email: 'm@example.com' })).toBe('Mamie');
    expect(nomAffiche({ displayName: ' ', email: 'mamie.dupont@example.com' })).toBe(
      'mamie.dupont',
    );
    expect(nomAffiche({ displayName: null, email: null })).toBe('Sans nom');
    expect(nomAffiche({ displayName: '😀'.repeat(150), email: null })).toBe('😀'.repeat(50));
    expect(nomAffiche({ displayName: 'a' + '😀'.repeat(60), email: null })).toBe(
      'a' + '😀'.repeat(49),
    );
  });

  it('met l’e-mail en minuscules pour allowedUsers', () => {
    expect(cleEmail('Mamie@Example.COM')).toBe('mamie@example.com');
  });
});

describe('acceptation', () => {
  it('rejoint une collection avec le rôle de l’invitation', () => {
    expect(preparerAcceptation(invitation({ role: 'editor' }), mamie, maintenant)).toEqual({
      jeton: JETON,
      uid: 'mamie',
      cleEmail: 'mamie@example.com',
      collection: {
        action: 'rejoindre',
        id: 'mathis',
        uid: 'mamie',
        role: 'editor',
        nom: 'Mamie',
        jeton: JETON,
      },
    });
  });

  it('crée la collection, l’invité en owner', () => {
    const inv = invitation({
      kind: 'collection',
      collectionId: 'nouvelle',
      collectionName: 'Léa',
      role: 'owner',
    });
    expect(preparerAcceptation(inv, mamie, maintenant).collection).toEqual({
      action: 'creer',
      id: 'nouvelle',
      donnees: {
        name: 'Léa',
        members: { mamie: 'owner' },
        memberNames: { mamie: 'Mamie' },
        lastInvitation: JETON,
      },
    });
  });

  it('refuse une invitation expirée, déjà utilisée, ou un compte sans e-mail', () => {
    const raison = (inv: Invitation, u: Utilisateur = mamie) => {
      try {
        preparerAcceptation(inv, u, maintenant);
        return null;
      } catch (e) {
        return (e as InvitationRefusee).raison;
      }
    };
    expect(raison(invitation({ expiresAt: maintenant }))).toBe('expiree');
    expect(raison(invitation({ usedBy: 'autre' }))).toBe('utilisee');
    expect(raison(invitation(), { ...mamie, email: null })).toBe('invalide');
  });
});
