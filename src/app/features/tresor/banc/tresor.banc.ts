/**
 * `npm run banc:tresor` (ADR 0047, E9-02) : mesure sur le PC le calcul du Trésor pour la
 * collection de référence (50 000 lignes, historique plein) et affiche les médianes. Rien
 * n'est vérifié ici : la mesure qui compte se fait sur la tablette, avec la page « Banc du
 * Trésor » (budget : `BUDGET_CALCUL_MS`).
 */

import { it } from 'vitest';

import { calculerTresor } from '../calculs/calcul-tresor';
import { versEntreeTresor } from '../calculs/entree-tresor';
import {
  LIGNES_PAR_TRANCHE,
  aTransferer,
  depuisColonnes,
  versEntreeColonnes,
  versEntreeColonnesParTranches,
} from '../calcul/entree-colonnes';
import {
  BUDGET_CALCUL_MS,
  LIGNES_REFERENCE,
  genererCollection,
  mediane,
} from './collection-generee';

const CHAUFFE = 3;
const MESURES = 15;

function mesurer(action: () => unknown): { premiere: number; mediane: number } {
  const durees: number[] = [];
  for (let i = 0; i < CHAUFFE + MESURES; i++) {
    const debut = performance.now();
    action();
    durees.push(performance.now() - debut);
  }
  return { premiere: durees[0], mediane: mediane(durees.slice(CHAUFFE)) };
}

const ms = (v: number) => `${v.toFixed(1)} ms`;

it(`Trésor sur ${LIGNES_REFERENCE} lignes`, async () => {
  const maintenant = new Date();
  const cartes = genererCollection(LIGNES_REFERENCE, maintenant);
  const entree = versEntreeTresor(cartes, maintenant);
  const colonnes = () => versEntreeColonnes(cartes, maintenant);

  // Fil de l'interface : conversion en colonnes, puis envoi (tableaux transférés sans copie).
  const conversion = mesurer(colonnes);
  const envoi = mesurer(() => {
    const c = colonnes();
    structuredClone(c, { transfer: aTransferer(c) });
  });
  // Conversion par tranches : la plus longue tranche est le temps où l'écran ne répond pas.
  const tranches: number[] = [];
  for (let m = 0; m < CHAUFFE + MESURES; m++) {
    let top = performance.now();
    let plusLongue = 0;
    await versEntreeColonnesParTranches(cartes, maintenant, async () => {
      const t = performance.now();
      plusLongue = Math.max(plusLongue, t - top);
      await new Promise((r) => setTimeout(r));
      top = performance.now();
    });
    tranches.push(Math.max(plusLongue, performance.now() - top));
  }
  const tranche = { premiere: tranches[0], mediane: mediane(tranches.slice(CHAUFFE)) };

  // Worker : reconstitution des lignes, puis calcul.
  const recue = colonnes();
  const reconstitution = mesurer(() => depuisColonnes(recue));
  const calcul = mesurer(() => calculerTresor(entree));
  // Pour mémoire : copier les objets tels quels, ce qu'E9-02 évite.
  const copieObjets = mesurer(() => structuredClone(entree));

  console.table({
    'conversion en colonnes (interface)': { première: ms(conversion.premiere), médiane: ms(conversion.mediane) },
    'conversion + envoi (interface)': { première: ms(envoi.premiere), médiane: ms(envoi.mediane) },
    [`plus longue tranche de ${LIGNES_PAR_TRANCHE} lignes (interface)`]: { première: ms(tranche.premiere), médiane: ms(tranche.mediane) },
    'reconstitution (worker)': { première: ms(reconstitution.premiere), médiane: ms(reconstitution.mediane) },
    'calcul (worker)': { première: ms(calcul.premiere), médiane: ms(calcul.mediane) },
    'pour mémoire : copie des objets': { première: ms(copieObjets.premiere), médiane: ms(copieObjets.mediane) },
  });
  console.log(
    `Budget du calcul sur la tablette : ${BUDGET_CALCUL_MS} ms. ` +
      'Sur le PC, compter une tablette 3 à 5 fois plus lente ; mesurer sur la page « Banc du Trésor ».',
  );
});
