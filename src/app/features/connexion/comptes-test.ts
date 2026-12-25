/**
 * Comptes fictifs du seed des émulateurs, alignés sur `scripts/seed-emulators.mjs` (même
 * uid, même e-mail). Importé seulement par la connexion de test (ADR 0040) : jamais dans
 * le build de production.
 */
export interface CompteTest {
  /** Valeur de `?compteTest=`. */
  id: string;
  uid: string;
  nom: string;
  email: string;
}

export const COMPTES_TEST: readonly CompteTest[] = [
  { id: 'proprietaire', uid: 'test-proprietaire', nom: 'Propriétaire Test', email: 'proprietaire@example.com' },
  { id: 'lecteur', uid: 'test-lecteur', nom: 'Lecteur Test', email: 'lecteur@example.com' },
  { id: 'intrus', uid: 'test-intrus', nom: 'Intrus Test', email: 'intrus@example.com' },
];

/**
 * Jeton Google non signé du compte, en JSON : seul l'émulateur Auth l'accepte. Il retrouve
 * le compte du seed par son identifiant Google (`rawId` : `google-<uid>`).
 */
export function jetonTest(compte: CompteTest): string {
  return JSON.stringify({
    sub: `google-${compte.uid}`,
    email: compte.email,
    email_verified: true,
    name: compte.nom,
  });
}
