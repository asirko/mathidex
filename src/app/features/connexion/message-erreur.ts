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
 * Message à afficher pour une erreur de connexion Google (code Firebase `auth/…`).
 * L'abandon de la popup n'arrive pas ici : `AuthService.seConnecter` renvoie alors `false`.
 * Le refus d'un compte hors liste blanche relève de E4-03.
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
      return AUTRE;
  }
}
