import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  deleteField,
  doc,
  DocumentData,
  FieldPath,
  Firestore,
  getDoc,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { versMembres } from '../../src/app/data/membres/membres.models';

// La page « Membres » (E4-11) face aux règles de E4-07 : mêmes opérations que l'adaptateur
// `membres.firebase.ts`. Créer, lister et révoquer les invitations : voir
// invitation-service.rules.spec.ts.

interface Personne {
  uid: string;
  email: string;
}

const OWNER: Personne = { uid: 'owner', email: 'owner@example.com' };
const EDITOR: Personne = { uid: 'editor', email: 'editor@example.com' };
const VIEWER: Personne = { uid: 'viewer', email: 'viewer@example.com' };
/** uid contenant un point : FieldPath le garde comme un seul segment. */
const POINTE: Personne = { uid: 'uid.avec.point', email: 'pointe@example.com' };

const COLLECTION = 'mathis';

let env: RulesTestEnvironment;

function db(personne: Personne): Firestore {
  return env
    .authenticatedContext(personne.uid, { email: personne.email, email_verified: true })
    .firestore();
}

/** Comme `MembresFirestore.lireCollection`. */
async function lireCollection(fs: Firestore): Promise<DocumentData | null> {
  const snap = await getDoc(doc(fs, 'collections', COLLECTION));
  return snap.exists() ? snap.data() : null;
}

/** Comme `MembresFirestore.retirer`. */
function retirer(fs: Firestore, uid: string) {
  return updateDoc(
    doc(fs, 'collections', COLLECTION),
    new FieldPath('members', uid),
    deleteField(),
    new FieldPath('memberNames', uid),
    deleteField(),
  );
}

/** Comme `MembresFirestore.changerRole`. */
function changerRole(fs: Firestore, uid: string, role: 'editor' | 'viewer') {
  return updateDoc(doc(fs, 'collections', COLLECTION), new FieldPath('members', uid), role);
}

/** Comme `MembresFirestore.transferer`. */
function transferer(fs: Firestore, moi: string, a: string) {
  return updateDoc(
    doc(fs, 'collections', COLLECTION),
    new FieldPath('members', a),
    'owner',
    new FieldPath('members', moi),
    'editor',
  );
}

async function ecrireCollection(donnees: DocumentData): Promise<void> {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'collections', COLLECTION), donnees);
  });
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-mathidex-membres-service',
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
    for (const p of [OWNER, EDITOR, VIEWER, POINTE]) {
      await setDoc(doc(fs, 'allowedUsers', p.email), {});
    }
  });
  await ecrireCollection({
    name: 'Mathis',
    members: {
      [OWNER.uid]: 'owner',
      [EDITOR.uid]: 'editor',
      [VIEWER.uid]: 'viewer',
      [POINTE.uid]: 'viewer',
    },
    memberNames: { [OWNER.uid]: 'Papa', [EDITOR.uid]: 'Maman', [VIEWER.uid]: 'Papi' },
  });
});

describe('page Membres face aux règles', () => {
  it('le owner lit ses membres et leurs noms', async () => {
    const donnees = await assertSucceeds(lireCollection(db(OWNER)));
    expect(versMembres(donnees, OWNER.uid).map((m) => [m.nom, m.role, m.moi])).toEqual([
      ['Papa', 'owner', true],
      ['Maman', 'editor', false],
      ['Papi', 'viewer', false],
      ['Sans nom', 'viewer', false],
    ]);
  });

  it('le owner retire un membre, qui ne lit plus la collection', async () => {
    await assertSucceeds(retirer(db(OWNER), VIEWER.uid));
    await assertFails(getDoc(doc(db(VIEWER), 'collections', COLLECTION)));
    const membres = versMembres(await lireCollection(db(OWNER)), OWNER.uid);
    expect(membres.map((m) => m.uid)).toEqual([OWNER.uid, EDITOR.uid, POINTE.uid]);
  });

  it('retire un membre sans nom dans memberNames, à l’uid contenant des points', async () => {
    await assertSucceeds(retirer(db(OWNER), POINTE.uid));
    const donnees = await lireCollection(db(OWNER));
    expect(Object.keys(donnees?.['members'] ?? {})).not.toContain(POINTE.uid);
  });

  it('retire un membre d’une collection sans aucun memberNames', async () => {
    await ecrireCollection({
      name: 'Mathis',
      members: { [OWNER.uid]: 'owner', [EDITOR.uid]: 'editor' },
    });
    await assertSucceeds(retirer(db(OWNER), EDITOR.uid));
  });

  it('le owner change le rôle d’un membre, uid à points compris', async () => {
    await assertSucceeds(changerRole(db(OWNER), VIEWER.uid, 'editor'));
    await assertSucceeds(changerRole(db(OWNER), POINTE.uid, 'editor'));
    await assertSucceeds(changerRole(db(OWNER), EDITOR.uid, 'viewer'));
    const membres = versMembres(await lireCollection(db(OWNER)), OWNER.uid);
    expect(membres.map((m) => [m.uid, m.role])).toEqual([
      [OWNER.uid, 'owner'],
      [VIEWER.uid, 'editor'],
      [POINTE.uid, 'editor'],
      [EDITOR.uid, 'viewer'],
    ]);
  });

  it('le owner ne change pas son propre rôle ; un editor ne change aucun rôle', async () => {
    await assertFails(changerRole(db(OWNER), OWNER.uid, 'editor'));
    await assertFails(changerRole(db(EDITOR), VIEWER.uid, 'editor'));
  });

  it('le owner donne la collection à un membre à l’uid contenant des points', async () => {
    await assertSucceeds(transferer(db(OWNER), OWNER.uid, POINTE.uid));
    const membres = versMembres(await lireCollection(db(OWNER)), OWNER.uid);
    expect(membres.map((m) => [m.uid, m.role])).toEqual([
      [POINTE.uid, 'owner'],
      [EDITOR.uid, 'editor'],
      [OWNER.uid, 'editor'],
      [VIEWER.uid, 'viewer'],
    ]);
  });

  it('le owner ne se retire pas lui-même', async () => {
    await assertFails(retirer(db(OWNER), OWNER.uid));
  });

  it('un editor ou un viewer ne retire personne, pas même lui-même', async () => {
    await assertFails(retirer(db(EDITOR), VIEWER.uid));
    await assertFails(retirer(db(VIEWER), EDITOR.uid));
    await assertFails(retirer(db(VIEWER), VIEWER.uid));
  });

  it('un membre retiré ne retire plus personne', async () => {
    await ecrireCollection({
      name: 'Mathis',
      members: { [EDITOR.uid]: 'editor', [VIEWER.uid]: 'viewer' },
      memberNames: {},
    });
    await assertFails(retirer(db(OWNER), VIEWER.uid));
  });
});
