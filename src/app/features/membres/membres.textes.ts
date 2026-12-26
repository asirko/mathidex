/**
 * Textes de la page « Membres » (E4-11), en fonctions pures.
 */

import { RoleInvite } from '../../data/invitations/invitations.models';

const ROLE_INVITE: Readonly<Record<RoleInvite, string>> = {
  editor: 'éditeur',
  viewer: 'lecteur',
};

/** Contenu de la feuille de partage du système (`navigator.share`). */
export function donneesPartageMembre(
  nomCollection: string,
  role: RoleInvite,
  lien: string,
): ShareData {
  return {
    title: 'Invitation Mathidex',
    text: `Je t'invite dans la collection « ${nomCollection} » sur Mathidex, en ${ROLE_INVITE[role]}. Le lien ne sert qu'une fois et expire dans 7 jours.`,
    url: lien,
  };
}

/** Confirmation avant de donner la collection (ADR 0043). */
export function texteTransfert(nom: string): string {
  return `${nom} deviendra propriétaire. Tu deviendras éditeur et ne pourras plus gérer les membres.`;
}

/** Confirmation avant de retirer un membre. */
export function texteRetrait(nom: string): string {
  return `${nom} ne verra plus la collection. Pour revenir, il lui faudra une nouvelle invitation.`;
}
