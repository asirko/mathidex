import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteField,
  doc,
  FieldPath,
  Firestore,
  getDocs,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { LotSuppression, planSuppression } from '../../src/app/data/collections/collections.models';

// « Mes collections » (ADR 0045) face aux règles : mêmes opérations que l'adaptateur
// `collections.firebase.ts`.

interface Personne {
  uid: string;
  email: string;
}

const OWNER: Personne = { uid: 'owner', email: 'owner@example.com' };
/** uid contenant un point : FieldPath le garde comme un seul segment. */
const POINTE: Personne = { uid: 'uid.avec.point', email: 'pointe@example.com' };
const VIEWER: Personne = { uid: 'viewer', email: 'viewer@example.com' };

const COLLECTION = 'mathis';
const AUTRE = 'zoe';

let env: RulesTestEnvironment;

function db(personne: Personne): Firestore {
  return env
    .authenticatedContext(personne.uid, { email: personne.email, email_verified: true })
    .firestore();
}

/** Comme `CollectionsFirestore.quitter`. */
function quitter(fs: Firestore, uid: string) {
  return updateDoc(
    doc(fs, 'collections', COLLECTION),
    new FieldPath('members', uid),
    deleteField(),
    new FieldPath('memberNames', uid),
    deleteField(),
  );
}

/** Comme `CollectionsFirestore.lireInvitationsEnAttente`. */
async function invitationsEnAttente(fs: Firestore, id: string, uid: string): Promise<string[]> {
  const snap = await getDocs(query(collection(fs, 'invitations'), where('createdBy', '==', uid)));
  return snap.docs
    .filter((d) => d.get('collectionId') === id && d.get('usedBy') === null)
    .map((d) => d.id);
}

/** Comme `CollectionsFirestore.supprimerLot`. */
function supprimerLot(fs: Firestore, id: string, lot: LotSuppression) {
  const ecritures = writeBatch(fs);
  for (const jeton of lot.invitations) ecritures.delete(doc(fs, 'invitations', jeton));
  for (const carte of lot.cartes) ecritures.delete(doc(fs, 'collections', id, 'cards', carte));
  if (lot.collection) ecritures.delete(doc(fs, 'collections', id));
  return ecritures.commit();
}

function invitation(collectionId: string, usedBy: string | null) {
  return {
    kind: 'member',
    collectionId,
    collectionName: 'Mathis',
    role: 'viewer',
    createdBy: OWNER.uid,
    createdByName: 'Papa',
    createdAt: Timestamp.now(),
    expiresAt: Timestamp.fromMillis(Date.now() + 86_400_000),
    usedBy,
    usedAt: usedBy === null ? null : Timestamp.now(),
  };
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-mathidex-collections-service',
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
    for (const p of [OWNER, POINTE, VIEWER]) await setDoc(doc(fs, 'allowedUsers', p.email), {});
    const membres = { [OWNER.uid]: 'owner', [POINTE.uid]: 'editor', [VIEWER.uid]: 'viewer' };
    await setDoc(doc(fs, 'collections', COLLECTION), {
      name: 'Mathis',
      members: membres,
      memberNames: { [OWNER.uid]: 'Papa', [POINTE.uid]: 'Maman', [VIEWER.uid]: 'Papi' },
    });
    await setDoc(doc(fs, 'collections', AUTRE), { name: 'Zoé', members: { [OWNER.uid]: 'owner' } });
    for (const carte of ['c1', 'c2', 'c3']) {
      await setDoc(doc(fs, 'collections', COLLECTION, 'cards', carte), { name: carte });
    }
    await setDoc(doc(fs, 'invitations', 'en-attente'), invitation(COLLECTION, null));
    await setDoc(doc(fs, 'invitations', 'utilisee'), invitation(COLLECTION, VIEWER.uid));
    await setDoc(doc(fs, 'invitations', 'autre-collection'), invitation(AUTRE, null));
  });
});

describe('« Mes collections » face aux règles (ADR 0045)', () => {
  it('un éditeur dont l’uid contient des points quitte la collection', async () => {
    await assertSucceeds(quitter(db(POINTE), POINTE.uid));
    await env.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDocs(collection(ctx.firestore(), 'collections'));
      const mathis = snap.docs.find((d) => d.id === COLLECTION)?.data();
      expect(mathis?.['members']).toEqual({ [OWNER.uid]: 'owner', [VIEWER.uid]: 'viewer' });
    });
  });

  it('ne garde que les invitations en attente de cette collection', async () => {
    expect(await invitationsEnAttente(db(OWNER), COLLECTION, OWNER.uid)).toEqual(['en-attente']);
  });

  it('supprime la collection en plusieurs lots, sans toucher aux autres', async () => {
    const fs = db(OWNER);
    const cartes = (await getDocs(collection(fs, 'collections', COLLECTION, 'cards'))).docs.map(
      (d) => d.id,
    );
    const lots = planSuppression(cartes, await invitationsEnAttente(fs, COLLECTION, OWNER.uid), 2);
    expect(lots.length).toBeGreaterThan(1);
    for (const lot of lots) await assertSucceeds(supprimerLot(fs, COLLECTION, lot));

    await env.withSecurityRulesDisabled(async (ctx) => {
      const admin = ctx.firestore();
      const restantes = await getDocs(collection(admin, 'collections'));
      expect(restantes.docs.map((d) => d.id)).toEqual([AUTRE]);
      expect((await getDocs(collection(admin, 'collections', COLLECTION, 'cards'))).size).toBe(0);
      const invitations = await getDocs(collection(admin, 'invitations'));
      expect(invitations.docs.map((d) => d.id).sort()).toEqual(['autre-collection', 'utilisee']);
    });
  });

  it('un éditeur ne supprime pas la collection, même avec ses cartes dans le lot', async () => {
    await assertFails(
      supprimerLot(db(POINTE), COLLECTION, { cartes: ['c1'], invitations: [], collection: true }),
    );
  });
});
