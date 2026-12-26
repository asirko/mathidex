/**
 * Collections partagées (ADR 0017) : `collections/{id}` porte un nom et une table
 * `members` qui associe un uid à un rôle. Créées par invitation du super-admin (ADR 0024),
 * renommées, quittées ou supprimées depuis « Mes collections » (ADR 0045).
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

/** Longueur maximale d'un nom de collection (règle `isShortString`). */
export const LONGUEUR_MAX_NOM = 100;

/** Nom saisi, sans espaces autour ; `null` s'il est vide ou trop long. */
export function nomCollectionValide(saisie: string): string | null {
  const nom = saisie.trim();
  return nom.length > 0 && nom.length <= LONGUEUR_MAX_NOM ? nom : null;
}

/** Vrai si la saisie de confirmation reprend le nom de la collection (casse et espaces ignorés). */
export function confirmeNom(saisie: string, nom: string): boolean {
  const normaliser = (texte: string) =>
    texte.trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
  return normaliser(saisie) !== '' && normaliser(saisie) === normaliser(nom);
}

/** Écritures d'un lot de suppression : des cartes, des invitations, et la collection à la fin. */
export interface LotSuppression {
  cartes: string[];
  invitations: string[];
  collection: boolean;
}

/** Écritures au plus par lot Firestore. */
export const TAILLE_LOT = 500;

/**
 * Découpe la suppression d'une collection (ADR 0045) en lots d'au plus `taille` écritures :
 * invitations en attente et cartes d'abord, la collection dans le dernier lot. Une
 * suppression interrompue laisse ainsi une collection plus petite mais valide.
 */
export function planSuppression(
  cartes: readonly string[],
  invitations: readonly string[],
  taille = TAILLE_LOT,
): LotSuppression[] {
  const ecritures = [
    ...invitations.map((id) => ({ type: 'invitation' as const, id })),
    ...cartes.map((id) => ({ type: 'carte' as const, id })),
  ];
  const lots: LotSuppression[] = [];
  // La collection compte pour une écriture du dernier lot.
  for (let debut = 0; debut < ecritures.length + 1; debut += taille) {
    const tranche = ecritures.slice(debut, debut + taille);
    lots.push({
      cartes: tranche.filter((e) => e.type === 'carte').map((e) => e.id),
      invitations: tranche.filter((e) => e.type === 'invitation').map((e) => e.id),
      collection: debut + taille > ecritures.length,
    });
  }
  return lots;
}
