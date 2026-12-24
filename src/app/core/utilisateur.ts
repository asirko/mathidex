/** Affichage de l'utilisateur connecté dans l'en-tête, en fonctions pures. */

/** Ce que Firebase Auth donne d'un utilisateur, réduit à l'affichage. */
export interface CompteAffiche {
  displayName: string | null;
  email: string | null;
}

/** Nom Google de l'utilisateur, sinon son e-mail, sinon « Mon compte ». */
export function nomUtilisateur(compte: CompteAffiche | null): string {
  return compte?.displayName?.trim() || compte?.email?.trim() || 'Mon compte';
}

/** Initiale affichée dans la pastille : première lettre du nom, en majuscule. */
export function initiale(nom: string): string {
  const premiere = [...nom.trim()][0] ?? '?';
  return premiere.toLocaleUpperCase('fr-FR');
}
