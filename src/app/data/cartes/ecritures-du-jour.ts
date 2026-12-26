import { memeJour } from '../prix/rafraichissement-prix';

/**
 * Écritures de lignes permises par jour, par collection et par appareil (ADR 0048), toutes
 * tâches de fond confondues (passage des prix, purge des lignes supprimées) : garde-fou
 * contre le quota Spark de 20 000 écritures par jour, jamais atteint en temps normal.
 */
export const PLAFOND_ECRITURES = 5000;

/** Clé des écritures du jour pour une collection, sur cet appareil. */
export function cleEcrituresDuJour(collectionId: string): string {
  // Nom d'origine gardé (le passage des prix était seul à compter) : un compteur déjà posé
  // aujourd'hui reste valable.
  return `mathidex.prixEcrits.${collectionId}`;
}

/** Lignes déjà écrites aujourd'hui en tâche de fond pour cette collection, sur cet appareil. */
export function lireEcrituresDuJour(collectionId: string, maintenant: Date): number {
  try {
    const { jour, n } =
      JSON.parse(localStorage.getItem(cleEcrituresDuJour(collectionId)) ?? 'null') ?? {};
    return typeof jour === 'string' && typeof n === 'number' && memeJour(new Date(jour), maintenant)
      ? n
      : 0;
  } catch {
    return 0;
  }
}

/** Ajoute `n` écritures au compteur du jour. */
export function ajouterEcrituresDuJour(collectionId: string, maintenant: Date, n: number): void {
  if (n === 0) return;
  try {
    const total = lireEcrituresDuJour(collectionId, maintenant) + n;
    localStorage.setItem(
      cleEcrituresDuJour(collectionId),
      JSON.stringify({ jour: maintenant.toISOString(), n: total }),
    );
  } catch {
    // Stockage indisponible : le plafond ne vaut que pour cette tâche.
  }
}
