/**
 * Collections partagées (ADR 0017) : `collections/{id}` porte un nom et une table
 * `members` qui associe un uid à un rôle. Créées et modifiées à la main dans la console.
 */

/** Rôle d'un membre, en anglais dans les données (l'interface affiche le libellé français). */
export type Role = 'owner' | 'editor' | 'viewer';

/** Tous les rôles valides : la requête « mes collections » filtre sur cette liste. */
export const ROLES: readonly Role[] = ['owner', 'editor', 'viewer'];

/** Collection vue par l'utilisateur courant, avec son propre rôle. */
export interface CollectionPartagee {
  id: string;
  name: string;
  role: Role;
}

export function estRole(valeur: unknown): valeur is Role {
  return typeof valeur === 'string' && (ROLES as readonly string[]).includes(valeur);
}

/** Vrai si ce rôle peut ajouter, modifier ou supprimer des cartes. */
export function peutModifier(role: Role): boolean {
  return role === 'owner' || role === 'editor';
}

/**
 * Convertit un document `collections/{id}` pour l'utilisateur `uid`.
 * `null` si le document est mal formé ou si `uid` n'y a pas de rôle valide.
 */
export function versCollectionPartagee(
  id: string,
  donnees: unknown,
  uid: string,
): CollectionPartagee | null {
  if (typeof donnees !== 'object' || donnees === null) return null;
  const { name, members } = donnees as { name?: unknown; members?: unknown };
  if (typeof members !== 'object' || members === null) return null;
  const role = (members as Record<string, unknown>)[uid];
  if (!estRole(role)) return null;
  return { id, name: typeof name === 'string' && name.trim() ? name : id, role };
}

/** Tri pour l'affichage : par nom, à la française, puis par id. */
export function trierCollections(collections: CollectionPartagee[]): CollectionPartagee[] {
  return [...collections].sort(
    (a, b) =>
      a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }) || a.id.localeCompare(b.id),
  );
}
