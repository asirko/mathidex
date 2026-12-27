// Banc de volumétrie de la logique pure : ce que coûte UN instantané de la collection
// (conversion des documents + calculs de l'écran Collection), et une maquette des calculs
// du Trésor, pour N lignes. Lancer : `npm run perf` (VOLUMES=1000,5000 pour choisir).
// Ce banc mesure la machine qui le lance : une tablette est plusieurs fois plus lente.
import { writeFileSync, mkdirSync } from 'node:fs';
import { describe, it } from 'vitest';

import { genererCollection } from '../scripts/volumetrie/generer.mjs';
import { LIBELLES_VARIANT, type CollectionCard } from '../src/app/data/cartes/collection-card.models';
import { appliquerChangements, versCartes } from '../src/app/data/cartes/collection-repository';
import {
  TRI_PAR_DEFAUT,
  compter,
  filtrer,
  formaterEuros,
  prixAffiche,
  regrouperParCarte,
  resumer,
  trier,
  urlVignette,
  type GroupeCarte,
} from '../src/app/features/collection/collection-vue';
import {
  AUCUN_FILTRE,
  cartesSansDetails,
  cransPrix,
  filtrerCartes,
  nombreDoubles,
  optionsFiltres,
} from '../src/app/features/collection/filtres-collection';
import {
  parExtension,
  vueBlocs,
  vueExtension,
  type BlocSource,
} from '../src/app/features/series/series-vue';

const VOLUMES = (process.env['VOLUMES'] ?? '1000,5000,10000,15000,20000,30000')
  .split(',')
  .map(Number);
const REPETITIONS = 5;
const JOUR = 24 * 3600 * 1000;

/** Médiane en ms de `REPETITIONS` exécutions, après un tour de chauffe. */
function mesurer(fn: () => unknown): number {
  fn();
  const durees: number[] = [];
  for (let i = 0; i < REPETITIONS; i++) {
    const debut = performance.now();
    fn();
    durees.push(performance.now() - debut);
  }
  return durees.sort((a, b) => a - b)[Math.floor(REPETITIONS / 2)];
}

/** Copie de `versVignette` (collection.page.ts, non exportée). */
function versVignette(carte: GroupeCarte) {
  const [premiere] = carte.versions;
  let variante: string | null = null;
  if (carte.versions.length > 1) variante = compter(carte.versions.length, 'version');
  else if (premiere.variant !== 'normal') variante = LIBELLES_VARIANT[premiere.variant];
  return {
    id: carte.id,
    nom: carte.name,
    numero: carte.localId,
    image: urlVignette(carte.imageUrl),
    quantite: carte.quantite,
    variante,
    prix: carte.prixMax === null ? null : formaterEuros(carte.prixMax),
  };
}

/**
 * Les `computed` de collection.page.ts recalculés à chaque instantané (sans filtre actif) :
 * un seul regroupement et un seul tri par nom par liste (E11-03).
 */
function ecranCollection(cartes: CollectionCard[]) {
  const resume = resumer(cartes);
  const toutes = regrouperParCarte(cartes);
  const trouvees = filtrer(filtrerCartes(toutes, AUCUN_FILTRE), '');
  const doubles = nombreDoubles(toutes);
  let max: number | null = null;
  for (const { prixMax } of toutes)
    if (prixMax !== null && (max === null || prixMax > max)) max = prixMax;
  const crans = cransPrix(max);
  const vignettes = trier(trouvees, TRI_PAR_DEFAUT).map(versVignette);
  const options = optionsFiltres(cartes, AUCUN_FILTRE, []);
  return [resume, doubles, crans, vignettes.length, options, cartesSansDetails(cartes)];
}

/** Nombre d'extensions de cartes papier chez TCGdex, ordre de grandeur (ADR 0048). */
const EXTENSIONS = 200;

/**
 * Blocs de l'écran Séries, filtre « Toutes » : les extensions de la collection, complétées
 * jusqu'à `EXTENSIONS` par des extensions vides, rangées en 20 blocs.
 */
function blocsSeries(cartes: CollectionCard[]): BlocSource[] {
  const ids = [...new Set(cartes.map((c) => c.setId))];
  for (let i = ids.length; i < EXTENSIONS; i++) ids.push(`vide${i}`);
  const sets = ids.map((id) => ({ id, name: id, cardCount: { official: 150, total: 200 } }));
  return Array.from({ length: 20 }, (_, b) => ({
    id: `b${b}`,
    nom: `b${b}`,
    extensions: sets.filter((_, i) => i % 20 === b),
  }));
}

/** Prix d'une carte à une date, d'après son historique (dernier point avant la date). */
function prixA(carte: CollectionCard, date: number): number | null {
  let prix: number | null = null;
  for (const point of carte.priceHistory) {
    if (point.date.getTime() > date) break;
    prix = point.eur;
  }
  return prix;
}

/** Maquette des calculs du Trésor (session « stats ») : total, podium, tranches, rareté, courbe 6 mois. */
function tresor(cartes: CollectionCard[], maintenant: number) {
  const valeur = (c: CollectionCard) => (prixAffiche(c) ?? 0) * c.quantity;
  const total = cartes.reduce((s, c) => s + valeur(c), 0);
  const top = [...cartes].sort((a, b) => valeur(b) - valeur(a)).slice(0, 10);
  const tranches = new Map<number, number>();
  const parRarete = new Map<string, number>();
  for (const c of cartes) {
    const p = prixAffiche(c) ?? 0;
    const t = p < 1 ? 0 : p < 5 ? 1 : p < 20 ? 2 : p < 100 ? 3 : 4;
    tranches.set(t, (tranches.get(t) ?? 0) + c.quantity);
    const r = c.details?.rarity ?? '?';
    parRarete.set(r, (parRarete.get(r) ?? 0) + valeur(c));
  }
  // Courbe : une valeur par semaine sur 26 semaines.
  const courbe: number[] = [];
  for (let s = 26; s >= 0; s--) {
    const date = maintenant - s * 7 * JOUR;
    let somme = 0;
    for (const c of cartes) {
      if (c.addedAt.getTime() > date) continue;
      somme += (prixA(c, date) ?? 0) * c.quantity;
    }
    courbe.push(somme);
  }
  return [total, top, tranches, parRarete, courbe];
}

interface Ligne {
  lignes: number;
  conversionMs: number;
  copieDocsMs: number;
  ecranMs: number;
  instantaneMs: number;
  /** Liste des séries (« Toutes »), chaque extension relisant toute la collection (avant E11-01). */
  seriesAvantMs: number;
  /** Même liste, lignes rangées une fois par extension (E11-01). */
  seriesMs: number;
  /** Un lot de 50 lignes changées appliqué aux lignes déjà converties (E11-02). */
  lotMs: number;
  tresorMs: number;
  tailleMo: number;
  passageMin: number;
}

describe('volumétrie de la logique pure', () => {
  it('mesure un instantané selon le nombre de lignes', { timeout: 600_000 }, () => {
    const maintenant = new Date();
    const resultats: Ligne[] = [];
    for (const n of VOLUMES) {
      const docs = genererCollection(n, { maintenant });
      const cartes = versCartes(docs);
      // Approximation de `d.data()` du SDK, qui recrée chaque document à chaque instantané.
      const copieDocsMs = mesurer(() => structuredClone(docs));
      const conversionMs = mesurer(() => versCartes(docs));
      const ecranMs = mesurer(() => ecranCollection(cartes));
      const tresorMs = mesurer(() => tresor(cartes, maintenant.getTime()));
      const blocs = blocsSeries(cartes);
      const seriesAvantMs = mesurer(() =>
        blocs.map((b) => b.extensions.map((set) => vueExtension(set, cartes))),
      );
      const seriesMs = mesurer(() => vueBlocs(blocs, parExtension(cartes), 'toutes'));
      const instantaneMs = copieDocsMs + conversionMs + ecranMs;
      // Lot de 50 lignes changées : seules elles sont lues (`d.data()`) et reconverties.
      const lignes = new Map<string, CollectionCard | null>();
      const ids = docs.map((d) => d.id);
      appliquerChangements(lignes, {
        ids,
        changements: docs.map((d) => ({ type: 'ajout' as const, id: d.id, donnees: d.donnees })),
      });
      const lot = docs.slice(0, 50);
      const lotMs = mesurer(() =>
        appliquerChangements(lignes, {
          ids,
          changements: structuredClone(lot).map((d) => ({
            type: 'modif' as const,
            id: d.id,
            donnees: d.donnees,
          })),
        }),
      );
      resultats.push({
        lignes: n,
        conversionMs,
        copieDocsMs,
        ecranMs,
        instantaneMs,
        seriesAvantMs,
        seriesMs,
        lotMs,
        tresorMs,
        // Taille JSON des documents : ordre de grandeur de ce qu'une relecture complète télécharge.
        tailleMo: JSON.stringify(docs).length / 1e6,
        // Pire cas du passage : chaque ligne réécrite, par lots de 50 (ADR 0048), un lot
        // appliqué et l'écran recalculé par lot.
        passageMin: ((n / 50) * (lotMs + ecranMs)) / 60_000,
      });
    }
    const arrondi = resultats.map((r) =>
      Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.round(v * 10) / 10])),
    );
    console.table(arrondi);
    mkdirSync('perf/resultats', { recursive: true });
    writeFileSync('perf/resultats/logique.json', JSON.stringify(arrondi, null, 2));
  });
});
