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
  Firestore,
  getDoc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

// Voir docs/adr/0017-collections-et-membres.md
interface Personne {
  uid: string;
  email: string;
}

const OWNER: Personne = { uid: 'owner', email: 'owner@example.com' };
const EDITOR: Personne = { uid: 'editor', email: 'editor@example.com' };
const VIEWER: Personne = { uid: 'viewer', email: 'viewer@example.com' };
/** Dans la liste blanche, mais membre d'aucune collection de test (sauf la sienne). */
const NON_MEMBRE: Personne = { uid: 'non-membre', email: 'non-membre@example.com' };
/** Membre (editor) de la collection, mais absent de la liste blanche. */
const HORS_LISTE: Personne = { uid: 'hors-liste', email: 'hors-liste@example.com' };

const ROLES = ['owner', 'editor', 'viewer'];
const COLLECTION = 'mathis';
const AUTRE_COLLECTION = 'autre';
const CARTE = `collections/${COLLECTION}/cards/c1`;
const NOUVELLE_CARTE = `collections/${COLLECTION}/cards/c2`;

let env: RulesTestEnvironment;

type Contexte = () => Firestore;

function connecte(personne: Personne, emailVerifie = true): Contexte {
  return () =>
    env
      .authenticatedContext(personne.uid, { email: personne.email, email_verified: emailVerifie })
      .firestore();
}

const anonyme: Contexte = () => env.unauthenticatedContext().firestore();

/** Requête « mes collections » telle que l'app la fait. */
function mesCollections(db: Firestore, uid: string) {
  return query(collection(db, 'collections'), where(`members.${uid}`, 'in', ROLES));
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
    for (const p of [OWNER, EDITOR, VIEWER, NON_MEMBRE]) {
      await setDoc(doc(db, 'allowedUsers', p.email), {});
    }
    await setDoc(doc(db, 'collections', COLLECTION), {
      name: 'Mathis',
      members: {
        [OWNER.uid]: 'owner',
        [EDITOR.uid]: 'editor',
        [VIEWER.uid]: 'viewer',
        [HORS_LISTE.uid]: 'editor',
      },
    });
    await setDoc(doc(db, 'collections', AUTRE_COLLECTION), {
      name: 'Autre',
      members: { [NON_MEMBRE.uid]: 'owner', [VIEWER.uid]: 'viewer' },
    });
    await setDoc(doc(db, CARTE), { name: 'Pikachu', quantity: 1 });
  });
});

/** Ce que chaque profil peut faire sur la collection « Mathis » et ses cartes. */
const MATRICE: {
  profil: string;
  ctx: Contexte;
  uid: string;
  /** Passe `isAllowed()` : connecté, e-mail vérifié, en liste blanche. */
  autorise: boolean;
  /** Membre de « Mathis » (lecture). */
  lit: boolean;
  ecritCartes: boolean;
}[] = [
  {
    profil: 'non connecté',
    ctx: anonyme,
    uid: OWNER.uid,
    autorise: false,
    lit: false,
    ecritCartes: false,
  },
  {
    profil: 'e-mail non vérifié (owner)',
    ctx: connecte(OWNER, false),
    uid: OWNER.uid,
    autorise: false,
    lit: false,
    ecritCartes: false,
  },
  {
    profil: 'hors liste blanche (membre editor)',
    ctx: connecte(HORS_LISTE),
    uid: HORS_LISTE.uid,
    autorise: false,
    lit: false,
    ecritCartes: false,
  },
  {
    profil: 'non-membre en liste blanche',
    ctx: connecte(NON_MEMBRE),
    uid: NON_MEMBRE.uid,
    autorise: true,
    lit: false,
    ecritCartes: false,
  },
  {
    profil: 'viewer',
    ctx: connecte(VIEWER),
    uid: VIEWER.uid,
    autorise: true,
    lit: true,
    ecritCartes: false,
  },
  {
    profil: 'editor',
    ctx: connecte(EDITOR),
    uid: EDITOR.uid,
    autorise: true,
    lit: true,
    ecritCartes: true,
  },
  {
    profil: 'owner',
    ctx: connecte(OWNER),
    uid: OWNER.uid,
    autorise: true,
    lit: true,
    ecritCartes: true,
  },
];

const attendu = (ok: boolean) => (ok ? assertSucceeds : assertFails);

describe.each(MATRICE)('$profil', ({ ctx, uid, autorise, lit, ecritCartes }) => {
  it(`${lit ? 'lit' : 'ne lit pas'} la collection`, async () => {
    await attendu(lit)(getDoc(doc(ctx(), 'collections', COLLECTION)));
  });

  // Renommer, quitter et supprimer (ADR 0045) : voir invitations.rules.spec.ts.
  it('ne se donne aucun rôle ni ne crée de collection', async () => {
    const db = ctx();
    await assertFails(
      updateDoc(doc(db, 'collections', COLLECTION), { [`members.${uid}`]: 'owner' }),
    );
    await assertFails(
      setDoc(doc(db, 'collections', 'nouvelle'), { name: 'X', members: { [uid]: 'owner' } }),
    );
  });

  it(`${autorise ? 'liste' : 'ne liste pas'} « mes collections » (requête filtrée)`, async () => {
    const resultat = await attendu(autorise)(getDocs(mesCollections(ctx(), uid)));
    if (autorise) {
      const ids = resultat.docs.map((d) => d.id);
      expect(ids.includes(COLLECTION)).toBe(lit);
    }
  });

  it('ne liste pas toutes les collections (requête non filtrée)', async () => {
    await assertFails(getDocs(collection(ctx(), 'collections')));
  });

  it(`${lit ? 'lit' : 'ne lit pas'} les cartes`, async () => {
    const db = ctx();
    await attendu(lit)(getDoc(doc(db, CARTE)));
    await attendu(lit)(getDocs(collection(db, `collections/${COLLECTION}/cards`)));
  });

  it(`${ecritCartes ? 'crée, modifie et supprime' : 'ne crée, ne modifie ni ne supprime'} des cartes`, async () => {
    const db = ctx();
    await attendu(ecritCartes)(
      setDoc(doc(db, NOUVELLE_CARTE), { name: 'Bulbizarre', updatedAt: serverTimestamp() }),
    );
    await attendu(ecritCartes)(
      updateDoc(doc(db, CARTE), { quantity: 2, updatedAt: serverTimestamp() }),
    );
    await attendu(ecritCartes)(
      updateDoc(doc(db, CARTE), { deletedAt: serverTimestamp(), updatedAt: serverTimestamp() }),
    );
  });

  it(`${autorise && uid === OWNER.uid ? 'efface' : 'n’efface pas'} une carte pour de bon`, async () => {
    await attendu(autorise && uid === OWNER.uid)(deleteDoc(doc(ctx(), CARTE)));
  });

  it("n'accède pas à allowedUsers", async () => {
    const db = ctx();
    await assertFails(getDoc(doc(db, 'allowedUsers', OWNER.email)));
    await assertFails(getDocs(collection(db, 'allowedUsers')));
    await assertFails(setDoc(doc(db, 'allowedUsers', HORS_LISTE.email), {}));
    await assertFails(deleteDoc(doc(db, 'allowedUsers', OWNER.email)));
  });
});

describe('horodatage des cartes (ADR 0049)', () => {
  const db = () => connecte(OWNER)();
  const horodate = () => ({ updatedAt: serverTimestamp() });

  it('refuse une création ou une modification sans updatedAt', async () => {
    await assertFails(setDoc(doc(db(), NOUVELLE_CARTE), { name: 'Bulbizarre' }));
    await assertFails(updateDoc(doc(db(), CARTE), { quantity: 2 }));
  });

  it('refuse un updatedAt choisi par l’appareil', async () => {
    const date = { updatedAt: new Date() };
    await assertFails(setDoc(doc(db(), NOUVELLE_CARTE), { name: 'Bulbizarre', ...date }));
    await assertFails(updateDoc(doc(db(), CARTE), { quantity: 2, ...date }));
  });

  it('accepte un incrément horodaté par le serveur', async () => {
    await assertSucceeds(updateDoc(doc(db(), CARTE), { quantity: increment(1), ...horodate() }));
  });

  it('accepte un lot horodaté, refuse le lot entier si une ligne ne l’est pas', async () => {
    const fs = db();
    const bon = writeBatch(fs);
    bon.update(doc(fs, CARTE), { estimatedPrice: null, ...horodate() });
    bon.set(doc(fs, NOUVELLE_CARTE), { name: 'Bulbizarre', ...horodate() });
    await assertSucceeds(bon.commit());

    const mauvais = writeBatch(fs);
    mauvais.update(doc(fs, CARTE), { estimatedPrice: null, ...horodate() });
    mauvais.update(doc(fs, NOUVELLE_CARTE), { estimatedPrice: null });
    await assertFails(mauvais.commit());
  });

  it('efface sans updatedAt', async () => {
    await assertSucceeds(deleteDoc(doc(db(), CARTE)));
  });
});

describe('suppression logique des cartes (ADR 0049)', () => {
  const db = () => connecte(EDITOR)();
  const horodate = () => ({ updatedAt: serverTimestamp() });
  const supprimer = () =>
    updateDoc(doc(db(), CARTE), { deletedAt: serverTimestamp(), ...horodate() });

  it('marque une ligne supprimée à l’heure du serveur', async () => {
    await assertSucceeds(supprimer());
  });

  it('refuse une date de suppression choisie par l’appareil', async () => {
    await assertFails(updateDoc(doc(db(), CARTE), { deletedAt: new Date(), ...horodate() }));
  });

  it('refuse une ligne créée déjà supprimée', async () => {
    await assertFails(
      setDoc(doc(db(), NOUVELLE_CARTE), {
        name: 'Bulbizarre',
        deletedAt: serverTimestamp(),
        ...horodate(),
      }),
    );
  });

  it('ne laisse ni annuler ni redater une suppression', async () => {
    await assertSucceeds(supprimer());
    await assertFails(updateDoc(doc(db(), CARTE), { deletedAt: deleteField(), ...horodate() }));
    await assertFails(updateDoc(doc(db(), CARTE), { deletedAt: serverTimestamp(), ...horodate() }));
    await assertSucceeds(updateDoc(doc(db(), CARTE), { quantity: 3, ...horodate() }));
  });

  it('cherche les lignes supprimées avant une date', async () => {
    await assertSucceeds(supprimer());
    const owner = connecte(OWNER)();
    const snap = await assertSucceeds(
      getDocs(
        query(
          collection(owner, `collections/${COLLECTION}/cards`),
          where('deletedAt', '<', new Date(Date.now() + 60_000)),
        ),
      ),
    );
    expect(snap.docs.map((d) => d.id)).toEqual(['c1']);
  });
});

describe('« mes collections »', () => {
  it('renvoie exactement les collections dont on est membre', async () => {
    const snap = await getDocs(mesCollections(connecte(VIEWER)(), VIEWER.uid));
    expect(snap.docs.map((d) => d.id).sort()).toEqual([AUTRE_COLLECTION, COLLECTION]);
  });

  it('renvoie une liste vide à un utilisateur autorisé sans collection', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'allowedUsers', 'seul@example.com'), {});
    });
    const db = connecte({ uid: 'seul', email: 'seul@example.com' })();
    const snap = await assertSucceeds(getDocs(mesCollections(db, 'seul')));
    expect(snap.empty).toBe(true);
  });

  it('accepte un filtre sur un seul rôle (ex. les collections dont on est owner)', async () => {
    const db = connecte(OWNER)();
    await assertSucceeds(
      getDocs(query(collection(db, 'collections'), where(`members.${OWNER.uid}`, '==', 'owner'))),
    );
  });

  it("refuse de lister les collections d'un autre uid", async () => {
    await assertFails(getDocs(mesCollections(connecte(NON_MEMBRE)(), VIEWER.uid)));
  });

  it('refuse un filtre qui ne garantit pas un rôle valide', async () => {
    const db = connecte(OWNER)();
    await assertFails(
      getDocs(query(collection(db, 'collections'), where(`members.${OWNER.uid}`, '!=', null))),
    );
    await assertFails(getDocs(query(collection(db, 'collections'), where('name', '==', 'Mathis'))));
  });

  it('refuse une requête filtrée hors liste blanche ou avec un e-mail non vérifié', async () => {
    await assertFails(getDocs(mesCollections(connecte(HORS_LISTE)(), HORS_LISTE.uid)));
    await assertFails(getDocs(mesCollections(connecte(OWNER, false)(), OWNER.uid)));
  });
});

describe('cartes', () => {
  it("un editor ne touche pas aux cartes d'une collection dont il n'est pas membre", async () => {
    const db = connecte(EDITOR)();
    await assertFails(getDoc(doc(db, `collections/${AUTRE_COLLECTION}/cards/x`)));
    await assertFails(setDoc(doc(db, `collections/${AUTRE_COLLECTION}/cards/x`), { name: 'x' }));
  });

  it("un viewer d'une collection n'écrit pas dedans, même s'il est owner d'une autre", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'collections', 'celle-du-viewer'), {
        name: 'Viewer',
        members: { [VIEWER.uid]: 'owner' },
      });
    });
    const db = connecte(VIEWER)();
    await assertFails(setDoc(doc(db, NOUVELLE_CARTE), { name: 'x', updatedAt: serverTimestamp() }));
    await assertSucceeds(
      setDoc(doc(db, 'collections/celle-du-viewer/cards/c1'), {
        name: 'Carapuce',
        updatedAt: serverTimestamp(),
      }),
    );
  });

  it("refuse tout sur les cartes d'une collection qui n'existe pas", async () => {
    const db = connecte(OWNER)();
    await assertFails(getDoc(doc(db, 'collections/inconnue/cards/c1')));
    await assertFails(setDoc(doc(db, 'collections/inconnue/cards/c1'), { name: 'x' }));
  });

  it('refuse un rôle inconnu dans members', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'collections', 'bizarre'), {
        name: 'Bizarre',
        members: { [OWNER.uid]: 'admin' },
      });
    });
    const db = connecte(OWNER)();
    await assertFails(getDoc(doc(db, 'collections', 'bizarre')));
    await assertFails(setDoc(doc(db, 'collections/bizarre/cards/c1'), { name: 'x' }));
  });
});

describe('casse de l’e-mail', () => {
  it("ignore la casse de l'e-mail du jeton (liste blanche en minuscules)", async () => {
    const db = connecte({ uid: OWNER.uid, email: 'Owner@Example.COM' })();
    await assertSucceeds(getDoc(doc(db, 'collections', COLLECTION)));
    await assertSucceeds(getDocs(mesCollections(db, OWNER.uid)));
    await assertSucceeds(
      setDoc(doc(db, NOUVELLE_CARTE), { name: 'Bulbizarre', updatedAt: serverTimestamp() }),
    );
  });

  it('ne retrouve pas un document allowedUsers saisi avec des majuscules', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'allowedUsers', 'Majuscules@Example.com'), {});
      await setDoc(doc(ctx.firestore(), 'collections', 'maj'), {
        name: 'Maj',
        members: { maj: 'owner' },
      });
    });
    const db = connecte({ uid: 'maj', email: 'Majuscules@Example.com' })();
    await assertFails(getDoc(doc(db, 'collections', 'maj')));
  });
});

describe('autres chemins', () => {
  it("l'ancien chemin users/{uid} est fermé, même pour soi", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `users/${OWNER.uid}/cards/c1`), { name: 'Pikachu' });
    });
    const db = connecte(OWNER)();
    await assertFails(getDoc(doc(db, `users/${OWNER.uid}/cards/c1`)));
    await assertFails(setDoc(doc(db, `users/${OWNER.uid}/cards/c2`), { name: 'x' }));
  });

  it('les autres collections sont fermées par défaut', async () => {
    const db = connecte(OWNER)();
    await assertFails(getDoc(doc(db, 'config/app')));
    await assertFails(setDoc(doc(db, 'config/app'), { x: 1 }));
  });
});
