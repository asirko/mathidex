/**
 * E7-05 — Ajout à la collection de la carte choisie au scan. Fonctions pures.
 *
 * Après la saisie des exemplaires par version (E7-08), ils sont tous ajoutés à la collection
 * active en une seule écriture, sans autre question : le tableau a déjà montré ce que
 * l'enfant possède (ADR 0052). Puis l'écran revient au viseur pour la carte suivante.
 */

import { classerErreurVerification } from '../../../core/acces';
import {
  DetailsCarte,
  EstimatedPrice,
  LIBELLES_VARIANT,
  Variant,
  detailsDeLaFiche,
} from '../../../data/cartes/collection-card.models';
import { EcritureRefusee, NouvelleCarte } from '../../../data/cartes/collection-repository';
import { prixEstime } from '../../../data/prix/prix-estime';
import { LectureTcgdex } from '../../../data/prix/prix-estime.service';
import { TcgdexCard } from '../../../data/tcgdex/tcgdex.models';
import { IndexedCard } from '../matching/card-index';
import { Exemplaires, totalExemplaires } from '../variante/choix-variante.models';

/** Temps pendant lequel « Ajoutée ! » reste affiché avant le retour au viseur. */
export const DUREE_CONFIRMATION_MS = 1600;

/**
 * Où en est l'ajout :
 * - `enCours` : écriture en cours ;
 * - `fait` : tous les exemplaires sont ajoutés ;
 * - `erreur` : rien n'est écrit, avec un message à montrer.
 */
export type EtatAjout =
  { statut: 'enCours' } | { statut: 'fait' } | { statut: 'erreur'; message: string };

/** Carte à écrire, d'après la carte de l'index, une version et son nombre d'exemplaires. */
export function nouvelleCarte(
  carte: IndexedCard,
  { variant, quantite }: Exemplaires,
  estimatedPrice: EstimatedPrice | null,
  details: DetailsCarte | null = null,
): NouvelleCarte {
  const nouvelle: NouvelleCarte = {
    tcgdexId: carte.id,
    setId: carte.setId,
    localId: carte.localId,
    name: carte.name,
    // URL de base TCGdex, complétée à l'affichage (`urlVignette`) ; vide sans image.
    imageUrl: carte.image?.trim() ?? '',
    variant,
    quantity: quantite,
    estimatedPrice,
  };
  if (details) nouvelle.details = details;
  return nouvelle;
}

/**
 * Prix estimé et détails (ADR 0034) tirés de la fiche TCGdex déjà chargée par le choix de
 * la variante, sans nouvel appel réseau. `undefined` si la fiche n'est pas là : il faut
 * alors la demander.
 */
export function lectureDeLaFiche(
  fiche: TcgdexCard | undefined,
  variant: Variant,
  maintenant: Date,
): LectureTcgdex | undefined {
  return fiche
    ? {
        estimation: prixEstime(fiche.cardmarket, variant, maintenant),
        details: detailsDeLaFiche(fiche),
      }
    : undefined;
}

/** Sans Internet, l'ajout n'est pas tenté (pas de persistance locale tant que E6-06 manque). */
export const PAS_DE_RESEAU =
  'Pas d’Internet : la carte n’est pas ajoutée. Vérifie le Wi-Fi, puis réessaie.';

/** Message d'un ajout raté, en mots d'enfant. */
export function messageErreurAjout(erreur: unknown, enLigne: boolean): string {
  if (erreur instanceof EcritureRefusee) return erreur.message;
  switch (classerErreurVerification(erreur)) {
    case 'refuse':
      return 'Tu n’as pas le droit d’ajouter des cartes à cette collection.';
    case 'reseau':
      return PAS_DE_RESEAU;
    default:
      return enLigne ? 'La carte n’a pas pu être ajoutée. Réessaie.' : PAS_DE_RESEAU;
  }
}

/** Consigne en haut de l'écran pendant l'ajout. */
export function consigneAjout(etat: EtatAjout): string {
  switch (etat.statut) {
    case 'enCours':
      return 'J’ajoute la carte…';
    case 'fait':
      return 'C’est noté !';
    case 'erreur':
      return 'Oups !';
  }
}

/** Texte du panneau d'ajout : un titre court et une ligne de détail. */
export interface TexteAjout {
  titre: string;
  detail: string;
}

export function texteAjout(
  etat: EtatAjout,
  nom: string,
  exemplaires: readonly Exemplaires[],
): TexteAjout {
  const versions = texteExemplaires(exemplaires);
  const total = totalExemplaires(exemplaires);
  switch (etat.statut) {
    case 'enCours':
      return {
        titre: nom,
        detail: `${versions} — j’ajoute ${total > 1 ? 'les cartes' : 'la carte'}…`,
      };
    case 'fait':
      return {
        titre: total > 1 ? `${total} cartes ajoutées !` : 'Ajoutée !',
        detail: `${nom} — ${versions}`,
      };
    case 'erreur':
      return { titre: 'La carte n’est pas ajoutée', detail: etat.message };
  }
}

/** « Holo » pour un seul exemplaire, « 2 Normale, 1 Reverse » pour plusieurs. */
export function texteExemplaires(exemplaires: readonly Exemplaires[]): string {
  const seul = totalExemplaires(exemplaires) === 1;
  return exemplaires
    .map(({ variant, quantite }) =>
      seul ? LIBELLES_VARIANT[variant] : `${quantite} ${LIBELLES_VARIANT[variant]}`,
    )
    .join(', ');
}
