/**
 * Guidage en direct (E7-06) : à partir du contour de la carte trouvé sur les images du flux
 * vidéo, dit à l'enfant quoi corriger et quand la capture peut partir toute seule.
 * Fonctions pures : la détection elle-même tourne dans un worker (ADR 0031).
 */

import { Corners, Point, quadArea } from '../image/card-geometry';
import { cornersOnBorder } from '../image/card-edges';

/** Résultat de l'analyse d'une image du flux. */
export interface MesureContour {
  /** Coins de la carte dans l'image analysée (ordonnés), ou null si pas de carte. */
  coins: Corners | null;
  /** Taille de l'image analysée, en pixels. */
  largeur: number;
  hauteur: number;
  /** Netteté de l'intérieur de la carte (voir `nettete`), 0 sans carte. */
  nettete: number;
  /** Instant de l'image, en millisecondes. */
  instant: number;
}

/** Ce qui empêche la capture, du plus au moins prioritaire. */
export type Probleme = 'absente' | 'pres' | 'loin' | 'biais' | 'bouge' | 'flou';

export interface Seuils {
  /** Part minimale de l'image couverte par la carte. */
  aireMin: number;
  /** Marge (fraction du grand côté de l'image) en deçà de laquelle un coin touche le bord. */
  margeBord: number;
  /** Rapport minimal entre côtés opposés : 1 quand la carte est vue bien de face. */
  faceMin: number;
  /** Déplacement maximal d'un coin entre deux analyses, en fraction de la diagonale de l'image. */
  deplacementMax: number;
  /** Netteté minimale (variance du laplacien, voir `nettete`). */
  netteteMin: number;
  /** Durée pendant laquelle la carte doit rester bien placée avant la capture (ms). */
  dureeStable: number;
  /** Nombre minimal d'analyses consécutives bien placées avant la capture. */
  analysesStables: number;
  /** Déplacement (fraction de la diagonale) qui réarme la capture automatique. */
  deplacementRearme: number;
}

/**
 * Réglés sur les 55 photos de `dataset/photos` mises au format de la caméra simulée et
 * analysées à 360 px de haut (`TAILLE_ANALYSE`) : netteté ~1000 à 7000 sur les photos,
 * ~300 à 1400 avec un flou gaussien de 3 px (sur 1080), ~100 à 300 avec 6 px. La netteté
 * dépend de la taille d'analyse : la changer oblige à refaire ce réglage.
 */
export const SEUILS_GUIDAGE: Seuils = {
  aireMin: 0.12,
  margeBord: 0.01,
  faceMin: 0.82,
  deplacementMax: 0.02,
  netteteMin: 300,
  dureeStable: 700,
  analysesStables: 2,
  deplacementRearme: 0.06,
};

/** Part de l'image couverte par la carte. */
export function partDeLImage(coins: Point[], largeur: number, hauteur: number): number {
  return largeur * hauteur > 0 ? quadArea(coins) / (largeur * hauteur) : 0;
}

/**
 * Carte vue de face : rapport entre les côtés opposés (le plus court sur le plus long),
 * le moins bon des deux paires. 1 de face ; plus petit quand la carte fuit en perspective.
 */
export function deFace([hg, hd, bd, bg]: Corners): number {
  const rapport = (a: number, b: number) =>
    Math.max(a, b) > 0 ? Math.min(a, b) / Math.max(a, b) : 0;
  return Math.min(
    rapport(distance(hg, hd), distance(bg, bd)),
    rapport(distance(hg, bg), distance(hd, bd)),
  );
}

/** Plus grand déplacement d'un coin, en fraction de la diagonale de l'image. */
export function deplacement(a: Corners, b: Corners, largeur: number, hauteur: number): number {
  const diagonale = Math.hypot(largeur, hauteur);
  if (diagonale === 0) return 0;
  return Math.max(...a.map((p, i) => distance(p, b[i]))) / diagonale;
}

/**
 * Ce qui ne va pas sur cette image, ou null si la carte est bien placée. `precedente` est
 * la mesure d'avant, pour juger si la carte bouge.
 */
export function diagnostiquer(
  mesure: MesureContour,
  precedente: MesureContour | null,
  seuils: Seuils = SEUILS_GUIDAGE,
): Probleme | null {
  const { coins, largeur, hauteur } = mesure;
  if (!coins) return 'absente';
  if (cornersOnBorder(coins, largeur, hauteur, seuils.margeBord) > 0) return 'pres';
  if (partDeLImage(coins, largeur, hauteur) < seuils.aireMin) return 'loin';
  if (deFace(coins) < seuils.faceMin) return 'biais';
  if (
    !precedente?.coins ||
    deplacement(coins, precedente.coins, largeur, hauteur) > seuils.deplacementMax
  ) {
    return 'bouge';
  }
  if (mesure.nettete < seuils.netteteMin) return 'flou';
  return null;
}

/** État du guidage, mis à jour à chaque analyse par `suivre`. */
export interface EtatGuidage {
  /** Dernière mesure reçue. */
  mesure: MesureContour | null;
  probleme: Probleme | null;
  /** Instant de la première analyse de la série bien placée en cours, sinon null. */
  bienPlaceeDepuis: number | null;
  /** Nombre d'analyses consécutives bien placées. */
  analysesBienPlacee: number;
  /**
   * Coins au moment de la dernière capture : tant que la carte n'a pas bougé ou disparu,
   * la capture automatique ne repart pas (sinon elle relirait la même carte en boucle).
   */
  coinsCapture: Corners | null;
}

export const ETAT_INITIAL: EtatGuidage = {
  mesure: null,
  probleme: 'absente',
  bienPlaceeDepuis: null,
  analysesBienPlacee: 0,
  coinsCapture: null,
};

/** Nouvel état après l'analyse d'une image. */
export function suivre(
  etat: EtatGuidage,
  mesure: MesureContour,
  seuils: Seuils = SEUILS_GUIDAGE,
): EtatGuidage {
  const probleme = diagnostiquer(mesure, etat.mesure, seuils);
  let coinsCapture = etat.coinsCapture;
  if (
    coinsCapture &&
    (!mesure.coins ||
      deplacement(mesure.coins, coinsCapture, mesure.largeur, mesure.hauteur) >
        seuils.deplacementRearme)
  ) {
    coinsCapture = null;
  }
  const bienPlacee = probleme === null;
  return {
    mesure,
    probleme,
    bienPlaceeDepuis: bienPlacee ? (etat.bienPlaceeDepuis ?? mesure.instant) : null,
    analysesBienPlacee: bienPlacee ? etat.analysesBienPlacee + 1 : 0,
    coinsCapture,
  };
}

/** La capture automatique peut partir. */
export function pretACapturer(etat: EtatGuidage, seuils: Seuils = SEUILS_GUIDAGE): boolean {
  return (
    etat.probleme === null &&
    etat.coinsCapture === null &&
    etat.bienPlaceeDepuis !== null &&
    etat.mesure !== null &&
    etat.analysesBienPlacee >= seuils.analysesStables &&
    etat.mesure.instant - etat.bienPlaceeDepuis >= seuils.dureeStable
  );
}

/** État après une capture (automatique ou manuelle) : on attend que la carte change. */
export function apresCapture(etat: EtatGuidage): EtatGuidage {
  return {
    ...etat,
    bienPlaceeDepuis: null,
    analysesBienPlacee: 0,
    coinsCapture: etat.mesure?.coins ?? null,
  };
}

/** Consigne courte, en mots d'enfant. */
export function consigneGuidage(etat: EtatGuidage): string {
  if (etat.coinsCapture && etat.probleme !== 'absente') return 'Change de carte';
  switch (etat.probleme) {
    case 'absente':
      return 'Place ta carte dans le cadre';
    case 'pres':
      return 'Recule un peu';
    case 'loin':
      return 'Rapproche-toi';
    case 'biais':
      return 'Mets-toi plus de face';
    case 'bouge':
    case 'flou':
    case null:
      return 'Ne bouge plus';
  }
}

/**
 * Netteté d'une zone d'une image en niveaux de gris : variance du laplacien (4 voisins).
 * Une image floue a peu de détails fins, donc un laplacien faible partout.
 */
export function nettete(
  gris: Uint8Array | Uint8ClampedArray,
  largeur: number,
  zone: { x: number; y: number; width: number; height: number },
): number {
  const hauteur = Math.floor(gris.length / largeur);
  const x0 = Math.max(1, Math.floor(zone.x));
  const y0 = Math.max(1, Math.floor(zone.y));
  const x1 = Math.min(largeur - 1, Math.ceil(zone.x + zone.width));
  const y1 = Math.min(hauteur - 1, Math.ceil(zone.y + zone.height));
  let n = 0;
  let somme = 0;
  let sommeCarres = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * largeur + x;
      const l = gris[i - 1] + gris[i + 1] + gris[i - largeur] + gris[i + largeur] - 4 * gris[i];
      n++;
      somme += l;
      sommeCarres += l * l;
    }
  }
  if (n === 0) return 0;
  const moyenne = somme / n;
  return sommeCarres / n - moyenne * moyenne;
}

/** Zone intérieure de la carte (rectangle englobant resserré), pour mesurer la netteté. */
export function interieur(
  coins: Corners,
  marge = 0.2,
): { x: number; y: number; width: number; height: number } {
  const xs = coins.map((p) => p.x);
  const ys = coins.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const largeur = Math.max(...xs) - minX;
  const hauteur = Math.max(...ys) - minY;
  return {
    x: minX + largeur * marge,
    y: minY + hauteur * marge,
    width: largeur * (1 - 2 * marge),
    height: hauteur * (1 - 2 * marge),
  };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
