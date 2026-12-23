import { Injectable, signal } from '@angular/core';

/**
 * Titre de l'en-tête fixé par la page affichée, quand il dépend de ses données (le nom
 * de la carte sur la fiche, E6-05). Sinon, la coquille prend `data.titre` de la route.
 * La page le remet à `null` en partant.
 */
@Injectable({ providedIn: 'root' })
export class TitreEnteteService {
  readonly titre = signal<string | null>(null);
}
