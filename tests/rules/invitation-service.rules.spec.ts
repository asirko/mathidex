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
  doc,
  FieldPath,
  Firestore,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  DonneesNouvelleInvitation,
  Invitation,
  PlanAcceptation,
  Utilisateur,
  genererIdCollection,
  genererJeton,
  nomAffiche,
  preparerAcceptation,
  preparerInvitationCollection,
  preparerInvitationMembre,
  versInvitation,
} from '../../src/app/data/invitations/invitations.models';

// Les écritures préparées par InvitationService (E4-08) face aux règles de E4-07 :
// mêmes données, mêmes opérations que l'adaptateur Firestore du service.

interface Personne extends Utilisateur {
  email: string;
}

const ADMIN: Personne = { uid: 'admin', email: 'admin@example.com', displayName: 'Admin' };
const OWNER: Personne = { uid: 'owner', email: 'owner@example.com', displayName: 'Papa' };
/** Hors liste blanche, e-mail avec majuscules. */
const INVITE: Personne = { uid: 'invite', email: 'Mamie@Example.com', displayName: 'Mamie' };

const COLLECTION = 'mathis';

let env: RulesTestEnvironment;

function db(personne: Personne): Firestore {
  return env
    .authenticatedContext(personne.uid, { email: personne.email, email_verified: true })
    .firestore();
}

/** Comme `InvitationsFirestore.creer`. */
function creer(fs: Firestore, jeton: string, donnees: DonneesNouvelleInvitation) {
  return setDoc(doc(fs, 'invitations', jeton), { ...donnees, createdAt: serverTimestamp() });
}

/** Comme `InvitationsFirestore.lire`. */
async function lire(fs: Firestore, jeton: string): Promise<Invitation> {
  const snap = await getDoc(doc(fs, 'invitations', jeton));
  const invitation = versInvitation(jeton, snap.data());
  if (!invitation) throw new Error('invitation illisible');
  return invitation;
}

/** Comme `InvitationsFirestore.accepter`. */
function accepter(fs: Firestore, plan: PlanAcceptation) {
  const lot = writeBatch(fs);
  lot.update(doc(fs, 'invitations', plan.jeton), { usedBy: plan.uid, usedAt: serverTimestamp() });
  lot.set(doc(fs, 'allowedUsers', plan.cleEmail), { invitation: plan.jeton });
  const ecriture = plan.collection;
  const ref = doc(fs, 'collections', ecriture.id);
  if (ecriture.action === 'creer') {
    lot.set(ref, ecriture.donnees);
  } else {
    lot.update(
      ref,
      new FieldPath('members', ecriture.uid),
      ecriture.role,
      new FieldPath('memberNames', ecriture.uid),
      ecriture.nom,
      'lastInvitation',
      ecriture.jeton,
    );
  }
  return lot.commit();
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-mathidex-invitation-service',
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
    await setDoc(doc(fs, 'allowedUsers', ADMIN.email), {});
    await setDoc(doc(fs, 'allowedUsers', OWNER.email), {});
    await setDoc(doc(fs, 'admins', ADMIN.uid), {});
    await setDoc(doc(fs, 'collections', COLLECTION), {
      name: 'Mathis',
      members: { [OWNER.uid]: 'owner' },
      memberNames: { [OWNER.uid]: 'Papa' },
    });
  });
});

describe('InvitationService face aux règles', () => {
  it('le owner invite, l’invité hors liste blanche accepte en un seul lot', async () => {
    const jeton = genererJeton();
    const donnees = preparerInvitationMembre(
      { id: COLLECTION, name: 'Mathis' },
      'editor',
      OWNER,
      new Date(),
    );
    await assertSucceeds(creer(db(OWNER), jeton, donnees));

    const fs = db(INVITE);
    const invitation = await lire(fs, jeton);
    await assertSucceeds(accepter(fs, preparerAcceptation(invitation, INVITE, new Date())));

    await env.withSecurityRulesDisabled(async (ctx) => {
      const admin = ctx.firestore();
      const col = (await getDoc(doc(admin, 'collections', COLLECTION))).data();
      expect(col?.['members']).toEqual({ owner: 'owner', invite: 'editor' });
      expect(col?.['memberNames']).toEqual({ owner: 'Papa', invite: 'Mamie' });
      const allowed = await getDoc(doc(admin, 'allowedUsers', 'mamie@example.com'));
      expect(allowed.data()).toEqual({ invitation: jeton });
    });

    // Usage unique : un second lot avec le même jeton est refusé.
    const relue = await lire(fs, jeton);
    expect(relue.usedBy).toBe(INVITE.uid);
    expect(() => preparerAcceptation(relue, INVITE, new Date())).toThrow();
  });

  it('le super-admin crée une invitation « collection », l’invité crée la collection', async () => {
    const jeton = genererJeton();
    const idCollection = genererIdCollection();
    const donnees = preparerInvitationCollection('Léa', idCollection, ADMIN, new Date());
    await assertSucceeds(creer(db(ADMIN), jeton, donnees));

    const fs = db(INVITE);
    const invitation = await lire(fs, jeton);
    await assertSucceeds(accepter(fs, preparerAcceptation(invitation, INVITE, new Date())));

    const col = await assertSucceeds(getDoc(doc(fs, 'collections', idCollection)));
    expect(col.data()).toEqual({
      name: 'Léa',
      members: { invite: 'owner' },
      memberNames: { invite: 'Mamie' },
      lastInvitation: jeton,
    });
  });

  it('accepte une tablette en avance de 5 minutes (marge d’horloge)', async () => {
    const enAvance = new Date(Date.now() + 5 * 60 * 1000);
    const donnees = preparerInvitationMembre(
      { id: COLLECTION, name: 'Mathis' },
      'viewer',
      OWNER,
      enAvance,
    );
    await assertSucceeds(creer(db(OWNER), genererJeton(), donnees));
  });

  it('accepte un nom affiché tronqué à 100 unités UTF-16, emoji compris', async () => {
    const long: Personne = { ...OWNER, displayName: 'é😀'.repeat(80) };
    const donnees = preparerInvitationMembre(
      { id: COLLECTION, name: 'Mathis' },
      'viewer',
      long,
      new Date(),
    );
    expect(donnees.createdByName).toHaveLength(100);
    await assertSucceeds(creer(db(OWNER), genererJeton(), donnees));

    const jeton = genererJeton();
    await creer(db(OWNER), jeton, { ...donnees, createdByName: 'Papa' });
    const invite: Personne = { ...INVITE, displayName: 'ü'.repeat(150) };
    expect(nomAffiche(invite)).toHaveLength(100);
    const fs = db(invite);
    await assertSucceeds(
      accepter(fs, preparerAcceptation(await lire(fs, jeton), invite, new Date())),
    );
  });

  it('le owner liste ses invitations et révoque celles en attente', async () => {
    const jeton = genererJeton();
    const fs = db(OWNER);
    await creer(
      fs,
      jeton,
      preparerInvitationMembre({ id: COLLECTION, name: 'Mathis' }, 'viewer', OWNER, new Date()),
    );

    const liste = await assertSucceeds(
      getDocs(query(collection(fs, 'invitations'), where('createdBy', '==', OWNER.uid))),
    );
    expect(liste.docs.map((d) => d.id)).toEqual([jeton]);

    await assertSucceeds(deleteDoc(doc(fs, 'invitations', jeton)));
    await assertFails(getDocs(collection(fs, 'invitations')));
  });
});
