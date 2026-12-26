/**
 * Libellés accessibles des graphiques (E9-04, ADR 0047) : ce qu'un lecteur d'écran annonce
 * à la place du dessin, valeurs comprises. Fonctions pures.
 */

import { formaterEuros } from '../../collection/collection-vue';
import { Format, PointDate, valeurSure } from './graphiques-geometrie';

const jour = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const nombres = new Intl.NumberFormat('fr-FR');

/** Nombre à la française : « 1 234 ». */
export function formaterNombre(n: number): string {
  return nombres.format(n);
}

/** Message d'un graphique sans donnée, affiché et annoncé. */
export const SANS_DONNEES = 'Pas encore de données';

/**
 * Libellé de la courbe : le premier et le dernier point, et le plus haut s'il est ailleurs.
 * (52 points lus un à un ne diraient rien à personne.)
 */
export function libelleCourbe(titre: string, points: readonly PointDate[]): string {
  const tries = points
    .filter((p) => Number.isFinite(p.date.getTime()))
    .map((p) => ({ date: p.date, valeur: valeurSure(p.valeur) }))
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  if (!tries.length) {
    return `${titre} : ${SANS_DONNEES.toLowerCase()}`;
  }
  const dire = (p: PointDate) => `${formaterEuros(p.valeur)} le ${jour.format(p.date)}`;
  const premier = tries[0];
  const dernier = tries[tries.length - 1];
  if (tries.length === 1) {
    return `${titre} : ${dire(premier)}`;
  }
  const plusHaut = tries.reduce((a, b) => (b.valeur > a.valeur ? b : a));
  const sommet =
    plusHaut !== premier && plusHaut !== dernier ? `, au plus haut ${dire(plusHaut)}` : '';
  return `${titre} : de ${dire(premier)} à ${dire(dernier)}${sommet}`;
}

/** Libellé de barres : chaque catégorie et sa valeur, dans l'ordre. */
export function libelleBarres(
  titre: string,
  barres: readonly { libelle: string; valeur: number }[],
  format: Format,
): string {
  if (!barres.length) {
    return `${titre} : ${SANS_DONNEES.toLowerCase()}`;
  }
  return `${titre} : ${barres.map((b) => `${b.libelle} ${format(valeurSure(b.valeur))}`).join(', ')}`;
}
