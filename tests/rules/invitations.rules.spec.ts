import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  DocumentData,
  Firestore,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

// Voir docs/adr/0024-invitations-par-lien.md
interface Personne {
  uid: string;
  email: string;
}

/** Super-admin (admins/{uid}), en liste blanche. */
const ADMIN: Personne = { uid: 'admin', email: 'admin@example.com' };
const OWNER: Personne = { uid: 'owner', email: 'owner@example.com' };
const EDITOR: Personne = { uid: 'editor', email: 'editor@example.com' };
const VIEWER: Personne = { uid: 'viewer', email: 'viewer@example.com' };
/** En liste blanche, membre d'aucune collection. */
const AUTORISE: Personne = { uid: 'autorise', email: 'autorise@example.com' };
/** Compte Google hors liste blanche (l'invité type), e-mail avec majuscules. */
const INVITE: Personne = { uid: 'invite', email: 'Invite@Example.com' };
const INVITE_EMAIL = 'invite@example.com';

const COLLECTION = 'mathis';
const NOUVELLE = 'nouvelle-collection';
const JOUR = 24 * 60 * 60 * 1000;

/** Jeton de 43 caractères base64url, distinct par libellé. */
function jeton(libelle: string): string {
  return (libelle + '_'.repeat(43)).slice(0, 43);
}

const J_MEMBRE = jeton('membre');
const J_VIEWER = jeton('viewer');
const J_COLLECTION = jeton('collection');
const J_EXPIREE = jeton('expiree');
const J_UTILISEE = jeton('utilisee');
const J_NOUVEAU = jeton('nouveau');

let env: RulesTestEnvironment;

function db(personne: Personne, emailVerifie = true): Firestore {
  return env
    .authenticatedContext(personne.uid, { email: personne.email, email_verified: emailVerifie })
    .firestore();
}

function dansJours(jours: number): Timestamp {
  return Timestamp.fromMillis(Date.now() + jours * JOUR);
}

/** Invitation telle qu'elle est stockée (création hors règles, pour les tests d'acceptation). */
function invitationStockee(champs: DocumentData = {}): DocumentData {
  return {
    kind: 'member',
    collectionId: COLLECTION,
    collectionName: 'Mathis',
    role: 'editor',
    createdBy: OWNER.uid,
    createdByName: 'Papa',
    createdAt: Timestamp.now(),
    expiresAt: dansJours(7),
    usedBy: null,
    usedAt: null,
    ...champs,
  };
}

/** Invitation telle que l'app la crée (createdAt = heure serveur). */
function nouvelleInvitation(par: Personne, champs: DocumentData = {}): DocumentData {
  return {
    kind: 'member',
    collectionId: COLLECTION,
    collectionName: 'Mathis',
    role: 'viewer',
    createdBy: par.uid,
    createdByName: 'Papa',
    createdAt: serverTimestamp(),
    expiresAt: dansJours(7),
    usedBy: null,
    usedAt: null,
    ...champs,
  };
}

interface Acceptation {
  /** Champs écrits dans l'invitation. */
  invitation?: DocumentData;
  /** Document allowedUsers écrit ; null pour l'omettre. */
  allowedUser?: DocumentData | null;
  /** Clé du document allowedUsers. */
  email?: string;
  /** Mise à jour de la collection (« member ») ; null pour l'omettre. */
  collection?: DocumentData | null;
  /** Collection visée, si différente de celle de l'invitation. */
  collectionId?: string;
}

/** Acceptation d'une invitation « member » en un seul lot, comme l'app la fera. */
function accepterMembre(
  personne: Personne,
  j: string,
  role: string,
  options: Acceptation = {},
  firestore = db(personne),
) {
  const batch = writeBatch(firestore);
  batch.update(doc(firestore, 'invitations', j), {
    usedBy: personne.uid,
    usedAt: serverTimestamp(),
    ...options.invitation,
  });
  if (options.allowedUser !== null) {
    batch.set(
      doc(firestore, 'allowedUsers', options.email ?? personne.email.toLowerCase()),
      options.allowedUser ?? { invitation: j },
    );
  }
  if (options.collection !== null) {
    batch.update(
      doc(firestore, 'collections', options.collectionId ?? COLLECTION),
      options.collection ?? {
        [`members.${personne.uid}`]: role,
        [`memberNames.${personne.uid}`]: 'Mamie',
        lastInvitation: j,
      },
    );
  }
  return batch.commit();
}

/** Acceptation d'une invitation « collection » : création de la collection en owner. */
function accepterCollection(
  personne: Personne,
  j: string,
  options: { collection?: DocumentData; collectionId?: string } = {},
  firestore = db(personne),
) {
  const batch = writeBatch(firestore);
  batch.update(doc(firestore, 'invitations', j), {
    usedBy: personne.uid,
    usedAt: serverTimestamp(),
  });
  batch.set(doc(firestore, 'allowedUsers', personne.email.toLowerCase()), { invitation: j });
  batch.set(
    doc(firestore, 'collections', options.collectionId ?? NOUVELLE),
    options.collection ?? {
      name: 'Léa',
      members: { [personne.uid]: 'owner' },
      memberNames: { [personne.uid]: 'Léa' },
      lastInvitation: j,
    },
  );
  return batch.commit();
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-mathidex-rules',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

afterAll(async () => {
  await env.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const fs = ctx.firestore();
    for (const p of [ADMIN, OWNER, EDITOR, VIEWER, AUTORISE]) {
      await setDoc(doc(fs, 'allowedUsers', p.email), {});
    }
    await setDoc(doc(fs, 'admins', ADMIN.uid), {});
    await setDoc(doc(fs, 'collections', COLLECTION), {
      name: 'Mathis',
      members: { [OWNER.uid]: 'owner', [EDITOR.uid]: 'editor', [VIEWER.uid]: 'viewer' },
      memberNames: { [OWNER.uid]: 'Papa', [EDITOR.uid]: 'Maman', [VIEWER.uid]: 'Papi' },
    });
    await setDoc(doc(fs, 'invitations', J_MEMBRE), invitationStockee());
    await setDoc(doc(fs, 'invitations', J_VIEWER), invitationStockee({ role: 'viewer' }));
    await setDoc(
      doc(fs, 'invitations', J_COLLECTION),
      invitationStockee({
        kind: 'collection',
        collectionId: NOUVELLE,
        collectionName: 'Léa',
        role: 'owner',
        createdBy: ADMIN.uid,
        createdByName: 'Admin',
      }),
    );
    await setDoc(
      doc(fs, 'invitations', J_EXPIREE),
      invitationStockee({
        createdAt: Timestamp.fromMillis(Date.now() - 8 * JOUR),
        expiresAt: dansJours(-1),
      }),
    );
    await setDoc(
      doc(fs, 'invitations', J_UTILISEE),
      invitationStockee({ usedBy: EDITOR.uid, usedAt: Timestamp.now() }),
    );
  });
});

describe('admins', () => {
  it('le super-admin lit son propre document', async () => {
    const snap = await assertSucceeds(getDoc(doc(db(ADMIN), 'admins', ADMIN.uid)));
    expect(snap.exists()).toBe(true);
  });

  it('un autre compte vérifie son statut (document absent) sans lire celui du super-admin', async () => {
    const snap = await assertSucceeds(getDoc(doc(db(OWNER), 'admins', OWNER.uid)));
    expect(snap.exists()).toBe(false);
    await assertFails(getDoc(doc(db(OWNER), 'admins', ADMIN.uid)));
  });

  it('personne ne liste ni n’écrit admins, pas même le super-admin', async () => {
    await assertFails(getDocs(collection(db(ADMIN), 'admins')));
    await assertFails(setDoc(doc(db(ADMIN), 'admins', ADMIN.uid), { x: 1 }));
    await assertFails(deleteDoc(doc(db(ADMIN), 'admins', ADMIN.uid)));
    await assertFails(setDoc(doc(db(OWNER), 'admins', OWNER.uid), {}));
  });

  it('un non connecté ne lit rien', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'admins', ADMIN.uid)));
  });
});

describe('invitations : création', () => {
  it('le owner invite dans sa collection en editor ou en viewer', async () => {
    const fs = db(OWNER);
    await assertSucceeds(
      setDoc(doc(fs, 'invitations', J_NOUVEAU), nouvelleInvitation(OWNER, { role: 'editor' })),
    );
    await assertSucceeds(
      setDoc(doc(fs, 'invitations', jeton('autre')), nouvelleInvitation(OWNER, { role: 'viewer' })),
    );
  });

  it('le owner n’invite pas en owner ni avec un rôle inconnu', async () => {
    const fs = db(OWNER);
    for (const role of ['owner', 'admin', null]) {
      await assertFails(
        setDoc(doc(fs, 'invitations', J_NOUVEAU), nouvelleInvitation(OWNER, { role })),
      );
    }
  });

  it('un editor ou un viewer n’invite pas', async () => {
    for (const p of [EDITOR, VIEWER]) {
      await assertFails(setDoc(doc(db(p), 'invitations', J_NOUVEAU), nouvelleInvitation(p)));
    }
  });

  it('on n’invite pas dans la collection d’un autre ni dans une collection inexistante', async () => {
    await assertFails(
      setDoc(doc(db(AUTORISE), 'invitations', J_NOUVEAU), nouvelleInvitation(AUTORISE)),
    );
    await assertFails(
      setDoc(
        doc(db(OWNER), 'invitations', J_NOUVEAU),
        nouvelleInvitation(OWNER, { collectionId: 'inexistante' }),
      ),
    );
  });

  it('le super-admin n’invite pas en member dans une collection dont il n’est pas owner', async () => {
    await assertFails(setDoc(doc(db(ADMIN), 'invitations', J_NOUVEAU), nouvelleInvitation(ADMIN)));
  });

  it('le super-admin crée une invitation « nouvelle collection »', async () => {
    await assertSucceeds(
      setDoc(
        doc(db(ADMIN), 'invitations', J_NOUVEAU),
        nouvelleInvitation(ADMIN, {
          kind: 'collection',
          collectionId: 'tiree-au-hasard',
          collectionName: 'Léa',
          role: 'owner',
        }),
      ),
    );
  });

  it('« nouvelle collection » : refusée à un non-admin, pour un id existant ou un autre rôle', async () => {
    const collectionInv = (champs: DocumentData = {}) => ({
      kind: 'collection',
      collectionId: 'tiree-au-hasard',
      collectionName: 'Léa',
      role: 'owner',
      ...champs,
    });
    await assertFails(
      setDoc(doc(db(OWNER), 'invitations', J_NOUVEAU), nouvelleInvitation(OWNER, collectionInv())),
    );
    await assertFails(
      setDoc(
        doc(db(ADMIN), 'invitations', J_NOUVEAU),
        nouvelleInvitation(ADMIN, collectionInv({ collectionId: COLLECTION, collectionName: 'Mathis' })),
      ),
    );
    await assertFails(
      setDoc(
        doc(db(ADMIN), 'invitations', J_NOUVEAU),
        nouvelleInvitation(ADMIN, collectionInv({ role: 'editor' })),
      ),
    );
    await assertFails(
      setDoc(
        doc(db(ADMIN), 'invitations', J_NOUVEAU),
        nouvelleInvitation(ADMIN, collectionInv({ kind: 'autre' })),
      ),
    );
  });

  it('refuse un compte hors liste blanche, même super-admin', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'admins', INVITE.uid), {});
    });
    await assertFails(
      setDoc(
        doc(db(INVITE), 'invitations', J_NOUVEAU),
        nouvelleInvitation(INVITE, { kind: 'collection', collectionId: 'x', role: 'owner' }),
      ),
    );
    await assertFails(
      setDoc(doc(db(OWNER, false), 'invitations', J_NOUVEAU), nouvelleInvitation(OWNER)),
    );
  });

  it('refuse une invitation au nom d’un autre auteur', async () => {
    await assertFails(
      setDoc(
        doc(db(OWNER), 'invitations', J_NOUVEAU),
        nouvelleInvitation(OWNER, { createdBy: EDITOR.uid }),
      ),
    );
  });

  it('refuse une expiration au-delà de 7 jours, passée ou absente', async () => {
    const fs = db(OWNER);
    for (const expiresAt of [dansJours(7.1), dansJours(-0.1), null, '2099-01-01']) {
      await assertFails(
        setDoc(doc(fs, 'invitations', J_NOUVEAU), nouvelleInvitation(OWNER, { expiresAt })),
      );
    }
  });

  it('refuse une date de création fournie par le client', async () => {
    await assertFails(
      setDoc(
        doc(db(OWNER), 'invitations', J_NOUVEAU),
        nouvelleInvitation(OWNER, { createdAt: Timestamp.now() }),
      ),
    );
  });

  it('refuse une invitation déjà marquée utilisée', async () => {
    const fs = db(OWNER);
    await assertFails(
      setDoc(doc(fs, 'invitations', J_NOUVEAU), nouvelleInvitation(OWNER, { usedBy: INVITE.uid })),
    );
    await assertFails(
      setDoc(
        doc(fs, 'invitations', J_NOUVEAU),
        nouvelleInvitation(OWNER, { usedAt: Timestamp.now() }),
      ),
    );
  });

  it('refuse un champ en plus ou en moins', async () => {
    const fs = db(OWNER);
    await assertFails(
      setDoc(doc(fs, 'invitations', J_NOUVEAU), nouvelleInvitation(OWNER, { email: 'x@y.z' })),
    );
    const { createdByName: _, ...sansNom } = nouvelleInvitation(OWNER);
    await assertFails(setDoc(doc(fs, 'invitations', J_NOUVEAU), sansNom));
  });

  it('refuse un nom de collection différent du vrai', async () => {
    await assertFails(
      setDoc(
        doc(db(OWNER), 'invitations', J_NOUVEAU),
        nouvelleInvitation(OWNER, { collectionName: 'Autre nom' }),
      ),
    );
  });

  it('refuse un jeton trop court, trop long ou hors base64url', async () => {
    const fs = db(OWNER);
    for (const j of ['court', J_NOUVEAU + 'x', J_NOUVEAU.slice(0, 42) + '.']) {
      await assertFails(setDoc(doc(fs, 'invitations', j), nouvelleInvitation(OWNER)));
    }
  });

  it('n’écrase pas une invitation existante', async () => {
    await assertFails(setDoc(doc(db(OWNER), 'invitations', J_MEMBRE), nouvelleInvitation(OWNER)));
  });
});

describe('invitations : lecture', () => {
  it('un compte vérifié hors liste blanche lit l’invitation par son jeton', async () => {
    const snap = await assertSucceeds(getDoc(doc(db(INVITE), 'invitations', J_MEMBRE)));
    expect(snap.data()?.['collectionName']).toBe('Mathis');
    await assertSucceeds(getDoc(doc(db(INVITE), 'invitations', jeton('inconnu'))));
  });

  it('refuse la lecture sans connexion ou avec un e-mail non vérifié', async () => {
    await assertFails(
      getDoc(doc(env.unauthenticatedContext().firestore(), 'invitations', J_MEMBRE)),
    );
    await assertFails(getDoc(doc(db(INVITE, false), 'invitations', J_MEMBRE)));
  });

  it('l’auteur liste ses propres invitations', async () => {
    const fs = db(OWNER);
    const snap = await assertSucceeds(
      getDocs(query(collection(fs, 'invitations'), where('createdBy', '==', OWNER.uid))),
    );
    expect(snap.docs.map((d) => d.id)).toContain(J_MEMBRE);
    expect(snap.docs.map((d) => d.id)).not.toContain(J_COLLECTION);
  });

  it('personne ne liste toutes les invitations ni celles des autres', async () => {
    await assertFails(getDocs(collection(db(ADMIN), 'invitations')));
    await assertFails(
      getDocs(query(collection(db(ADMIN), 'invitations'), where('createdBy', '==', OWNER.uid))),
    );
    await assertFails(
      getDocs(query(collection(db(INVITE), 'invitations'), where('createdBy', '==', INVITE.uid))),
    );
  });
});

describe('invitations : révocation', () => {
  it('l’auteur révoque une invitation non utilisée', async () => {
    await assertSucceeds(deleteDoc(doc(db(OWNER), 'invitations', J_MEMBRE)));
    await assertSucceeds(deleteDoc(doc(db(ADMIN), 'invitations', J_COLLECTION)));
  });

  it('refuse la révocation par un autre, même membre ou super-admin', async () => {
    for (const p of [EDITOR, ADMIN, INVITE]) {
      await assertFails(deleteDoc(doc(db(p), 'invitations', J_MEMBRE)));
    }
  });

  it('refuse la suppression d’une invitation utilisée', async () => {
    await assertFails(deleteDoc(doc(db(OWNER), 'invitations', J_UTILISEE)));
  });

  it('une invitation révoquée ne peut plus être acceptée', async () => {
    await deleteDoc(doc(db(OWNER), 'invitations', J_MEMBRE));
    await assertFails(accepterMembre(INVITE, J_MEMBRE, 'editor'));
  });
});

describe('acceptation d’une invitation « member »', () => {
  it('un compte hors liste blanche entre dans la liste blanche et dans la collection', async () => {
    await assertSucceeds(accepterMembre(INVITE, J_MEMBRE, 'editor'));

    const fs = db(INVITE);
    const col = await assertSucceeds(getDoc(doc(fs, 'collections', COLLECTION)));
    expect(col.data()?.['members'][INVITE.uid]).toBe('editor');
    expect(col.data()?.['members'][OWNER.uid]).toBe('owner');
    await assertSucceeds(setDoc(doc(fs, `collections/${COLLECTION}/cards/c1`), { name: 'Pikachu' }));
    await env.withSecurityRulesDisabled(async (ctx) => {
      const allowed = await getDoc(doc(ctx.firestore(), 'allowedUsers', INVITE_EMAIL));
      expect(allowed.data()).toEqual({ invitation: J_MEMBRE });
      const inv = await getDoc(doc(ctx.firestore(), 'invitations', J_MEMBRE));
      expect(inv.data()?.['usedBy']).toBe(INVITE.uid);
    });
  });

  it('un compte déjà en liste blanche accepte aussi (allowedUsers réécrit)', async () => {
    await assertSucceeds(accepterMembre(AUTORISE, J_VIEWER, 'viewer'));
  });

  it('refuse une invitation expirée', async () => {
    await assertFails(accepterMembre(INVITE, J_EXPIREE, 'editor'));
  });

  it('refuse une invitation déjà utilisée, par un autre ou par la même personne', async () => {
    await assertFails(accepterMembre(INVITE, J_UTILISEE, 'editor'));
    await assertSucceeds(accepterMembre(INVITE, J_MEMBRE, 'editor'));
    await assertFails(accepterMembre(AUTORISE, J_MEMBRE, 'editor'));
  });

  it('refuse un jeton inexistant', async () => {
    await assertFails(accepterMembre(INVITE, jeton('inconnu'), 'editor'));
  });

  it('refuse un rôle plus élevé que celui de l’invitation (escalade)', async () => {
    await assertFails(accepterMembre(INVITE, J_VIEWER, 'editor'));
    await assertFails(accepterMembre(INVITE, J_VIEWER, 'owner'));
    await assertFails(accepterMembre(INVITE, J_MEMBRE, 'owner'));
  });

  it('refuse de modifier l’invitation au passage (rôle, collection, dates)', async () => {
    await assertFails(
      accepterMembre(INVITE, J_VIEWER, 'editor', { invitation: { role: 'editor' } }),
    );
    await assertFails(
      accepterMembre(INVITE, J_MEMBRE, 'editor', { invitation: { expiresAt: dansJours(30) } }),
    );
  });

  it('refuse un usedBy ou un usedAt falsifié', async () => {
    await assertFails(
      accepterMembre(INVITE, J_MEMBRE, 'editor', { invitation: { usedBy: AUTORISE.uid } }),
    );
    await assertFails(
      accepterMembre(INVITE, J_MEMBRE, 'editor', { invitation: { usedAt: Timestamp.now() } }),
    );
  });

  it('refuse une acceptation incomplète (lot non atomique)', async () => {
    // Invitation seule.
    await assertFails(
      accepterMembre(INVITE, J_MEMBRE, 'editor', { allowedUser: null, collection: null }),
    );
    // Sans la collection.
    await assertFails(accepterMembre(INVITE, J_MEMBRE, 'editor', { collection: null }));
    // Sans la liste blanche.
    await assertFails(accepterMembre(INVITE, J_MEMBRE, 'editor', { allowedUser: null }));
  });

  it('refuse d’écrire la liste blanche ou la collection sans consommer l’invitation', async () => {
    const fs = db(INVITE);
    await assertFails(setDoc(doc(fs, 'allowedUsers', INVITE_EMAIL), { invitation: J_MEMBRE }));
    await assertFails(
      updateDoc(doc(fs, 'collections', COLLECTION), {
        [`members.${INVITE.uid}`]: 'editor',
        [`memberNames.${INVITE.uid}`]: 'Mamie',
        lastInvitation: J_MEMBRE,
      }),
    );
  });

  it('refuse de rejouer une invitation déjà utilisée par soi-même', async () => {
    await assertSucceeds(accepterMembre(INVITE, J_MEMBRE, 'editor'));
    // Retiré de la collection par le owner…
    await assertSucceeds(
      updateDoc(doc(db(OWNER), 'collections', COLLECTION), {
        [`members.${INVITE.uid}`]: deleteField(),
        [`memberNames.${INVITE.uid}`]: deleteField(),
      }),
    );
    // … il ne revient pas avec le même jeton, ni par la collection ni par la liste blanche.
    const fs = db(INVITE);
    await assertFails(
      updateDoc(doc(fs, 'collections', COLLECTION), {
        [`members.${INVITE.uid}`]: 'editor',
        [`memberNames.${INVITE.uid}`]: 'Mamie',
        lastInvitation: J_MEMBRE,
      }),
    );
    await assertFails(accepterMembre(INVITE, J_MEMBRE, 'editor'));
    await assertFails(setDoc(doc(fs, 'allowedUsers', INVITE_EMAIL), { invitation: J_MEMBRE }));
  });

  it('refuse d’inscrire un autre e-mail dans la liste blanche', async () => {
    await assertFails(
      accepterMembre(INVITE, J_MEMBRE, 'editor', { email: 'complice@example.com' }),
    );
    await assertFails(accepterMembre(INVITE, J_MEMBRE, 'editor', { email: INVITE.email }));
  });

  it('refuse un champ en plus dans allowedUsers', async () => {
    await assertFails(
      accepterMembre(INVITE, J_MEMBRE, 'editor', {
        allowedUser: { invitation: J_MEMBRE, admin: true },
      }),
    );
  });

  it('refuse de toucher à autre chose dans la collection', async () => {
    const base = {
      [`members.${INVITE.uid}`]: 'editor',
      [`memberNames.${INVITE.uid}`]: 'Mamie',
      lastInvitation: J_MEMBRE,
    };
    for (const extra of [
      { name: 'Piratée' },
      { [`members.${AUTORISE.uid}`]: 'viewer' },
      { [`members.${OWNER.uid}`]: deleteField() },
      { [`members.${VIEWER.uid}`]: 'editor' },
      { [`memberNames.${OWNER.uid}`]: 'Autre' },
    ]) {
      await assertFails(
        accepterMembre(INVITE, J_MEMBRE, 'editor', { collection: { ...base, ...extra } }),
      );
    }
  });

  it('refuse un nom de membre absent ou invalide', async () => {
    await assertFails(
      accepterMembre(INVITE, J_MEMBRE, 'editor', {
        collection: { [`members.${INVITE.uid}`]: 'editor', lastInvitation: J_MEMBRE },
      }),
    );
    await assertFails(
      accepterMembre(INVITE, J_MEMBRE, 'editor', {
        collection: {
          [`members.${INVITE.uid}`]: 'editor',
          [`memberNames.${INVITE.uid}`]: '',
          lastInvitation: J_MEMBRE,
        },
      }),
    );
  });

  it('refuse d’entrer dans une autre collection que celle de l’invitation', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'collections', 'autre'), {
        name: 'Autre',
        members: { [AUTORISE.uid]: 'owner' },
      });
    });
    await assertFails(accepterMembre(INVITE, J_MEMBRE, 'editor', { collectionId: 'autre' }));
  });

  it('refuse à un membre existant (pas de changement de rôle par invitation)', async () => {
    await assertFails(accepterMembre(VIEWER, J_MEMBRE, 'editor'));
    await assertFails(accepterMembre(OWNER, J_VIEWER, 'viewer'));
  });

  it('refuse un e-mail non vérifié ou un non connecté', async () => {
    await assertFails(accepterMembre(INVITE, J_MEMBRE, 'editor', {}, db(INVITE, false)));
    await assertFails(
      accepterMembre(INVITE, J_MEMBRE, 'editor', {}, env.unauthenticatedContext().firestore()),
    );
  });

  it('refuse d’accepter une invitation « collection » comme une invitation « member »', async () => {
    await assertFails(
      accepterMembre(INVITE, J_COLLECTION, 'owner', {
        collection: {
          [`members.${INVITE.uid}`]: 'owner',
          [`memberNames.${INVITE.uid}`]: 'Léa',
          lastInvitation: J_COLLECTION,
        },
      }),
    );
  });
});

describe('acceptation d’une invitation « collection »', () => {
  it('l’invité crée la collection et en devient owner', async () => {
    await assertSucceeds(accepterCollection(INVITE, J_COLLECTION));
    const fs = db(INVITE);
    const col = await assertSucceeds(getDoc(doc(fs, 'collections', NOUVELLE)));
    expect(col.data()?.['members']).toEqual({ [INVITE.uid]: 'owner' });
    await assertSucceeds(setDoc(doc(fs, `collections/${NOUVELLE}/cards/c1`), { name: 'Salamèche' }));
  });

  it('refuse une seconde acceptation du même jeton', async () => {
    await assertSucceeds(accepterCollection(INVITE, J_COLLECTION));
    await assertFails(accepterCollection(AUTORISE, J_COLLECTION));
  });

  it('refuse un autre rôle, un membre en plus, un autre nom ou un champ en plus', async () => {
    const base = {
      name: 'Léa',
      members: { [INVITE.uid]: 'owner' },
      memberNames: { [INVITE.uid]: 'Léa' },
      lastInvitation: J_COLLECTION,
    };
    for (const variante of [
      { ...base, members: { [INVITE.uid]: 'editor' } },
      { ...base, members: { [INVITE.uid]: 'owner', [AUTORISE.uid]: 'editor' } },
      { ...base, memberNames: { [INVITE.uid]: 'Léa', [AUTORISE.uid]: 'X' } },
      { ...base, name: 'Autre nom' },
      { ...base, extra: true },
    ]) {
      await assertFails(accepterCollection(INVITE, J_COLLECTION, { collection: variante }));
    }
  });

  it('refuse de créer une collection sous un autre id', async () => {
    await assertFails(accepterCollection(INVITE, J_COLLECTION, { collectionId: 'autre-id' }));
  });

  it('refuse d’écraser une collection existante', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'collections', NOUVELLE), {
        name: 'Existante',
        members: { [OWNER.uid]: 'owner' },
      });
    });
    await assertFails(accepterCollection(INVITE, J_COLLECTION));
  });

  it('refuse une invitation « member » pour créer une collection', async () => {
    await assertFails(
      accepterCollection(INVITE, J_MEMBRE, {
        collectionId: 'fabriquee',
        collection: {
          name: 'Mathis',
          members: { [INVITE.uid]: 'owner' },
          memberNames: { [INVITE.uid]: 'Pirate' },
          lastInvitation: J_MEMBRE,
        },
      }),
    );
  });

  it('refuse une invitation « collection » expirée', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'invitations', J_COLLECTION), {
        expiresAt: dansJours(-1),
      });
    });
    await assertFails(accepterCollection(INVITE, J_COLLECTION));
  });

  it('refuse de créer une collection sans invitation', async () => {
    await assertFails(
      setDoc(doc(db(AUTORISE), 'collections', 'a-moi'), {
        name: 'À moi',
        members: { [AUTORISE.uid]: 'owner' },
        memberNames: { [AUTORISE.uid]: 'Moi' },
      }),
    );
  });
});

describe('retrait d’un membre par le owner', () => {
  const retirer = (par: Personne, uid: string, extra: DocumentData = {}) =>
    updateDoc(doc(db(par), 'collections', COLLECTION), {
      [`members.${uid}`]: deleteField(),
      [`memberNames.${uid}`]: deleteField(),
      ...extra,
    });

  it('le owner retire un membre, qui ne voit plus la collection', async () => {
    await assertSucceeds(retirer(OWNER, EDITOR.uid));
    await assertFails(getDoc(doc(db(EDITOR), 'collections', COLLECTION)));
    await assertSucceeds(retirer(OWNER, VIEWER.uid));
  });

  it('le owner retire un membre d’une collection sans memberNames', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'collections', COLLECTION), {
        name: 'Mathis',
        members: { [OWNER.uid]: 'owner', [EDITOR.uid]: 'editor' },
      });
    });
    await assertSucceeds(
      updateDoc(doc(db(OWNER), 'collections', COLLECTION), {
        [`members.${EDITOR.uid}`]: deleteField(),
      }),
    );
  });

  it('le owner ne se retire pas lui-même', async () => {
    await assertFails(retirer(OWNER, OWNER.uid));
  });

  it('refuse de retirer deux membres à la fois', async () => {
    await assertFails(
      retirer(OWNER, EDITOR.uid, {
        [`members.${VIEWER.uid}`]: deleteField(),
        [`memberNames.${VIEWER.uid}`]: deleteField(),
      }),
    );
  });

  it('refuse de changer un rôle en même temps, d’ajouter un membre ou de renommer', async () => {
    await assertFails(retirer(OWNER, EDITOR.uid, { [`members.${VIEWER.uid}`]: 'editor' }));
    await assertFails(retirer(OWNER, EDITOR.uid, { [`members.${AUTORISE.uid}`]: 'viewer' }));
    await assertFails(retirer(OWNER, EDITOR.uid, { name: 'Renommée' }));
    await assertFails(retirer(OWNER, EDITOR.uid, { [`memberNames.${VIEWER.uid}`]: 'Autre' }));
    await assertFails(retirer(OWNER, EDITOR.uid, { lastInvitation: J_MEMBRE }));
  });

  it('refuse un retrait incomplet (nom laissé) ou un nom retiré seul', async () => {
    const fs = db(OWNER);
    await assertFails(
      updateDoc(doc(fs, 'collections', COLLECTION), { [`members.${EDITOR.uid}`]: deleteField() }),
    );
    await assertFails(
      updateDoc(doc(fs, 'collections', COLLECTION), { [`memberNames.${EDITOR.uid}`]: deleteField() }),
    );
  });

  it('un editor ou un viewer ne retire personne', async () => {
    await assertFails(retirer(EDITOR, VIEWER.uid));
    await assertFails(retirer(VIEWER, EDITOR.uid));
    await assertFails(retirer(EDITOR, EDITOR.uid));
  });

  it('un owner hors liste blanche ne retire personne', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), 'allowedUsers', OWNER.email));
    });
    await assertFails(retirer(OWNER, EDITOR.uid));
  });

  it('personne ne supprime une collection', async () => {
    await assertFails(deleteDoc(doc(db(OWNER), 'collections', COLLECTION)));
  });
});

describe('changement de rôle par le owner (ADR 0039)', () => {
  const changer = (par: Personne, uid: string, role: unknown, extra: DocumentData = {}) =>
    updateDoc(doc(db(par), 'collections', COLLECTION), { [`members.${uid}`]: role, ...extra });

  async function roleDe(uid: string): Promise<unknown> {
    let role: unknown;
    await env.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDoc(doc(ctx.firestore(), 'collections', COLLECTION));
      role = snap.data()?.['members']?.[uid];
    });
    return role;
  }

  it('le owner passe un lecteur en éditeur, puis un éditeur en lecteur', async () => {
    await assertSucceeds(changer(OWNER, VIEWER.uid, 'editor'));
    expect(await roleDe(VIEWER.uid)).toBe('editor');
    await assertSucceeds(changer(OWNER, EDITOR.uid, 'viewer'));
    expect(await roleDe(EDITOR.uid)).toBe('viewer');
  });

  it('le membre devenu éditeur peut écrire des cartes, devenu lecteur ne le peut plus', async () => {
    const carte = { name: 'Pikachu' };
    await assertFails(setDoc(doc(db(VIEWER), 'collections', COLLECTION, 'cards', 'c1'), carte));
    await assertSucceeds(changer(OWNER, VIEWER.uid, 'editor'));
    await assertSucceeds(setDoc(doc(db(VIEWER), 'collections', COLLECTION, 'cards', 'c1'), carte));
    await assertSucceeds(changer(OWNER, VIEWER.uid, 'viewer'));
    await assertFails(setDoc(doc(db(VIEWER), 'collections', COLLECTION, 'cards', 'c2'), carte));
  });

  it('jamais vers owner, ni le sien, ni vers un rôle inconnu', async () => {
    await assertFails(changer(OWNER, EDITOR.uid, 'owner'));
    await assertFails(changer(OWNER, OWNER.uid, 'editor'));
    await assertFails(changer(OWNER, VIEWER.uid, 'admin'));
    await assertFails(changer(OWNER, VIEWER.uid, null));
  });

  it('ne rétrograde pas un second owner (mis à la main dans la console)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), 'collections', COLLECTION), {
        [`members.${EDITOR.uid}`]: 'owner',
      });
    });
    await assertFails(changer(OWNER, EDITOR.uid, 'editor'));
    await assertFails(changer(OWNER, EDITOR.uid, 'viewer'));
  });

  it('refuse d’ajouter un membre par ce biais', async () => {
    await assertFails(changer(OWNER, AUTORISE.uid, 'editor'));
  });

  it('refuse deux changements à la fois ou un autre champ touché', async () => {
    await assertFails(changer(OWNER, VIEWER.uid, 'editor', { [`members.${EDITOR.uid}`]: 'viewer' }));
    await assertFails(changer(OWNER, VIEWER.uid, 'editor', { name: 'Renommée' }));
    await assertFails(changer(OWNER, VIEWER.uid, 'editor', { [`memberNames.${VIEWER.uid}`]: 'X' }));
    await assertFails(changer(OWNER, VIEWER.uid, 'editor', { lastInvitation: J_MEMBRE }));
  });

  it('un editor ou un viewer ne change aucun rôle, pas même le sien', async () => {
    await assertFails(changer(EDITOR, VIEWER.uid, 'editor'));
    await assertFails(changer(VIEWER, VIEWER.uid, 'editor'));
    await assertFails(changer(EDITOR, EDITOR.uid, 'viewer'));
  });

  it('un owner hors liste blanche ne change aucun rôle', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), 'allowedUsers', OWNER.email));
    });
    await assertFails(changer(OWNER, VIEWER.uid, 'editor'));
  });
});

describe('transfert de propriété par le owner (ADR 0043)', () => {
  const transferer = (par: Personne, a: string, extra: DocumentData = {}) =>
    updateDoc(doc(db(par), 'collections', COLLECTION), {
      [`members.${a}`]: 'owner',
      [`members.${par.uid}`]: 'editor',
      ...extra,
    });

  async function membres(): Promise<DocumentData> {
    let m: DocumentData = {};
    await env.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDoc(doc(ctx.firestore(), 'collections', COLLECTION));
      m = snap.data()?.['members'] ?? {};
    });
    return m;
  }

  it('le owner donne la collection à un éditeur, et devient éditeur', async () => {
    await assertSucceeds(transferer(OWNER, EDITOR.uid));
    expect(await membres()).toEqual({
      [OWNER.uid]: 'editor',
      [EDITOR.uid]: 'owner',
      [VIEWER.uid]: 'viewer',
    });
  });

  it('le owner donne la collection à un lecteur', async () => {
    await assertSucceeds(transferer(OWNER, VIEWER.uid));
    expect((await membres())[VIEWER.uid]).toBe('owner');
  });

  it('après le transfert, seul le nouveau owner gère les membres', async () => {
    await assertSucceeds(transferer(OWNER, EDITOR.uid));
    await assertFails(
      updateDoc(doc(db(OWNER), 'collections', COLLECTION), { [`members.${VIEWER.uid}`]: 'editor' }),
    );
    await assertFails(transferer(OWNER, VIEWER.uid));
    await assertSucceeds(
      updateDoc(doc(db(EDITOR), 'collections', COLLECTION), { [`members.${VIEWER.uid}`]: 'editor' }),
    );
    // … et peut rendre la collection.
    await assertSucceeds(transferer(EDITOR, OWNER.uid));
    expect((await membres())[OWNER.uid]).toBe('owner');
  });

  it('l’ancien owner devient éditeur, ni lecteur ni rien d’autre', async () => {
    const fs = db(OWNER);
    await assertFails(
      updateDoc(doc(fs, 'collections', COLLECTION), {
        [`members.${EDITOR.uid}`]: 'owner',
        [`members.${OWNER.uid}`]: 'viewer',
      }),
    );
  });

  it('jamais deux owner, ni aucun', async () => {
    const fs = db(OWNER);
    // Promouvoir sans céder sa place.
    await assertFails(
      updateDoc(doc(fs, 'collections', COLLECTION), { [`members.${EDITOR.uid}`]: 'owner' }),
    );
    // Céder sa place sans la donner à personne.
    await assertFails(
      updateDoc(doc(fs, 'collections', COLLECTION), { [`members.${OWNER.uid}`]: 'editor' }),
    );
    // Céder sa place en changeant un autre rôle que owner.
    await assertFails(
      updateDoc(doc(fs, 'collections', COLLECTION), {
        [`members.${OWNER.uid}`]: 'editor',
        [`members.${EDITOR.uid}`]: 'viewer',
      }),
    );
  });

  it('pas à quelqu’un qui n’est pas membre', async () => {
    await assertFails(transferer(OWNER, AUTORISE.uid));
  });

  it('refuse un troisième membre touché ou un autre champ modifié', async () => {
    await assertFails(transferer(OWNER, EDITOR.uid, { [`members.${VIEWER.uid}`]: 'editor' }));
    await assertFails(transferer(OWNER, EDITOR.uid, { name: 'Renommée' }));
    await assertFails(transferer(OWNER, EDITOR.uid, { [`memberNames.${EDITOR.uid}`]: 'X' }));
    await assertFails(transferer(OWNER, EDITOR.uid, { lastInvitation: J_MEMBRE }));
  });

  it('un editor ou un viewer ne prend pas la collection', async () => {
    const prendre = (par: Personne) =>
      updateDoc(doc(db(par), 'collections', COLLECTION), {
        [`members.${par.uid}`]: 'owner',
        [`members.${OWNER.uid}`]: 'editor',
      });
    await assertFails(prendre(EDITOR));
    await assertFails(prendre(VIEWER));
  });

  it('un owner hors liste blanche ne donne pas la collection', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), 'allowedUsers', OWNER.email));
    });
    await assertFails(transferer(OWNER, EDITOR.uid));
  });
});
