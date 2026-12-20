import { DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';

export type Theme = 'clair' | 'sombre';

/** Clé du choix mémorisé sur l'appareil, lue aussi par le script de `index.html`. */
export const CLE_THEME = 'mathidex-theme';

/** Couleur de la barre du navigateur selon le thème (= `--fond`). */
const COULEUR_BARRE: Record<Theme, string> = { sombre: '#0e1020', clair: '#f3f4f9' };

/** Valide une valeur lue dans le stockage : tout ce qui n'est pas un thème vaut « aucun choix ». */
export function lireChoixTheme(valeur: string | null): Theme | null {
  return valeur === 'clair' || valeur === 'sombre' ? valeur : null;
}

/**
 * Thème de l'appli (ADR 0011) : suit l'appareil (`prefers-color-scheme`) tant que
 * l'enfant n'a rien choisi ; le bouton force clair ou sombre, choix mémorisé sur l'appareil.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly requeteClair = this.document.defaultView?.matchMedia?.(
    '(prefers-color-scheme: light)',
  );
  private readonly appareilClair = signal(this.requeteClair?.matches ?? false);

  /** Thème forcé par l'utilisateur, ou `null` pour suivre l'appareil. */
  readonly choix = signal<Theme | null>(lireChoixTheme(this.lireStockage()));
  /** Thème affiché. */
  readonly actif = computed<Theme>(
    () => this.choix() ?? (this.appareilClair() ? 'clair' : 'sombre'),
  );

  constructor() {
    this.requeteClair?.addEventListener('change', (e) => this.appareilClair.set(e.matches));

    effect(() => {
      const racine = this.document.documentElement;
      const choix = this.choix();
      if (choix) racine.dataset['theme'] = choix;
      else delete racine.dataset['theme'];
      this.document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', COULEUR_BARRE[this.actif()]);
    });
  }

  basculer(): void {
    const suivant: Theme = this.actif() === 'clair' ? 'sombre' : 'clair';
    this.choix.set(suivant);
    try {
      localStorage.setItem(CLE_THEME, suivant);
    } catch {
      // Stockage indisponible (navigation privée) : le choix vaut pour la session.
    }
  }

  private lireStockage(): string | null {
    try {
      return localStorage.getItem(CLE_THEME);
    } catch {
      return null;
    }
  }
}
