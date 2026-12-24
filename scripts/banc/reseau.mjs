// Outils réseau du banc d'essai (E3-16, ADR 0033) : fonctions pures.

/** Adresses IPv4 du PC joignables depuis le réseau local (ni boucle locale, ni APIPA). */
export function adressesLocales(interfaces) {
  return Object.values(interfaces)
    .flat()
    .filter((i) => i && (i.family === 'IPv4' || i.family === 4) && !i.internal)
    .map((i) => i.address)
    .filter((a) => !a.startsWith('169.254.'));
}

/** Premier port libre à partir de `debut`, `libre(port)` étant asynchrone. */
export async function premierPortLibre(debut, libre, essais = 50) {
  for (let port = debut; port < debut + essais; port++) {
    if (await libre(port)) return port;
  }
  throw new Error(`Aucun port libre de ${debut} à ${debut + essais - 1}.`);
}
