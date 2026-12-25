/**
 * E7-05 — Ajout à la collection de la carte choisie au scan. Fonctions pures.
 *
 * Après le choix de la variante (E7-04), la carte est ajoutée à la collection active ; si
 * elle y est déjà, l'enfant confirme qu'il en a une de plus (ADR 0023). Puis l'écran
 * revient au viseur pour la carte suivante.
 */

import { classerErreurVerification } from '../../../core/acces';
import {
  CollectionCard,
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

/** Temps pendant lequel « Ajoutée ! » reste affiché avant le retour au viseur. */
export const DUREE_CONFIRMATION_MS = 1600;

/**
 * Où en est l'ajout :
 * - `enCours` : écriture en cours ;
 * - `doublon` : la carte a déjà au moins une ligne dans cette version (`lignes`), rien
 *   n'est écrit, l'enfant doit confirmer ; `nouvelle` est la carte qui serait écrite ;
 * - `fait` : la carte est ajoutée (`quantite` 1) ou sa quantité augmentée ;
 * - `erreur` : rien n'est écrit, avec un message à montrer.
 */
export type EtatAjout =
  | { statut: 'enCours' }
  | { statut: 'doublon'; lignes: CollectionCard[]; nouvelle: NouvelleCarte }
  | { statut: 'fait'; quantite: number }
  | { statut: 'erreur'; message: string };

/** Carte à écrire, d'après la carte de l'index et la variante choisies. */
export function nouvelleCarte(
  carte: IndexedCard,
  variant: Variant,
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
    case 'doublon':
      return 'Tu l’as déjà !';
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

export function texteAjout(etat: EtatAjout, nom: string, variant: Variant): TexteAjout {
  const version = LIBELLES_VARIANT[variant];
  switch (etat.statut) {
    case 'enCours':
      return { titre: nom, detail: `${version} — j’ajoute la carte…` };
    case 'doublon':
      return {
        titre: `Tu as déjà ${nom}`,
        detail: `${version}, ${exemplaires(quantiteTotale(etat.lignes))} dans ta collection. En ajouter une ?`,
      };
    case 'fait':
      return etat.quantite <= 1
        ? { titre: 'Ajoutée !', detail: `${nom} — ${version}` }
        : {
            titre: `Tu en as ${etat.quantite} !`,
            detail: `${nom} — ${version}`,
          };
    case 'erreur':
      return { titre: 'La carte n’est pas ajoutée', detail: etat.message };
  }
}

/** Exemplaires de toutes les lignes (ADR 0036). */
export function quantiteTotale(lignes: readonly CollectionCard[]): number {
  return lignes.reduce((n, l) => n + l.quantity, 0);
}

function exemplaires(n: number): string {
  return n > 1 ? `${n} exemplaires` : '1 exemplaire';
}
