import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { APP_CACHE } from '../cache/app-cache';
import { TcgdexApiCard, TcgdexApiSet, TcgdexApiSetBrief } from './tcgdex-api.types';
import { toCard, toSet, toSetSummary } from './tcgdex-mappers';
import { TcgdexCard, TcgdexSet, TcgdexSetSummary } from './tcgdex.models';

export const TCGDEX_API_URL = 'https://api.tcgdex.net/v2/fr';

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

  /** Une carte (avec ses prix Cardmarket) ; `undefined` si l'id est inconnu. */
  async getCard(id: string): Promise<TcgdexCard | undefined> {
    const raw = await this.fetch<TcgdexApiCard>(
      `/cards/${encodeURIComponent(id)}`,
      TCGDEX_TTL.card,
    );
    return raw && toCard(raw);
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
