/**
 * E7-02 — Préparation de l'écran de choix des candidats. Fonctions pures.
 */

import { cardImageUrl, estImageAnglaise } from '../../../data/tcgdex/tcgdex-assets';
import { ParsedCard } from '../card-reader.service';
import { CandidateQuery, CardCandidate } from '../matching/candidate-ranking';
import { IndexedCard } from '../matching/card-index';
import { parseCopyrightYear } from '../parsing/card-text-parser';

/** Candidat prêt à afficher. */
export interface VignetteCandidat {
  carte: IndexedCard;
  /** Image basse définition de TCGdex ; `undefined` si TCGdex n'en a pas. */
  image: string | undefined;
  /** Image de l'édition anglaise, faute de française (ADR 0054). */
  imageAnglaise: boolean;
  extension: string;
  /** Numéro comme imprimé sur la carte : « 58/102 », ou seul sans total connu. */
  numero: string;
}

export function vignetteCandidat({ card, set }: CardCandidate): VignetteCandidat {
  return {
    carte: card,
    image: cardImageUrl(card.image, 'low'),
    imageAnglaise: estImageAnglaise(card.image),
    extension: set.name,
    numero: set.official ? `${card.localId}/${set.official}` : card.localId,
  };
}

/**
 * Requête de candidats à partir d'une lecture : ce que le parser a isolé, plus le texte
 * brut du nom (un nom connu peut s'y cacher dans le bruit) et l'année du copyright, lue
 * dans le texte du bas (elle départage les cartes de l'époque Wizards).
 */
export function requeteCandidats(
  lu: ParsedCard,
  texteNom: string,
  texteBas: string,
): CandidateQuery {
  return {
    ...lu,
    nameText: texteNom.trim(),
    copyrightYear: parseCopyrightYear(texteBas),
  };
}
