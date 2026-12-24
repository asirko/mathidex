import { Injectable, inject } from '@angular/core';

import { CardDetectorService } from './card-detector.service';
import { OcrResult, OcrService } from './ocr.service';
import { Corners } from './image/card-geometry';
import {
  DEFAULT_ZONES,
  PixelRect,
  Zone,
  cropToCanvas,
  normalizeCard,
  preprocessCanvas,
  zoneToRect,
} from './image/card-zones';
import {
  OLD_NUMBER_REGION,
  RECENT_NUMBER_REGION,
  flattenLine,
  interleaveLines,
  numberLineCandidates,
  numberLineRect,
} from './image/number-line';
import { ThresholdMode, grayToRgba, stretchContrast, toGrayscale } from './image/preprocess';
import { badgeTextRect, badgeVariants, findSetCodeBadge } from './image/set-code-badge';
import {
  CardNumber,
  parseBottomText,
  parseCardName,
  parseCopyrightYear,
  parseNumberLine,
  voteBadgeCode,
} from './parsing/card-text-parser';

/** Réglages de la chaîne de lecture (ajustables depuis la page de test). */
export interface ReadSettings {
  detectCard: boolean;
  bottomZone: Zone;
  nameZone: Zone;
  readName: boolean;
  contrast: boolean;
  threshold: ThresholdMode;
  scale: number;
  bottomPsm: string;
  useWhitelist: boolean;
  /**
   * Lire la zone basse en deux moitiés (gauche : numéro des cartes récentes ; droite :
   * numéro des vieilles cartes). Moins de bruit par lecture.
   */
  splitBottom: boolean;
  /**
   * Localiser la ligne du numéro et la lire seule (prioritaire sur la zone basse, qui
   * reste lue pour le code d'extension et en repli).
   */
  numberLine: boolean;
  /**
   * Localiser le cartouche noir du code d'extension (cartes récentes) et le lire seul,
   * inversé (prioritaire sur le code trouvé dans la zone basse).
   */
  setCodeBadge: boolean;
}

export const DEFAULT_READ_SETTINGS: ReadSettings = {
  detectCard: true,
  bottomZone: DEFAULT_ZONES.bottom,
  nameZone: DEFAULT_ZONES.name,
  readName: true,
  contrast: true,
  threshold: 'none',
  scale: 2,
  bottomPsm: '11',
  useWhitelist: false,
  splitBottom: false,
  numberLine: true,
  setCodeBadge: true,
};

export type CardMethod = 'contour détecté' | 'repli';

export interface ZoneRead {
  /** Zone recadrée, avant prétraitement. */
  raw: HTMLCanvasElement;
  /** Zone prétraitée, envoyée à l'OCR. */
  processed: HTMLCanvasElement;
  threshold: number | null;
  inverted: boolean;
  ocr: OcrResult;
}

export interface ParsedCard {
  number: CardNumber | null;
  setCode: string | null;
  name: string | null;
}

export interface ReadResult {
  method: CardMethod;
  corners: Corners | null;
  /** La carte redressée était à l'envers (carte couchée sur la photo) : relue après un demi-tour. */
  flipped: boolean;
  detectionError: string | null;
  card: HTMLCanvasElement;
  bottom: ZoneRead;
  /** Ligne du numéro localisée et lue seule (null si désactivée ou introuvable). */
  numberLine: ZoneRead | null;
  /** Cartouche du code d'extension lu seul (null si désactivé ou introuvable). */
  setCodeBadge: ZoneRead | null;
  name: ZoneRead | null;
  parsed: ParsedCard;
  timings: { label: string; ms: number }[];
}

const BOTTOM_WHITELIST = '0123456789/ ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Hauteur, en pixels, à laquelle on agrandit la ligne du numéro avant l'OCR. */
const NUMBER_LINE_HEIGHT = 80;

/** Hauteur, en pixels, à laquelle on agrandit l'intérieur du cartouche avant l'OCR. */
const BADGE_TEXT_HEIGHT = 64;

/** Le cartouche ne contient que des majuscules : le code et la langue (« PAL FR »). */
const BADGE_WHITELIST = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ ';

/**
 * Chaîne complète de lecture d'une carte :
 * phase 1, détection et redressement (OpenCV) ; phase 2, zones → prétraitement → OCR → parsing.
 */
@Injectable({ providedIn: 'root' })
export class CardReaderService {
  private readonly detector = inject(CardDetectorService);
  private readonly ocr = inject(OcrService);

  /**
   * @param source image d'origine (photo, image vidéo ou fichier)
   * @param fallback où prendre la carte si la détection échoue ou est désactivée
   */
  async read(
    source: HTMLCanvasElement,
    fallback: PixelRect,
    settings: ReadSettings,
  ): Promise<ReadResult> {
    const timings: ReadResult['timings'] = [];
    const time = async <T>(label: string, fn: () => T | Promise<T>): Promise<T> => {
      const start = performance.now();
      const value = await fn();
      timings.push({ label, ms: performance.now() - start });
      return value;
    };

    // Phase 1 : trouver et redresser la carte.
    let corners: Corners | null = null;
    let detectionError: string | null = null;
    if (settings.detectCard) {
      try {
        if (this.detector.state() !== 'ready') {
          await time('Chargement OpenCV', () => this.detector.warmUp());
        }
        corners = await time('Détection', () => this.detector.detect(source));
      } catch (e) {
        detectionError = e instanceof Error ? e.message : String(e);
      }
    }
    const found = corners;
    let card = found
      ? await time('Redressement', () => this.detector.warp(source, found))
      : await time('Recadrage', () => normalizeCard(source, fallback));

    // Phase 2 : lire les zones.
    let zones = await this.readZones(card, settings, time, timings);
    // Une carte couchée sur la photo est redressée dans un sens arbitraire : sans numéro lu,
    // on retente à l'envers et on garde la lecture la plus complète.
    let flipped = false;
    if (found && !zones.parsed.number) {
      const turned = rotate180(card);
      const retry = await this.readZones(turned, settings, time, timings);
      if (retry.parsed.number || (!zones.parsed.name && retry.parsed.name)) {
        card = turned;
        zones = retry;
        flipped = true;
      }
    }

    return {
      method: found ? 'contour détecté' : 'repli',
      corners: found,
      flipped,
      detectionError,
      card,
      ...zones,
      timings,
    };
  }

  /** Phase 2 : zones → prétraitement → OCR → parsing. */
  private async readZones(
    card: HTMLCanvasElement,
    settings: ReadSettings,
    time: <T>(label: string, fn: () => T | Promise<T>) => Promise<T>,
    timings: ReadResult['timings'],
  ): Promise<Pick<ReadResult, 'bottom' | 'numberLine' | 'setCodeBadge' | 'name' | 'parsed'>> {
    const bottomParts = settings.splitBottom
      ? splitZone(settings.bottomZone)
      : [settings.bottomZone];
    const bottomPreps = await time('Prétraitement bas', () =>
      bottomParts.map((zone) => this.prepareZone(card, zone, settings)),
    );
    const namePrep = settings.readName
      ? await time('Prétraitement nom', () => this.prepareZone(card, settings.nameZone, settings))
      : null;

    if (this.ocr.state() !== 'ready') {
      await time('Chargement OCR', () => this.ocr.warmUp());
    }
    const bottomOcrs: OcrResult[] = [];
    for (const prep of bottomPreps) {
      bottomOcrs.push(
        await this.ocr.recognize(prep.processed, {
          psm: settings.bottomPsm,
          whitelist: settings.useWhitelist ? BOTTOM_WHITELIST : '',
        }),
      );
    }
    const bottomOcr: OcrResult = {
      text: bottomOcrs.map((o) => o.text).join('\n'),
      confidence: bottomOcrs.reduce((sum, o) => sum + o.confidence, 0) / bottomOcrs.length,
      ms: bottomOcrs.reduce((sum, o) => sum + o.ms, 0),
    };
    const bottomPrep = mergePreps(bottomPreps);
    timings.push({ label: 'OCR bas', ms: bottomOcr.ms });
    const nameOcr = namePrep ? await this.ocr.recognize(namePrep.processed, { psm: '6' }) : null;
    if (nameOcr) timings.push({ label: 'OCR nom', ms: nameOcr.ms });

    const line = settings.numberLine
      ? await this.readNumberLine(card, timings, oldLayoutHint(bottomOcr.text))
      : null;
    const badge = settings.setCodeBadge ? await this.readSetCodeBadge(card, timings) : null;

    const parsed = await time('Parsing', () => {
      const bottom = parseBottomText(bottomOcr.text);
      return {
        ...bottom,
        number: line?.number ?? bottom.number,
        setCode: badge?.code ?? bottom.setCode,
        name: nameOcr ? parseCardName(nameOcr.text) : null,
      };
    });

    return {
      bottom: { ...bottomPrep, ocr: bottomOcr },
      numberLine: line?.read ?? null,
      setCodeBadge: badge?.read ?? null,
      name: namePrep && nameOcr ? { ...namePrep, ocr: nameOcr } : null,
      parsed,
    };
  }

  /**
   * Lit les lignes candidates du numéro, en bas à gauche (cartes récentes) et en bas à
   * droite (vieilles cartes), en alternant, de la plus contrastée à la moins contrastée,
   * jusqu'à trouver un numéro. Renvoie la dernière ligne lue.
   * @param oldFirst commencer par le bas à droite (copyright d'une vieille carte lu en bas)
   */
  private async readNumberLine(
    card: HTMLCanvasElement,
    timings: ReadResult['timings'],
    oldFirst: boolean,
  ): Promise<{ read: ZoneRead; number: CardNumber | null } | null> {
    const start = performance.now();
    const ctx = card.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const gray = toGrayscale(ctx.getImageData(0, 0, card.width, card.height).data);
    const lines = interleaveLines(
      numberLineCandidates(gray, card.width, card.height, 3, RECENT_NUMBER_REGION),
      numberLineCandidates(gray, card.width, card.height, 3, OLD_NUMBER_REGION),
      oldFirst,
    );
    timings.push({ label: 'Ligne du numéro', ms: performance.now() - start });

    let last: { read: ZoneRead; number: CardNumber | null } | null = null;
    for (const { line, region } of lines) {
      const rect = numberLineRect(line, card.width, card.height, region);
      const raw = cropToCanvas(card, rect, NUMBER_LINE_HEIGHT / rect.height);
      const processed = cropToCanvas(raw, { x: 0, y: 0, width: raw.width, height: raw.height });
      const pctx = processed.getContext('2d', { willReadFrequently: true });
      if (!pctx) break;
      const image = pctx.getImageData(0, 0, processed.width, processed.height);
      const lineGray = stretchContrast(toGrayscale(image.data), 0.01);
      const flat = stretchContrast(flattenLine(lineGray, processed.width, processed.height), 0.01);
      image.data.set(grayToRgba(flat));
      pctx.putImageData(image, 0, 0);
      const ocr = await this.ocr.recognize(withMargin(processed, 16), { psm: '7' });
      timings.push({ label: 'OCR ligne du numéro', ms: ocr.ms });
      const number = parseNumberLine(ocr.text);
      last = { read: { raw, processed, threshold: null, inverted: false, ocr }, number };
      if (number) break;
    }
    return last;
  }

  /**
   * Cartouche du code d'extension : localisé dans la carte redressée, recadré sans son cadre,
   * agrandi, inversé, puis lu en plusieurs versions (`badgeVariants`) comme une ligne de
   * majuscules ; le code retenu est celui de la majorité des lectures.
   */
  private async readSetCodeBadge(
    card: HTMLCanvasElement,
    timings: ReadResult['timings'],
  ): Promise<{ read: ZoneRead; code: string | null } | null> {
    const start = performance.now();
    const ctx = card.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    const gray = toGrayscale(ctx.getImageData(0, 0, card.width, card.height).data);
    const badge = findSetCodeBadge(gray, card.width, card.height);
    timings.push({ label: 'Cartouche du code', ms: performance.now() - start });
    if (!badge) return null;

    const rect = badgeTextRect(badge);
    const raw = cropToCanvas(card, rect, BADGE_TEXT_HEIGHT / rect.height);
    const rctx = raw.getContext('2d', { willReadFrequently: true });
    if (!rctx) return null;
    const variants = badgeVariants(
      toGrayscale(rctx.getImageData(0, 0, raw.width, raw.height).data),
    ).map((pixels) => grayCanvas(pixels, raw.width, raw.height));

    const texts: string[] = [];
    const ocrs: OcrResult[] = [];
    for (const variant of variants) {
      const ocr = await this.ocr.recognize(withMargin(variant, 16), {
        psm: '7',
        whitelist: BADGE_WHITELIST,
      });
      ocrs.push(ocr);
      texts.push(ocr.text.trim());
    }
    const ms = ocrs.reduce((sum, o) => sum + o.ms, 0);
    timings.push({ label: 'OCR cartouche du code', ms });
    const ocr: OcrResult = {
      text: texts.join(' | '),
      confidence: ocrs.reduce((sum, o) => sum + o.confidence, 0) / ocrs.length,
      ms,
    };
    return {
      read: { raw, processed: variants[0], threshold: null, inverted: true, ocr },
      code: voteBadgeCode(texts),
    };
  }

  private prepareZone(card: HTMLCanvasElement, zone: Zone, settings: ReadSettings) {
    const raw = cropToCanvas(card, zoneToRect(card, zone), settings.scale);
    const processed = cropToCanvas(raw, { x: 0, y: 0, width: raw.width, height: raw.height });
    const { threshold, inverted } = preprocessCanvas(processed, {
      contrast: settings.contrast,
      threshold: settings.threshold,
    });
    return { raw, processed, threshold, inverted };
  }
}

/**
 * Le texte du bas trahit-il une carte d'avant Noir et Blanc (2011), au numéro imprimé en bas
 * à droite ? Copyright de 2010 au plus tard (« ©1999 Wizards », « ©1995-2001 »).
 */
function oldLayoutHint(bottomText: string): boolean {
  const year = parseCopyrightYear(bottomText);
  return year !== null && year <= OLD_LAYOUT_LAST_YEAR;
}

/** Dernière année des cartes au numéro en bas à droite (avant Noir et Blanc). */
const OLD_LAYOUT_LAST_YEAR = 2010;

/** Canvas à partir de niveaux de gris. */
function grayCanvas(gray: Uint8Array, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  const image = ctx.createImageData(width, height);
  image.data.set(grayToRgba(gray));
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Copie entourée d'une marge blanche (Tesseract lit mal un texte collé au bord). */
function withMargin(source: HTMLCanvasElement, margin: number): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = source.width + 2 * margin;
  out.height = source.height + 2 * margin;
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(source, margin, margin);
  return out;
}

/** Copie de la carte tournée d'un demi-tour. */
function rotate180(card: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = card.width;
  out.height = card.height;
  const ctx = out.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  ctx.translate(card.width, card.height);
  ctx.rotate(Math.PI);
  ctx.drawImage(card, 0, 0);
  return out;
}

/** Coupe une zone en deux moitiés qui se chevauchent un peu. */
function splitZone(zone: Zone): Zone[] {
  return [
    { ...zone, width: zone.width * 0.55 },
    { ...zone, x: zone.x + zone.width * 0.45, width: zone.width * 0.55 },
  ];
}

/** Empile verticalement les zones (pour l'affichage sur la page de test). */
function mergePreps(
  preps: {
    raw: HTMLCanvasElement;
    processed: HTMLCanvasElement;
    threshold: number | null;
    inverted: boolean;
  }[],
) {
  if (preps.length === 1) return preps[0];
  const stack = (canvases: HTMLCanvasElement[]) => {
    const out = document.createElement('canvas');
    out.width = Math.max(...canvases.map((c) => c.width));
    out.height = canvases.reduce((sum, c) => sum + c.height, 0) + 8 * (canvases.length - 1);
    const ctx = out.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#888';
      ctx.fillRect(0, 0, out.width, out.height);
      let y = 0;
      for (const c of canvases) {
        ctx.drawImage(c, 0, y);
        y += c.height + 8;
      }
    }
    return out;
  };
  return {
    raw: stack(preps.map((p) => p.raw)),
    processed: stack(preps.map((p) => p.processed)),
    threshold: preps[0].threshold,
    inverted: preps.some((p) => p.inverted),
  };
}
