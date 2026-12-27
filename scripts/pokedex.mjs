// Régénère la liste des Pokémon en français, dans l'ordre du Pokédex national (ADR 0051) :
// `npm run pokedex`, à relancer à la sortie d'une nouvelle génération.
// Source : PokéAPI (données publiques, sans clé).
import { writeFileSync } from 'node:fs';

const SOURCE =
  'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon_species_names.csv';
const FRANCAIS = '5';
const CIBLE = 'src/app/data/pokedex/noms-pokemon.ts';

const reponse = await fetch(SOURCE);
if (!reponse.ok) throw new Error(`Liste des Pokémon illisible : ${reponse.status}`);
const noms = (await reponse.text())
  .split(/\r?\n/)
  .map((ligne) => ligne.split(','))
  .filter(([, langue]) => langue === FRANCAIS)
  .map(([numero, , nom]) => ({ numero: Number(numero), nom }))
  .sort((a, b) => a.numero - b.numero);
const trou = noms.findIndex(({ numero, nom }, i) => numero !== i + 1 || !nom);
if (noms.length < 1025 || trou !== -1) {
  throw new Error(`Liste incomplète (${noms.length} noms, premier trou : ${trou + 1}).`);
}

writeFileSync(
  CIBLE,
  `/**
 * Noms français des Pokémon, dans l'ordre du Pokédex national : le n° 1 est à l'index 0.
 * Fichier généré par \`npm run pokedex\` (ADR 0051), ne pas modifier à la main.
 */
export const NOMS_POKEMON: readonly string[] = [
${noms.map(({ nom }) => `  '${nom.replace(/'/g, "\\'")}',`).join('\n')}
];
`,
);
console.log(`${noms.length} Pokémon écrits dans ${CIBLE}`);
