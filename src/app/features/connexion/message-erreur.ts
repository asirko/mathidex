import { classerErreurVerification } from '../../core/acces';

/** Message d'erreur affiché sur la page de connexion, lisible par un enfant. */
export interface MessageErreur {
  titre: string;
  detail: string;
}

const POPUP_BLOQUEE: MessageErreur = {
  titre: "La fenêtre de connexion n'a pas pu s'ouvrir",
  detail: "Réessaie, ou demande à un parent d'autoriser les fenêtres pour Mathidex.",
};

const PAS_DE_RESEAU: MessageErreur = {
  titre: "Pas d'Internet",
  detail: 'Vérifie le Wi-Fi, puis réessaie.',
};

const AUTRE: MessageErreur = {
  titre: "La connexion n'a pas marché",
  detail: 'Réessaie dans un moment.',
};

/**
 * Message à afficher pour une erreur de connexion Google (code Firebase `auth/…`) ou du
 * contrôle d'accès qui la suit (code Firestore, E4-03). L'abandon de la popup et le refus
 * d'un compte n'arrivent pas ici : `AuthService.seConnecter` renvoie alors `false`.
 */
export function messageErreurConnexion(erreur: unknown): MessageErreur {
  const code = (erreur as { code?: unknown } | null)?.code;
  switch (code) {
    case 'auth/popup-blocked':
    case 'auth/operation-not-supported-in-this-environment':
      return POPUP_BLOQUEE;
    case 'auth/network-request-failed':
    case 'auth/timeout':
      return PAS_DE_RESEAU;
    default:
      return classerErreurVerification(erreur) === 'reseau' ? PAS_DE_RESEAU : AUTRE;
  }
}

/**
 * Compte hors liste blanche (E4-03) : on explique sans rien montrer d'autre que l'e-mail
 * du compte utilisé, pour que l'enfant sache lequel il a choisi.
 */
export function messageCompteNonAutorise(email: string | null): MessageErreur {
  const compte = email ? `Le compte ${email}` : 'Ce compte';
  return {
    titre: 'Ce compte ne peut pas encore entrer dans Mathidex',
    detail: `${compte} n'est pas sur la liste de la famille. Demande à un parent de l'ajouter, puis réessaie.`,
  };
}
