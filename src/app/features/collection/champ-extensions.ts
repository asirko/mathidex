import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { OptionFiltre, chercherOptions } from './filtres-collection';

/**
 * Filtre par extension du volet « Filtres » (E6-14) : un champ qui propose les extensions de
 * la collection au fil de la frappe, et les extensions choisies en puces à enlever. La liste
 * reste ouverte après un choix, pour en prendre plusieurs de suite. Elle est posée dans le
 * flux du volet, qui défile : flottante, elle y serait coupée. Style : module `suggestions`.
 */
@Component({
  selector: 'app-champ-extensions',
  templateUrl: './champ-extensions.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:click)': 'fermerSiDehors($event)' },
})
export class ChampExtensions {
  /** Extensions de la collection, choisies comprises, dans l'ordre d'affichage. */
  readonly options = input.required<readonly OptionFiltre[]>();
  /** Identifiants des extensions choisies. */
  readonly choisies = input.required<readonly string[]>();
  /** Extension à ajouter au filtre, ou à en enlever si elle est déjà choisie. */
  readonly basculer = output<string>();

  private readonly hote = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly champ = viewChild.required<ElementRef<HTMLInputElement>>('champ');

  protected readonly texte = signal('');
  protected readonly ouvert = signal(false);
  /** Extension désignée au clavier. */
  private readonly designee = signal<string | null>(null);

  /** Puces, dans l'ordre où les extensions ont été choisies. */
  protected readonly puces = computed(() => {
    const options = new Map(this.options().map((o) => [o.valeur, o]));
    return this.choisies().map((valeur) => ({
      valeur,
      libelle: options.get(valeur)?.libelle ?? valeur,
    }));
  });

  /** Extensions proposées : celles qui répondent à la frappe et ne sont pas déjà choisies. */
  protected readonly suggestions = computed(() => {
    const choisies = new Set(this.choisies());
    return chercherOptions(this.options(), this.texte()).filter((o) => !choisies.has(o.valeur));
  });

  /** Rang de la suggestion désignée au clavier, -1 sans. */
  protected readonly rang = computed(() =>
    this.suggestions().findIndex((o) => o.valeur === this.designee()),
  );

  protected ouvrir(): void {
    if (this.ouvert()) return;
    this.ouvert.set(true);
    // Remontée en haut du volet, pour que la liste tienne au-dessus du clavier de la tablette.
    // En paysage, la place manque : on remonte le champ, les puces passent au-dessus.
    const bas = window.matchMedia?.('(orientation: landscape) and (max-height: 900px)').matches;
    const cible = (bas && this.champ().nativeElement.closest('.outils')) || this.hote;
    afterNextRender(() => cible.scrollIntoView?.({ block: 'start', behavior: 'smooth' }), {
      injector: this.injector,
    });
  }

  /** Le texte tapé est vidé : laissé là, il passerait pour un filtre actif. */
  protected fermer(): void {
    this.ouvert.set(false);
    this.effacerTexte();
    this.designee.set(null);
  }

  /**
   * Fermée au clic ailleurs, pas à la perte du focus : la liste disparaîtrait entre l'appui
   * et le relâchement, et le bouton visé plus bas se déroberait sous le doigt.
   */
  protected fermerSiDehors(evenement: Event): void {
    if (this.ouvert() && !evenement.composedPath().includes(this.hote)) this.fermer();
  }

  protected saisir(texte: string): void {
    this.texte.set(texte);
    this.designee.set(null);
    this.ouvrir();
  }

  protected vider(): void {
    this.saisir('');
    this.champ().nativeElement.focus();
  }

  protected choisir(valeur: string): void {
    this.basculer.emit(valeur);
    this.effacerTexte();
    this.designee.set(null);
  }

  /** Vide aussi le champ sans attendre le rendu : une frappe rapide s’ajouterait à l’ancien texte. */
  private effacerTexte(): void {
    this.texte.set('');
    this.champ().nativeElement.value = '';
  }

  protected clavier(evenement: KeyboardEvent): void {
    switch (evenement.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        evenement.preventDefault();
        this.ouvrir();
        this.designer(evenement.key === 'ArrowDown' ? 1 : -1);
        break;
      case 'Enter': {
        evenement.preventDefault();
        const suggestions = this.suggestions();
        // Sans suggestion désignée, la première répond à ce qui est tapé.
        const choix = suggestions[this.rang()] ?? (this.texte().trim() ? suggestions[0] : null);
        if (this.ouvert() && choix) this.choisir(choix.valeur);
        break;
      }
      case 'Escape':
        // Sans cela, Échap viderait aussi le champ de type `search`.
        evenement.preventDefault();
        this.fermer();
        break;
      case 'Tab':
        this.fermer();
        break;
    }
  }

  /** Désigne la suggestion suivante ou précédente, en boucle, et la rend visible. */
  private designer(pas: 1 | -1): void {
    const suggestions = this.suggestions();
    if (suggestions.length === 0) return;
    const rang = this.rang();
    const suivant =
      rang === -1 && pas === -1
        ? suggestions.length - 1
        : (rang + pas + suggestions.length) % suggestions.length;
    this.designee.set(suggestions[suivant].valeur);
    afterNextRender(
      () =>
        this.hote
          .querySelector('.suggestions__option--designee')
          ?.scrollIntoView?.({ block: 'nearest' }),
      { injector: this.injector },
    );
  }
}
