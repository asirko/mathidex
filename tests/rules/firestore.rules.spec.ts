import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const ALICE = { uid: 'alice', email: 'alice@example.com' };
const BOB = { uid: 'bob', email: 'bob@example.com' };
const INTRUS = { uid: 'intrus', email: 'intrus@example.com' };

let env: RulesTestEnvironment;

function asUser(user: { uid: string; email: string }, emailVerified = true) {
  return env
    .authenticatedContext(user.uid, { email: user.email, email_verified: emailVerified })
    .firestore();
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
    const db = ctx.firestore();
    await setDoc(doc(db, 'allowedUsers', ALICE.email), {});
    await setDoc(doc(db, 'allowedUsers', BOB.email), {});
    await setDoc(doc(db, `users/${ALICE.uid}/cards/c1`), { name: 'Pikachu' });
    await setDoc(doc(db, `users/${BOB.uid}/cards/c1`), { name: 'Salamèche' });
  });
});

describe('users/{uid}', () => {
  it('refuse un visiteur non connecté', async () => {
    const db = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, `users/${ALICE.uid}/cards/c1`)));
    await assertFails(setDoc(doc(db, `users/${ALICE.uid}/cards/c2`), { name: 'x' }));
  });

  it('autorise un utilisateur en liste blanche sur ses propres données', async () => {
    const db = asUser(ALICE);
    await assertSucceeds(getDoc(doc(db, `users/${ALICE.uid}/cards/c1`)));
    await assertSucceeds(setDoc(doc(db, `users/${ALICE.uid}/cards/c2`), { name: 'Bulbizarre' }));
  });

  it("refuse l'accès aux données d'un autre utilisateur autorisé", async () => {
    const db = asUser(ALICE);
    await assertFails(getDoc(doc(db, `users/${BOB.uid}/cards/c1`)));
    await assertFails(setDoc(doc(db, `users/${BOB.uid}/cards/c2`), { name: 'x' }));
  });

  it("refuse un utilisateur connecté absent de la liste blanche, même chez lui", async () => {
    const db = asUser(INTRUS);
    await assertFails(getDoc(doc(db, `users/${INTRUS.uid}/cards/c1`)));
    await assertFails(setDoc(doc(db, `users/${INTRUS.uid}/cards/c1`), { name: 'x' }));
  });

  it("refuse un e-mail non vérifié", async () => {
    const db = asUser(ALICE, false);
    await assertFails(getDoc(doc(db, `users/${ALICE.uid}/cards/c1`)));
  });

  it("ignore la casse de l'e-mail", async () => {
    const db = asUser({ uid: ALICE.uid, email: 'Alice@Example.com' });
    await assertSucceeds(getDoc(doc(db, `users/${ALICE.uid}/cards/c1`)));
  });
});

describe('allowedUsers', () => {
  it('est illisible et non modifiable, même par un utilisateur autorisé', async () => {
    const db = asUser(ALICE);
    await assertFails(getDoc(doc(db, 'allowedUsers', ALICE.email)));
    await assertFails(setDoc(doc(db, 'allowedUsers', INTRUS.email), {}));
  });

  it('ne laisse pas un intrus s’ajouter lui-même', async () => {
    const db = asUser(INTRUS);
    await assertFails(setDoc(doc(db, 'allowedUsers', INTRUS.email), {}));
  });
});

describe('autres collections', () => {
  it('sont fermées par défaut', async () => {
    const db = asUser(ALICE);
    await assertFails(getDoc(doc(db, 'config/app')));
    await assertFails(setDoc(doc(db, 'config/app'), { x: 1 }));
  });
});
