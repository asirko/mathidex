import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';

import { EtatEcransService } from '../../core/etat-ecrans.service';
import { cardImageUrl, estImageAnglaise } from '../../data/tcgdex/tcgdex-assets';
import { CardCandidatesService } from '../scan/card-candidates.service';
import { CardIndex, IndexedCard } from '../scan/matching/card-index';
import { MAX_RESULTS, ManualSearchResult, NameSuggestion, manualSearch, setOptions } from './manual-search';

type Etat = 'chargement' | 'pret' | 'erreur';

/** Carte affichée dans la grille des résultats. */
interface Resultat {
  carte: IndexedCard;
  image: string | undefined;
  imageAnglaise: boolean;
  extension: string;
  numero: string;
}

/**
 * Repli « recherche manuelle » (E7-03) : par nom avec autocomplétion, ou par extension et
 * numéro, sur l'index local des cartes en cache (ADR 0018 et 0021), sans autre appel réseau.
 * N'ajoute rien à la collection : émet `carteChoisie`, que l'écran de choix (E7-02) ou
 * l'ajout (E7-05) brancheront. Les champs gardent leur valeur d'une ouverture à l'autre
 * (E7-10, ADR 0050), chacun avec sa croix pour le vider.
 */
@Component({
  selector: 'app-recherche-manuelle',
  templateUrl: './recherche-manuelle.html',
  styleUrl: './recherche-manuelle.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RechercheManuelle {
  private readonly candidats = inject(CardCandidatesService);

  /** La carte touchée par l'enfant. */
  readonly carteChoisie = output<IndexedCard>();

  protected readonly etat = signal<Etat>('chargement');
  private readonly index = signal<CardIndex | null>(null);

  private readonly etats = inject(EtatEcransService);
  protected readonly nom = this.etats.etat('recherche.nom', '');
  protected readonly numero = this.etats.etat('recherche.numero', '');
  protected readonly extension = this.etats.etat<string | null>('recherche.extension', null);
  /** L'autocomplétion se ferme quand on choisit un nom, se rouvre dès qu'on tape. */
  protected readonly suggestionsOuvertes = signal(false);

  protected readonly extensions = computed(() => {
    const index = this.index();
    return index ? setOptions(index) : [];
  });

  private readonly recherche = computed<ManualSearchResult | null>(() => {
    const index = this.index();
    if (!index) return null;
    return manualSearch(index, {
      name: this.nom(),
      number: this.numero(),
      setId: this.extension(),
    });
  });

  protected readonly suggestions = computed<NameSuggestion[]>(() => {
    const suggestions = this.recherche()?.suggestions ?? [];
    // Nom déjà complet et seul possible : rien à proposer.
    if (suggestions.length === 1 && suggestions[0].score === 1) return [];
    return this.suggestionsOuvertes() ? suggestions : [];
  });

  protected readonly resultats = computed<Resultat[]>(() => {
    const index = this.index();
    const recherche = this.recherche();
    if (!index || !recherche) return [];
    return recherche.cards.map((carte) => {
      const extension = index.sets.get(carte.setId);
      return {
        carte,
        image: cardImageUrl(carte.image, 'low'),
        imageAnglaise: estImageAnglaise(carte.image),
        extension: extension?.name ?? carte.setId,
        numero: extension?.official ? `${carte.localId}/${extension.official}` : carte.localId,
      };
    });
  });

  protected readonly message = computed(() => {
    const recherche = this.recherche();
    if (!recherche) return '';
    if (!recherche.numberUnderstood) {
      return 'Numéro pas compris : écris par exemple 25 ou 25/198.';
    }
    if (!this.nom().trim() && !this.numero().trim() && !this.extension()) {
      return 'Tape le nom de la carte, ou choisis son extension et écris son numéro.';
    }
    const total = recherche.total;
    if (total === 0) return 'Aucune carte trouvée. Vérifie le nom ou le numéro.';
    if (total === 1) return '1 carte trouvée.';
    if (total > MAX_RESULTS) {
      return `${total} cartes trouvées : voici les ${MAX_RESULTS} premières. Ajoute le numéro ou l'extension pour trouver la tienne.`;
    }
    return `${total} cartes trouvées.`;
  });

  constructor() {
    void this.charger();
  }

  protected async charger(): Promise<void> {
    this.etat.set('chargement');
    try {
      this.index.set(await this.candidats.loadIndex());
      this.etat.set('pret');
    } catch {
      this.etat.set('erreur');
    }
  }

  protected saisirNom(valeur: string): void {
    this.nom.set(valeur);
    this.suggestionsOuvertes.set(true);
  }

  protected choisirNom(suggestion: NameSuggestion): void {
    this.nom.set(suggestion.name);
    this.suggestionsOuvertes.set(false);
  }

  /** Entrée dans le champ du nom : prend le premier nom proposé. */
  protected validerNom(): void {
    const premier = this.suggestions()[0];
    if (premier) this.choisirNom(premier);
  }

  protected choisirExtension(id: string): void {
    this.extension.set(id || null);
  }

  /** Croix d'un champ : le vide et y remet le curseur, prêt à taper la suite. */
  protected viderNom(champ: HTMLInputElement): void {
    this.nom.set('');
    this.suggestionsOuvertes.set(false);
    champ.focus();
  }

  protected viderNumero(champ: HTMLInputElement): void {
    this.numero.set('');
    champ.focus();
  }

  protected choisir(carte: IndexedCard): void {
    this.carteChoisie.emit(carte);
  }
}
