// Traces de la connexion de test des émulateurs (ADR 0040) : aucune ne doit se trouver
// dans le build de production. Fonctions pures, testées.

/** Chaînes propres à la connexion de test : comptes fictifs, paramètre, libellé. */
export const TRACES_CONNEXION_TEST = [
  '@example.com',
  'compteTest',
  'Comptes de test',
  'google-test-',
];

/** Traces trouvées dans le contenu d'un fichier du build. */
export function tracesDans(contenu) {
  return TRACES_CONNEXION_TEST.filter((trace) => contenu.includes(trace));
}

/** Fichiers du build à lire : le code et les styles livrés au navigateur. */
export function estALire(chemin) {
  return /\.(js|mjs|css|html)$/.test(chemin);
}
