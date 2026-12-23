/**
 * Textes de la page d'invitation (E4-09, ADR 0024), en fonctions pures : ce que l'invité
 * lit avant d'accepter, et l'explication quand l'invitation ne peut pas servir.
 */

import { LIBELLES_ROLE } from '../../data/collections/collections.models';
import type { EtatInvitation, Invitation } from '../../data/invitations/invitations.models';
import { messageRefus } from '../../data/invitations/invitations.models';

/** Message affiché sur la page : un titre et une phrase d'explication. */
export interface MessageInvitation {
  titre: string;
  detail: string;
}

/** Statut d'une invitation examinée qui ne peut pas être acceptée. */
export type StatutBloquant = Exclude<EtatInvitation, 'valide'> | 'introuvable' | 'dejaMembre';

/** « Mathis t'invite à rejoindre la collection « Zoé » en tant que lecteur. » */
export function phraseInvitation(
  invitation: Pick<Invitation, 'kind' | 'role' | 'collectionName' | 'createdByName'>,
): string {
  const auteur = invitation.createdByName.trim() || "Quelqu'un";
  const nom = `« ${invitation.collectionName} »`;
  if (invitation.kind === 'collection') {
    return `${auteur} t'invite à créer la collection ${nom}.`;
  }
  const role = LIBELLES_ROLE[invitation.role].toLowerCase();
  return `${auteur} t'invite à rejoindre la collection ${nom} en tant que ${role}.`;
}

/** Ce que l'invité pourra faire une fois l'invitation acceptée. */
export function detailRole(invitation: Pick<Invitation, 'role'>): string {
  switch (invitation.role) {
    case 'owner':
      return 'Ce sera ta collection : tu pourras y ajouter tes cartes et inviter ta famille.';
    case 'editor':
      return 'Tu pourras ajouter des cartes et les modifier.';
    case 'viewer':
      return 'Tu pourras regarder les cartes, sans les modifier.';
  }
}

/** « Valable jusqu'au mercredi 30 décembre à 14:05. » (heure de l'appareil) */
export function texteExpiration(expiresAt: Date, fuseau?: string): string {
  const jour = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: fuseau,
  }).format(expiresAt);
  const heure = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: fuseau,
  }).format(expiresAt);
  return `Valable jusqu'au ${jour} à ${heure}.`;
}

const TITRES: Readonly<Record<StatutBloquant, string>> = {
  introuvable: 'Invitation introuvable',
  expiree: 'Invitation expirée',
  utilisee: 'Invitation déjà utilisée',
  dejaMembre: 'Tu fais déjà partie de cette collection',
};

/** Explication d'une invitation qui ne peut pas être acceptée. */
export function messageStatut(statut: StatutBloquant): MessageInvitation {
  if (statut === 'dejaMembre') {
    return { titre: TITRES.dejaMembre, detail: "Pas besoin d'invitation : ouvre-la directement." };
  }
  return { titre: TITRES[statut], detail: messageRefus(statut) };
}
