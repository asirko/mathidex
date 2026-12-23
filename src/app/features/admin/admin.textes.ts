/**
 * Textes de la page super-admin (E4-10), en fonctions pures.
 */

import { Invitation, invitationsEnAttente } from '../../data/invitations/invitations.models';

const JOUR_MS = 24 * 60 * 60 * 1000;
const HEURE_MS = 60 * 60 * 1000;

/** « Expire dans 3 jours », « Expire dans 5 heures », « Expire dans moins d'une heure ». */
export function texteExpireDans(expiresAt: Date, maintenant: Date): string {
  const reste = expiresAt.getTime() - maintenant.getTime();
  if (reste <= 0) return 'Expirée';
  if (reste >= JOUR_MS) {
    const jours = Math.floor(reste / JOUR_MS);
    return `Expire dans ${jours} jour${jours > 1 ? 's' : ''}`;
  }
  if (reste >= HEURE_MS) {
    const heures = Math.floor(reste / HEURE_MS);
    return `Expire dans ${heures} heure${heures > 1 ? 's' : ''}`;
  }
  return "Expire dans moins d'une heure";
}

/** Contenu de la feuille de partage du système (`navigator.share`). */
export function donneesPartage(nomCollection: string, lien: string): ShareData {
  return {
    title: 'Invitation Mathidex',
    text: `Je t'invite à créer ta collection « ${nomCollection} » sur Mathidex. Le lien ne sert qu'une fois et expire dans 7 jours.`,
    url: lien,
  };
}

/** Invitations « nouvelle collection » encore utilisables, les plus récentes d'abord. */
export function invitationsCollectionEnAttente(
  invitations: readonly Invitation[],
  maintenant: Date,
): Invitation[] {
  return invitationsEnAttente(invitations, maintenant).filter((i) => i.kind === 'collection');
}
