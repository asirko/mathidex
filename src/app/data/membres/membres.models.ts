/**
 * Membres d'une collection (E4-11, ADR 0024) : `members` (uid → rôle) et `memberNames`
 * (uid → nom affiché) de `collections/{id}`. Fonctions pures, sans Angular ni Firebase.
 */

import { Role, estRole } from '../collections/collections.models';
import { Invitation, RoleInvite, invitationsEnAttente } from '../invitations/invitations.models';

/** Membre d'une collection, vu par l'utilisateur courant. */
export interface Membre {
  uid: string;
  /** `memberNames.<uid>`, sinon « Sans nom » (membre ajouté à la main dans la console). */
  nom: string;
  role: Role;
  /** C'est l'utilisateur courant. */
  moi: boolean;
}

/** Nom d'un membre dont `memberNames` ne dit rien. */
export const NOM_INCONNU = 'Sans nom';

const ORDRE_ROLE: Readonly<Record<Role, number>> = { owner: 0, editor: 1, viewer: 2 };

/**
 * Membres d'un document `collections/{id}`, pour `uidCourant` : propriétaire d'abord, puis
 * éditeurs, puis lecteurs, chacun par nom à la française. Les entrées au rôle inconnu sont
 * ignorées ; un document mal formé donne une liste vide.
 */
export function versMembres(donnees: unknown, uidCourant: string): Membre[] {
  if (typeof donnees !== 'object' || donnees === null) return [];
  const { members, memberNames } = donnees as { members?: unknown; memberNames?: unknown };
  if (typeof members !== 'object' || members === null) return [];
  const noms =
    typeof memberNames === 'object' && memberNames !== null
      ? (memberNames as Record<string, unknown>)
      : {};
  const membres: Membre[] = [];
  for (const [uid, role] of Object.entries(members as Record<string, unknown>)) {
    if (!estRole(role)) continue;
    const nom = noms[uid];
    membres.push({
      uid,
      nom: typeof nom === 'string' && nom.trim() ? nom.trim() : NOM_INCONNU,
      role,
      moi: uid === uidCourant,
    });
  }
  return membres.sort(
    (a, b) =>
      ORDRE_ROLE[a.role] - ORDRE_ROLE[b.role] ||
      a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }) ||
      a.uid.localeCompare(b.uid),
  );
}

/**
 * Le propriétaire peut retirer ce membre : jamais lui-même ni un autre `owner` (les règles
 * refusent de se retirer ; un second `owner` n'existe pas, mais on ne le retire pas d'ici).
 */
export function peutRetirer(membre: Membre): boolean {
  return !membre.moi && membre.role !== 'owner';
}

/**
 * Le propriétaire peut changer le rôle de ce membre entre éditeur et lecteur (ADR 0039) :
 * jamais le sien ni celui d'un `owner` (le transfert de propriété est une autre affaire).
 */
export function peutChangerRole(membre: Membre): membre is Membre & { role: RoleInvite } {
  return !membre.moi && (membre.role === 'editor' || membre.role === 'viewer');
}

/**
 * Le propriétaire peut donner la collection à ce membre (ADR 0043) : tout autre membre,
 * éditeur ou lecteur.
 */
export function peutRecevoirPropriete(membre: Membre): boolean {
  return peutChangerRole(membre);
}

/** Invitations « member » encore utilisables pour la collection `collectionId`. */
export function invitationsMembresEnAttente(
  invitations: readonly Invitation[],
  collectionId: string,
  maintenant: Date,
): Invitation[] {
  return invitationsEnAttente(invitations, maintenant).filter(
    (i) => i.kind === 'member' && i.collectionId === collectionId,
  );
}

/** Rôles proposés à l'invitation, avec leur explication. */
export const ROLES_INVITATION: readonly { role: RoleInvite; libelle: string; aide: string }[] = [
  { role: 'editor', libelle: 'Éditeur', aide: 'Peut ajouter et retirer des cartes.' },
  { role: 'viewer', libelle: 'Lecteur', aide: 'Peut seulement regarder la collection.' },
];
