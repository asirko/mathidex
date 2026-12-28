import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { APP_CACHE } from '../cache/app-cache';
import {
  TcgdexApiCard,
  TcgdexApiCardBrief,
  TcgdexApiSerie,
  TcgdexApiSerieBrief,
  TcgdexApiSet,
  TcgdexApiSetBrief,
} from './tcgdex-api.types';
import { imagePokemontcg } from './tcgdex-assets';
import {
  imagesDeSecours,
  toCard,
  toCardSummary,
  toSerie,
  toSerieSummary,
  toSet,
  toSetSummary,
} from './tcgdex-mappers';
import {
  TcgdexCard,
  TcgdexCardSummary,
  TcgdexSerie,
  TcgdexSerieSummary,
  TcgdexSet,
  TcgdexSetSummary,
} from './tcgdex.models';

export const TCGDEX_API_URL = 'https://api.tcgdex.net/v2/fr';
/** Cartes en anglais, lues seulement pour leurs images (ADR 0054). */
export const TCGDEX_CARTES_ANGLAISES_URL = 'https://api.tcgdex.net/v2/en/cards';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Durées de vie du cache IndexedDB (validées pour E5-03). */
export const TCGDEX_TTL = {
  /** Nouvelles extensions : quelques-unes par an. */
  sets: 7 * DAY,
  /** Liste des cartes d'une extension : complétée parfois après la sortie. */
  set: 7 * DAY,
  /** Une carte porte ses prix Cardmarket, mis à jour par TCGdex plusieurs fois par jour. */
  card: DAY,
  /** Toutes les cartes en version courte (2,1 Mo, ADR 0018) : nouvelles cartes en ≤ 7 jours. */
  cardIndex: 7 * DAY,
  /** Images anglaises de secours : même rythme que la liste des cartes. */
  imagesAnglaises: 7 * DAY,
  /** Extensions trouvées par un filtre (code d'extension, série). */
  setFilter: 7 * DAY,
  /** Séries (blocs) et leurs extensions. */
  series: 7 * DAY,
} as const;

/**
 * Client de l'API TCGdex en français (ADR 0007 et 0016). Chaque réponse brute est mise en
 * cache dans IndexedDB avec son URL pour clé ; hors ligne, la dernière réponse connue est
 * servie même expirée.
 */
@Injectable({ providedIn: 'root' })
export class TcgdexService {
  private readonly http = inject(HttpClient);
  private readonly cache = inject(APP_CACHE);
  /** Images anglaises de secours, lues une fois par session. */
  private anglaises: Promise<Record<string, string>> | null = null;

  /** Toutes les extensions, dans l'ordre de TCGdex (à peu près chronologique). */
  async getSets(): Promise<TcgdexSetSummary[]> {
    const raw = await this.fetch<TcgdexApiSetBrief[]>('/sets', TCGDEX_TTL.sets);
    return (raw ?? []).map(toSetSummary);
  }

  /** Une extension et la liste de ses cartes ; `undefined` si l'id est inconnu. */
  async getSet(id: string): Promise<TcgdexSet | undefined> {
    const raw = await this.fetch<TcgdexApiSet>(`/sets/${encodeURIComponent(id)}`, TCGDEX_TTL.set);
    return raw && toSet(raw);
  }

  /** Toutes les séries (blocs), de la plus ancienne à la plus récente. */
  async getSeries(): Promise<TcgdexSerieSummary[]> {
    const raw = await this.fetch<TcgdexApiSerieBrief[]>('/series', TCGDEX_TTL.series);
    return (raw ?? []).map(toSerieSummary);
  }

  /** Une série (bloc) et ses extensions ; `undefined` si l'id est inconnu. */
  async getSerie(id: string): Promise<TcgdexSerie | undefined> {
    const raw = await this.fetch<TcgdexApiSerie>(
      `/series/${encodeURIComponent(id)}`,
      TCGDEX_TTL.series,
    );
    return raw && toSerie(raw);
  }

  /** Une carte (avec ses prix Cardmarket) ; `undefined` si l'id est inconnu. */
  async getCard(id: string): Promise<TcgdexCard | undefined> {
    const raw = await this.fetch<TcgdexApiCard>(
      `/cards/${encodeURIComponent(id)}`,
      TCGDEX_TTL.card,
    );
    return raw && toCard(raw);
  }

  /**
   * Toutes les cartes françaises en version courte (id, numéro, nom, image), pour la
   * recherche de candidats et la recherche manuelle (ADR 0018). L'id d'une carte est
   * `<id de l'extension>-<localId>`. Une carte sans image française reçoit l'anglaise si elle
   * existe (ADR 0054), sinon celle de pokemontcg.io (ADR 0056), même si cette lecture échoue.
   */
  async getCardIndex(): Promise<TcgdexCardSummary[]> {
    const raw = await this.fetch<TcgdexApiCardBrief[]>('/cards', TCGDEX_TTL.cardIndex);
    const cartes = (raw ?? []).map(toCardSummary);
    if (cartes.every((c) => c.image)) return cartes;
    const secours = await this.imagesAnglaises(raw).catch(() => ({}) as Record<string, string>);
    return cartes.map((c) => {
      const image = c.image ? undefined : (secours[c.id] ?? imagePokemontcg(c.id));
      return image ? { ...c, image } : c;
    });
  }

  /** Ids des cartes Dresseur (0,3 Mo) : la version courte d'une carte ne dit pas sa catégorie. */
  async getTrainerIds(): Promise<string[]> {
    const raw = await this.fetch<TcgdexApiCardBrief[]>(
      '/cards?category=eq:Dresseur',
      TCGDEX_TTL.cardIndex,
    );
    return (raw ?? []).map((c) => c.id);
  }

  /**
   * Image anglaise d'une carte sans image française, de TCGdex sinon de pokemontcg.io
   * (ADR 0056) ; `undefined` s'il n'y en a pas non plus.
   */
  async imageAnglaise(id: string): Promise<string | undefined> {
    const secours = imagePokemontcg(id);
    try {
      return (await this.imagesAnglaises())[id] ?? secours;
    } catch (erreur) {
      if (secours) return secours;
      throw erreur;
    }
  }

  /**
   * Images anglaises des cartes sans image française. Seule cette table est gardée en cache,
   * pas la liste anglaise (2,4 Mo) dont elle est tirée.
   */
  private imagesAnglaises(francaises?: TcgdexApiCardBrief[]): Promise<Record<string, string>> {
    this.anglaises ??= this.cache
      .getOrFetch(`${TCGDEX_CARTES_ANGLAISES_URL}#images`, TCGDEX_TTL.imagesAnglaises, async () =>
        imagesDeSecours(
          francaises ??
            (await this.fetch<TcgdexApiCardBrief[]>('/cards', TCGDEX_TTL.cardIndex)) ??
            [],
          await firstValueFrom(this.http.get<TcgdexApiCardBrief[]>(TCGDEX_CARTES_ANGLAISES_URL)),
        ),
      )
      .catch((erreur: unknown) => {
        this.anglaises = null;
        throw erreur;
      });
    return this.anglaises;
  }

  /**
   * Extensions dont le code imprimé (officiel, ex. « SVI », ou localisé, ex. « STA ») est
   * `code`. Le filtre `eq:` de TCGdex distingue la casse : les codes sont en majuscules.
   */
  async findSetsByCode(code: string): Promise<TcgdexSetSummary[]> {
    const value = encodeURIComponent(`eq:${code.trim().toUpperCase()}`);
    const [official, localized] = await Promise.all([
      this.fetch<TcgdexApiSetBrief[]>(`/sets?abbreviation.official=${value}`, TCGDEX_TTL.setFilter),
      this.fetch<TcgdexApiSetBrief[]>(
        `/sets?abbreviation.localized=${value}`,
        TCGDEX_TTL.setFilter,
      ),
    ]);
    const sets = [...(official ?? []), ...(localized ?? [])].map(toSetSummary);
    return sets.filter((set, i) => sets.findIndex((s) => s.id === set.id) === i);
  }

  /** Extensions d'une série (ex. `tcgp` : TCG Pocket, jeu mobile sans cartes physiques). */
  async getSerieSets(serieId: string): Promise<TcgdexSetSummary[]> {
    const value = encodeURIComponent(`eq:${serieId}`);
    const raw = await this.fetch<TcgdexApiSetBrief[]>(
      `/sets?serie.id=${value}`,
      TCGDEX_TTL.setFilter,
    );
    return (raw ?? []).map(toSetSummary);
  }

  /** Réponse brute (cache ou réseau) ; `undefined` sur un 404, qui n'est pas mis en cache. */
  private async fetch<T>(path: string, ttlMs: number): Promise<T | undefined> {
    const url = `${TCGDEX_API_URL}${path}`;
    try {
      return await this.cache.getOrFetch(url, ttlMs, () => firstValueFrom(this.http.get<T>(url)));
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 404) {
        return undefined;
      }
      throw error;
    }
  }
}
