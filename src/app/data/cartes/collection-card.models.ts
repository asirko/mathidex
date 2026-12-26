/**
 * Carte d'une collection : document `collections/{collectionId}/cards/{docId}` (ADR 0017,
 * ADR 0019). Les valeurs codées (variante, état) sont en anglais dans les données ;
 * l'interface affiche les libellés français.
 */

/** Variante possédée, comme les `variants` de TCGdex. */
export type Variant = 'normal' | 'reverse' | 'holo' | 'firstEdition';

export const VARIANTS: readonly Variant[] = ['normal', 'reverse', 'holo', 'firstEdition'];

export const LIBELLES_VARIANT: Readonly<Record<Variant, string>> = {
  normal: 'Normale',
  reverse: 'Reverse',
  holo: 'Holo',
  firstEdition: 'Édition 1',
};

/** État physique de la carte : la grille de Cardmarket, de la meilleure à la pire. */
export type Condition =
  'mint' | 'nearMint' | 'excellent' | 'good' | 'lightPlayed' | 'played' | 'poor';

export const CONDITIONS: readonly Condition[] = [
  'mint',
  'nearMint',
  'excellent',
  'good',
  'lightPlayed',
  'played',
  'poor',
];

export const LIBELLES_CONDITION: Readonly<Record<Condition, string>> = {
  mint: 'Neuve',
  nearMint: 'Quasi neuve',
  excellent: 'Excellente',
  good: 'Bon état',
  lightPlayed: 'Légèrement jouée',
  played: 'Jouée',
  poor: 'Abîmée',
};

/** Prix estimé d'après Cardmarket (via TCGdex). */
export interface EstimatedPrice {
  eur: number;
  source: 'cardmarket';
  fetchedAt: Date;
}

/**
 * Type, rareté et catégorie recopiés de la fiche TCGdex française (ADR 0034), pour filtrer
 * sans appel réseau. `null` ou `[]` : TCGdex n'a pas la valeur (un Dresseur n'a pas de
 * type). Absent de la carte : pas encore recopié.
 */
export interface DetailsCarte {
  /** « Pokémon », « Dresseur » ou « Énergie ». */
  category: string | null;
  /** « Commune », « Illustration rare »… */
  rarity: string | null;
  /** « Feu », « Eau »… */
  types: string[];
}

/** Détails d'une carte d'après sa fiche TCGdex (valeurs vides retirées). */
export function detailsDeLaFiche(fiche: {
  category?: string;
  rarity?: string;
  types: readonly string[];
}): DetailsCarte {
  return {
    category: fiche.category?.trim() || null,
    rarity: fiche.rarity?.trim() || null,
    types: fiche.types.map((t) => t.trim()).filter(Boolean),
  };
}

/** Prix vérifié à la main ; il prime sur l'estimation à l'affichage. */
export interface VerifiedPrice {
  eur: number;
  verifiedAt: Date;
}

/** Entrée de `priceHistory` : ajoutée seulement quand le prix change (ADR 0004). */
export interface PricePoint {
  eur: number;
  date: Date;
}

/** Nombre maximal d'entrées de `priceHistory` (ADR 0004). */
export const MAX_PRICE_HISTORY = 50;

/** Données d'une carte, telles qu'écrites dans Firestore (les `Date` y deviennent des Timestamp). */
export interface CollectionCardData {
  tcgdexId: string;
  setId: string;
  localId: string;
  name: string;
  imageUrl: string;
  variant: Variant;
  /** Nombre d'exemplaires, entier ≥ 1. */
  quantity: number;
  condition?: Condition;
  addedAt: Date;
  /** `null` quand Cardmarket n'a pas de prix pour cette carte. */
  estimatedPrice: EstimatedPrice | null;
  verifiedPrice?: VerifiedPrice;
  /** Du plus ancien au plus récent, au plus `MAX_PRICE_HISTORY` entrées. */
  priceHistory: PricePoint[];
  /** Absent tant que la fiche TCGdex n'a pas été recopiée (ADR 0034). */
  details?: DetailsCarte;
}

/** Carte lue dans la collection, avec l'id de son document. */
export interface CollectionCard extends CollectionCardData {
  id: string;
}

export function estVariant(valeur: unknown): valeur is Variant {
  return typeof valeur === 'string' && (VARIANTS as readonly string[]).includes(valeur);
}

export function estCondition(valeur: unknown): valeur is Condition {
  return typeof valeur === 'string' && (CONDITIONS as readonly string[]).includes(valeur);
}

/** Date lue dans Firestore : Timestamp (`toDate()`), `Date`, sinon `null`. */
export function versDate(valeur: unknown): Date | null {
  let date: unknown = valeur;
  if (typeof valeur === 'object' && valeur !== null && 'toDate' in valeur) {
    const toDate = (valeur as { toDate: unknown }).toDate;
    date = typeof toDate === 'function' ? toDate.call(valeur) : null;
  }
  return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
}

function estTexte(valeur: unknown): valeur is string {
  return typeof valeur === 'string' && valeur.trim() !== '';
}

function estPrix(valeur: unknown): valeur is number {
  return typeof valeur === 'number' && Number.isFinite(valeur) && valeur >= 0;
}

/**
 * Ligne supprimée (ADR 0049, A.2) : son document porte `deletedAt`, même encore `null`
 * tant que le serveur n'a pas fixé l'horodatage d'une suppression faite sur cet appareil.
 */
export function estSupprimee(donnees: unknown): boolean {
  const d = versObjet(donnees);
  return d !== null && 'deletedAt' in d;
}

function versObjet(valeur: unknown): Record<string, unknown> | null {
  return typeof valeur === 'object' && valeur !== null ? (valeur as Record<string, unknown>) : null;
}

function versPrixEstime(valeur: unknown): EstimatedPrice | null {
  const prix = versObjet(valeur);
  const fetchedAt = versDate(prix?.['fetchedAt']);
  if (!prix || !estPrix(prix['eur']) || prix['source'] !== 'cardmarket' || !fetchedAt) return null;
  return { eur: prix['eur'], source: 'cardmarket', fetchedAt };
}

function versPrixVerifie(valeur: unknown): VerifiedPrice | null {
  const prix = versObjet(valeur);
  const verifiedAt = versDate(prix?.['verifiedAt']);
  if (!prix || !estPrix(prix['eur']) || !verifiedAt) return null;
  return { eur: prix['eur'], verifiedAt };
}

function versHistorique(valeur: unknown): PricePoint[] {
  if (!Array.isArray(valeur)) return [];
  const points: PricePoint[] = [];
  for (const element of valeur) {
    const point = versObjet(element);
    const date = versDate(point?.['date']);
    if (point && estPrix(point['eur']) && date) points.push({ eur: point['eur'], date });
  }
  return points.slice(-MAX_PRICE_HISTORY);
}

function versTexteOuNull(valeur: unknown): string | null | undefined {
  if (valeur === null) return null;
  return estTexte(valeur) ? valeur : undefined;
}

/** `details` lu dans Firestore ; `null` s'il est absent ou mal formé (ADR 0034). */
function versDetails(valeur: unknown): DetailsCarte | null {
  const d = versObjet(valeur);
  if (!d || !Array.isArray(d['types'])) return null;
  const category = versTexteOuNull(d['category']);
  const rarity = versTexteOuNull(d['rarity']);
  if (category === undefined || rarity === undefined) return null;
  return { category, rarity, types: d['types'].filter(estTexte) };
}

/**
 * Convertit un document `cards/{id}` lu dans Firestore. `null` si un champ obligatoire
 * manque ou est invalide (la carte n'est alors pas affichée). Les champs facultatifs
 * invalides (état, prix, historique) sont ignorés plutôt que de perdre la carte.
 */
export function versCollectionCard(id: string, donnees: unknown): CollectionCard | null {
  const d = versObjet(donnees);
  if (!d) return null;
  const { tcgdexId, setId, localId, name, imageUrl, variant, quantity } = d;
  const addedAt = versDate(d['addedAt']);
  if (
    !estTexte(tcgdexId) ||
    !estTexte(setId) ||
    !estTexte(localId) ||
    !estTexte(name) ||
    typeof imageUrl !== 'string' ||
    !estVariant(variant) ||
    typeof quantity !== 'number' ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    !addedAt
  ) {
    return null;
  }

  const carte: CollectionCard = {
    id,
    tcgdexId,
    setId,
    localId,
    name,
    imageUrl,
    variant,
    quantity,
    addedAt,
    estimatedPrice: versPrixEstime(d['estimatedPrice']),
    priceHistory: versHistorique(d['priceHistory']),
  };
  if (estCondition(d['condition'])) carte.condition = d['condition'];
  const verifie = versPrixVerifie(d['verifiedPrice']);
  if (verifie) carte.verifiedPrice = verifie;
  const details = versDetails(d['details']);
  if (details) carte.details = details;
  return carte;
}
