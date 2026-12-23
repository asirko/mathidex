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

/** Libellé français d'un rôle. */
export const LIBELLES_ROLE: Readonly<Record<Role, string>> = {
  owner: 'Propriétaire',
  editor: 'Éditeur',
  viewer: 'Lecteur',
};

/**
 * Collection à ouvrir (ADR 0017) : celle retenue pour cette session si elle est toujours
 * accessible (rechargement de la page), sinon celle dont on est `owner`, sinon la seule.
 * `null` : il faut choisir (plusieurs collections) ou il n'y en a aucune.
 */
export function collectionAOuvrir(
  collections: readonly CollectionPartagee[],
  idRetenu: string | null,
): CollectionPartagee | null {
  const retenue = idRetenu === null ? undefined : collections.find((c) => c.id === idRetenu);
  return (
    retenue ??
    collections.find((c) => c.role === 'owner') ??
    (collections.length === 1 ? collections[0] : null)
  );
}

/**
 * Bandeau quand la collection ouverte n'est pas la sienne : « Tu modifies la collection de
 * Mathis » (`editor`) ou « Tu regardes la collection de Mathis » (`viewer`) ; `null` pour
 * le propriétaire.
 */
export function texteBandeau(collection: CollectionPartagee | null): string | null {
  if (!collection || collection.role === 'owner') return null;
  const verbe = collection.role === 'editor' ? 'modifies' : 'regardes';
  return `Tu ${verbe} la collection de ${collection.name}`;
}
