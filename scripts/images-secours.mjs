// Régénère la table des images de secours de pokemontcg.io (ADR 0056) : `npm run
// images-secours`, à relancer quand une extension sans image chez TCGdex vient de sortir.
// Sources publiques, sans clé : l'API de TCGdex et le dépôt GitHub de pokemontcg.io.
//
// N'y entre qu'une carte sans image chez TCGdex, en français comme en anglais, dont le numéro
// ET le nom anglais sont les mêmes des deux côtés, et dont l'image répond vraiment.
import { writeFileSync } from 'node:fs';

const TCGDEX = 'https://api.tcgdex.net/v2';
const DONNEES = 'https://raw.githubusercontent.com/PokemonTCG/pokemon-tcg-data/master/cards/en';
const IMAGES = 'https://images.pokemontcg.io';
const CIBLE = 'src/app/data/tcgdex/images-pokemontcg.ts';
const EN_PARALLELE = 8;

/** Extension TCGdex → extension pokemontcg.io, pour celles qui ont des cartes sans image. */
const EXTENSIONS = {
  '2011bw': 'mcd11',
  '2012bw': 'mcd12',
  '2014xy': 'mcd14',
  '2015xy': 'mcd15',
  '2016xy': 'mcd16',
  '2017sm': 'mcd17',
  '2021swsh': 'mcd21',
  '2022swsh': 'mcd22',
  cel25: 'cel25',
  ecard2: 'ecard2',
  exu: 'ex10',
  hgssp: 'hsp',
  'sm3.5': 'sm35',
  'sm7.5': 'sm75',
  smp: 'smp',
  sve: 'sve',
  svp: 'svp',
  'swsh4.5sv': 'swsh45sv',
  swsh9tg: 'swsh9tg',
  swsh10tg: 'swsh10tg',
  swsh11tg: 'swsh11tg',
  swsh12tg: 'swsh12tg',
  'swsh12.5gg': 'swsh12pt5gg',
  swshp: 'swshp',
  'tk-ex-latia': 'tk1a',
  'tk-ex-latio': 'tk1b',
  'tk-ex-m': 'tk2b',
  'tk-ex-p': 'tk2a',
};

async function lireJson(url) {
  const reponse = await fetch(url);
  if (!reponse.ok) throw new Error(`${url} illisible : ${reponse.status}`);
  return reponse.json();
}

/** `H01` et `H1`, `001` et `1` : le même numéro. */
const numeroSimple = (n) => n.toUpperCase().replace(/\d+/g, (c) => String(Number(c)));

/** Nom sans accent, casse ni ponctuation ; « Basic Grass Energy » vaut « Grass Energy ». */
const nomSimple = (nom) =>
  nom
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .replace(/^basic(?=.*energy$)/, '');

const [francaises, anglaises] = await Promise.all([
  lireJson(`${TCGDEX}/fr/cards`),
  lireJson(`${TCGDEX}/en/cards`),
]);
const enAnglais = new Map(anglaises.map((c) => [c.id, c]));

const trouvees = [];
for (const [extension, autre] of Object.entries(EXTENSIONS)) {
  const parNumero = new Map(
    (await lireJson(`${DONNEES}/${autre}.json`)).map((c) => [numeroSimple(c.number), c]),
  );
  for (const carte of francaises) {
    const anglaise = enAnglais.get(carte.id);
    if (carte.id !== `${extension}-${carte.localId}` || carte.image) continue;
    if (!anglaise || anglaise.image) continue;
    const jumelle = parNumero.get(numeroSimple(carte.localId));
    if (!jumelle || nomSimple(jumelle.name) !== nomSimple(anglaise.name)) continue;
    trouvees.push({ extension, autre, localId: carte.localId, numero: jumelle.number });
  }
}

/** Vrai si la petite et la grande image existent (une image absente répond 404). */
async function imagesPresentes({ autre, numero }) {
  for (const suffixe of ['.png', '_hires.png']) {
    const url = `${IMAGES}/${autre}/${numero}${suffixe}`;
    const { status } = await fetch(url, { method: 'HEAD' });
    if (status === 404) return false;
    if (status !== 200) throw new Error(`${url} : réponse ${status}`);
  }
  return true;
}

const presentes = [];
for (let i = 0; i < trouvees.length; i += EN_PARALLELE) {
  const lot = trouvees.slice(i, i + EN_PARALLELE);
  const verdicts = await Promise.all(lot.map(imagesPresentes));
  presentes.push(...lot.filter((_, j) => verdicts[j]));
}
if (presentes.length < 700) {
  throw new Error(`Seulement ${presentes.length} images trouvées : table laissée telle quelle.`);
}

const lignes = Object.entries(EXTENSIONS).flatMap(([extension, autre]) => {
  const cartes = presentes.filter((c) => c.extension === extension);
  if (cartes.length === 0) return [];
  const numeros = cartes
    .map(({ localId, numero }) => (localId === numero ? localId : `${localId}:${numero}`))
    .join(' ');
  return [`  '${extension}': ['${autre}', '${numeros}'],`];
});

writeFileSync(
  CIBLE,
  `/**
 * Images de pokemontcg.io pour les cartes que TCGdex n'illustre ni en français ni en anglais.
 * Fichier généré par \`npm run images-secours\` (ADR 0056), ne pas modifier à la main.
 *
 * Extension TCGdex → extension pokemontcg.io et numéros des cartes, séparés par des espaces ;
 * \`H01:H1\` quand le numéro s'écrit autrement là-bas.
 */
/* prettier-ignore */
export const IMAGES_POKEMONTCG: Readonly<Record<string, readonly [string, string]>> = {
${lignes.join('\n')}
};
`,
);
console.log(`${presentes.length} images écrites dans ${CIBLE} (${trouvees.length} candidates)`);
