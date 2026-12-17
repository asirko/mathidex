import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { appVersion } from '../../core/app-version';
import { CameraService } from '../scan/camera.service';
import { CardDetectorService } from '../scan/card-detector.service';
import { OcrResult, OcrService } from '../scan/ocr.service';
import {
  CARD_RATIO,
  DEFAULT_ZONES,
  PixelRect,
  Zone,
  cropToCanvas,
  normalizeCard,
  overlayToVideoRect,
  preprocessCanvas,
  zoneToRect,
} from '../scan/image/card-zones';
import { Corners } from '../scan/image/card-geometry';
import { CardNumber, parseBottomText, parseCardName } from '../scan/parsing/card-text-parser';

interface ZoneAnalysis {
  rawUrl: string;
  processedUrl: string;
  threshold: number | null;
  inverted: boolean;
  ocr: OcrResult;
}

type SourceKind = 'photo' | 'vidéo' | 'fichier';
type CardMethod = 'contour détecté' | 'cadre de visée' | 'image entière';

/** Image de départ, gardée pour relancer l'analyse ou la télécharger. */
interface SourceImage {
  canvas: HTMLCanvasElement;
  kind: SourceKind;
  captureMs: number;
  /** Où prendre la carte si la détection échoue. */
  fallback: PixelRect;
  /** Fichier d'origine (photo ou image importée), sinon null. */
  blob: Blob | null;
}

interface Analysis {
  at: Date;
  source: SourceKind;
  sourceSize: string;
  sourceUrl: string;
  method: CardMethod;
  detectionError: string | null;
  cardUrl: string;
  bottom: ZoneAnalysis;
  name: ZoneAnalysis | null;
  parsed: { number: CardNumber | null; setCode: string | null; name: string | null };
  timings: { label: string; ms: number }[];
  totalMs: number;
}

const BOTTOM_WHITELIST = '0123456789/ ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Page de mise au point de la reconnaissance :
 * photo → détection et redressement de la carte (OpenCV) → zones → OCR → parsing,
 * avec le temps de chaque étape. Sert à valider l'approche sur la tablette.
 */
@Component({
  selector: 'app-ocr-test-page',
  imports: [FormsModule, DecimalPipe],
  templateUrl: './ocr-test.page.html',
  styleUrl: './ocr-test.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OcrTestPage implements OnDestroy {
  protected readonly camera = inject(CameraService);
  protected readonly detector = inject(CardDetectorService);
  protected readonly ocr = inject(OcrService);
  protected readonly cardRatio = CARD_RATIO;
  protected readonly version = appVersion;

  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly guide = viewChild.required<ElementRef<HTMLElement>>('guide');

  // Réglages
  protected readonly detectCard = signal(true);
  protected readonly usePhoto = signal(true);
  protected readonly bottomZone = signal<Zone>({ ...DEFAULT_ZONES.bottom });
  protected readonly nameZone = signal<Zone>({ ...DEFAULT_ZONES.name });
  protected readonly readName = signal(true);
  protected readonly contrast = signal(true);
  protected readonly thresholdMode = signal<'otsu' | 'none' | 'fixed'>('otsu');
  protected readonly fixedThreshold = signal(128);
  protected readonly scale = signal(2);
  protected readonly bottomPsm = signal('11');
  protected readonly useWhitelist = signal(true);

  // État
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly result = signal<Analysis | null>(null);
  protected readonly history = signal<Analysis[]>([]);
  protected readonly copied = signal(false);
  private readonly lastSource = signal<SourceImage | null>(null);
  protected readonly hasSource = computed(() => this.lastSource() !== null);

  ngOnDestroy(): void {
    this.camera.stop();
  }

  protected async startCamera(): Promise<void> {
    await this.camera.start(this.video().nativeElement);
    // On charge OpenCV et Tesseract pendant que l'utilisateur cadre la carte.
    this.detector.warmUp().catch(() => undefined);
    this.ocr.warmUp().catch(() => undefined);
  }

  protected stopCamera(): void {
    this.camera.stop();
  }

  protected async capture(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    const video = this.video().nativeElement;
    const start = performance.now();
    const guideRect = overlayToVideoRect(video, this.guide().nativeElement);
    const blob = this.usePhoto() ? await this.camera.takePhoto() : null;
    let source: SourceImage;
    if (blob) {
      const canvas = await blobToCanvas(blob);
      // Repli approximatif : la photo couvre en principe le même champ que la vidéo.
      const sx = canvas.width / video.videoWidth;
      const sy = canvas.height / video.videoHeight;
      const fallback = {
        x: guideRect.x * sx,
        y: guideRect.y * sy,
        width: guideRect.width * sx,
        height: guideRect.height * sy,
      };
      source = { canvas, kind: 'photo', captureMs: performance.now() - start, fallback, blob };
    } else {
      const canvas = this.camera.grabFrame(video);
      source = { canvas, kind: 'vidéo', captureMs: performance.now() - start, fallback: guideRect, blob: null };
    }
    this.lastSource.set(source);
    this.busy.set(false);
    await this.analyze();
  }

  protected async importFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const start = performance.now();
    const canvas = await blobToCanvas(file);
    this.lastSource.set({
      canvas,
      kind: 'fichier',
      captureMs: performance.now() - start,
      fallback: { x: 0, y: 0, width: canvas.width, height: canvas.height },
      blob: file,
    });
    await this.analyze();
  }

  /** Relance l'analyse de la dernière image avec les réglages actuels. */
  protected async reanalyze(): Promise<void> {
    await this.analyze();
  }

  /** Enregistre l'image d'origine sur l'appareil, pour constituer un jeu de test. */
  protected downloadSource(): void {
    const source = this.lastSource();
    if (!source) return;
    const save = (blob: Blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      link.href = url;
      link.download = `mathidex-${stamp}.${blob.type === 'image/png' ? 'png' : 'jpg'}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    if (source.blob) save(source.blob);
    else source.canvas.toBlob((blob) => blob && save(blob), 'image/jpeg', 0.92);
  }

  protected setZone(which: 'bottom' | 'name', key: keyof Zone, value: number): void {
    const target = which === 'bottom' ? this.bottomZone : this.nameZone;
    target.update((zone) => ({ ...zone, [key]: value }));
  }

  protected resetSettings(): void {
    this.detectCard.set(true);
    this.usePhoto.set(true);
    this.bottomZone.set({ ...DEFAULT_ZONES.bottom });
    this.nameZone.set({ ...DEFAULT_ZONES.name });
    this.contrast.set(true);
    this.thresholdMode.set('otsu');
    this.fixedThreshold.set(128);
    this.scale.set(2);
    this.bottomPsm.set('11');
    this.useWhitelist.set(true);
    this.readName.set(true);
  }

  protected async copyHistory(): Promise<void> {
    const rows = this.history().map((a) => ({
      date: a.at.toISOString(),
      source: a.source,
      tailleImage: a.sourceSize,
      carte: a.method,
      erreurDetection: a.detectionError,
      numero: a.parsed.number ? `${a.parsed.number.localId}/${a.parsed.number.total}` : null,
      code: a.parsed.setCode,
      nom: a.parsed.name,
      texteBas: a.bottom.ocr.text.trim(),
      confianceBas: Math.round(a.bottom.ocr.confidence),
      texteNom: a.name?.ocr.text.trim() ?? null,
      confianceNom: a.name ? Math.round(a.name.ocr.confidence) : null,
      tempsMs: Object.fromEntries(a.timings.map((t) => [t.label, Math.round(t.ms)])),
      reglages: this.settingsSnapshot(),
      appareil: { ecran: `${screen.width}×${screen.height}`, camera: this.camera.resolution() },
    }));
    await navigator.clipboard.writeText(JSON.stringify(rows, null, 2));
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 2000);
  }

  private async analyze(): Promise<void> {
    const source = this.lastSource();
    if (!source || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    const timings: Analysis['timings'] = [
      { label: source.kind === 'fichier' ? 'Import' : `Capture (${source.kind})`, ms: source.captureMs },
    ];
    const time = async <T>(label: string, fn: () => T | Promise<T>): Promise<T> => {
      const start = performance.now();
      const value = await fn();
      timings.push({ label, ms: performance.now() - start });
      return value;
    };

    try {
      // Phase 1 : trouver et redresser la carte.
      let corners: Corners | null = null;
      let detectionError: string | null = null;
      if (this.detectCard()) {
        try {
          if (this.detector.state() !== 'ready') {
            await time('Chargement OpenCV', () => this.detector.warmUp());
          }
          corners = await time('Détection', () => this.detector.detect(source.canvas));
        } catch (e) {
          detectionError = e instanceof Error ? e.message : String(e);
        }
      }
      let card: HTMLCanvasElement;
      let method: CardMethod;
      if (corners) {
        const found = corners;
        card = await time('Redressement', () => this.detector.warp(source.canvas, found));
        method = 'contour détecté';
      } else {
        card = await time('Recadrage', () => normalizeCard(source.canvas, source.fallback));
        method = source.kind === 'fichier' ? 'image entière' : 'cadre de visée';
      }

      // Phase 2 : lire les zones de la carte.
      const bottomPrep = await time('Prétraitement bas', () => this.prepareZone(card, this.bottomZone()));
      const namePrep = this.readName()
        ? await time('Prétraitement nom', () => this.prepareZone(card, this.nameZone()))
        : null;

      if (this.ocr.state() !== 'ready') {
        await time('Chargement OCR', () => this.ocr.warmUp());
      }
      const bottomOcr = await this.ocr.recognize(bottomPrep.canvas, {
        psm: this.bottomPsm(),
        whitelist: this.useWhitelist() ? BOTTOM_WHITELIST : '',
      });
      timings.push({ label: 'OCR bas', ms: bottomOcr.ms });
      const nameOcr = namePrep ? await this.ocr.recognize(namePrep.canvas, { psm: '6' }) : null;
      if (nameOcr) timings.push({ label: 'OCR nom', ms: nameOcr.ms });

      const parsed = await time('Parsing', () => ({
        ...parseBottomText(bottomOcr.text),
        name: nameOcr ? parseCardName(nameOcr.text) : null,
      }));

      const analysis: Analysis = {
        at: new Date(),
        source: source.kind,
        sourceSize: `${source.canvas.width} × ${source.canvas.height}`,
        sourceUrl: drawSourcePreview(source.canvas, corners ?? rectCorners(source.fallback), !!corners),
        method,
        detectionError,
        cardUrl: this.drawCardPreview(card),
        bottom: { ...bottomPrep.view, ocr: bottomOcr },
        name: namePrep && nameOcr ? { ...namePrep.view, ocr: nameOcr } : null,
        parsed,
        timings,
        totalMs: timings.reduce((sum, t) => sum + t.ms, 0),
      };
      this.result.set(analysis);
      this.history.update((list) => [analysis, ...list].slice(0, 30));
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.busy.set(false);
    }
  }

  private prepareZone(card: HTMLCanvasElement, zone: Zone) {
    const canvas = cropToCanvas(card, zoneToRect(card, zone), this.scale());
    const rawUrl = canvas.toDataURL('image/png');
    const mode = this.thresholdMode();
    const { threshold, inverted } = preprocessCanvas(canvas, {
      contrast: this.contrast(),
      threshold: mode === 'fixed' ? this.fixedThreshold() : mode,
    });
    return { canvas, view: { rawUrl, processedUrl: canvas.toDataURL('image/png'), threshold, inverted } };
  }

  /** Miniature de la carte redressée avec les zones lues encadrées. */
  private drawCardPreview(card: HTMLCanvasElement): string {
    const preview = cropToCanvas(card, { x: 0, y: 0, width: card.width, height: card.height }, 0.3);
    const ctx = preview.getContext('2d');
    if (ctx) {
      ctx.lineWidth = 3;
      const zones: [Zone, string][] = [[this.bottomZone(), '#e63946']];
      if (this.readName()) zones.push([this.nameZone(), '#1d8cf8']);
      for (const [zone, color] of zones) {
        ctx.strokeStyle = color;
        ctx.strokeRect(
          zone.x * preview.width,
          zone.y * preview.height,
          zone.width * preview.width,
          zone.height * preview.height,
        );
      }
    }
    return preview.toDataURL('image/jpeg', 0.8);
  }

  private settingsSnapshot() {
    return {
      detection: this.detectCard(),
      photoPleineResolution: this.usePhoto(),
      zoneBas: this.bottomZone(),
      zoneNom: this.readName() ? this.nameZone() : null,
      contraste: this.contrast(),
      seuil: this.thresholdMode() === 'fixed' ? this.fixedThreshold() : this.thresholdMode(),
      agrandissement: this.scale(),
      psmBas: this.bottomPsm(),
      listeBlanche: this.useWhitelist(),
    };
  }
}

async function blobToCanvas(blob: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
  bitmap.close();
  return canvas;
}

function rectCorners(r: PixelRect): Corners {
  return [
    { x: r.x, y: r.y },
    { x: r.x + r.width, y: r.y },
    { x: r.x + r.width, y: r.y + r.height },
    { x: r.x, y: r.y + r.height },
  ];
}

/** Miniature de l'image d'origine avec le contour retenu (vert : détecté, orange : repli). */
function drawSourcePreview(source: HTMLCanvasElement, corners: Corners, detected: boolean): string {
  const scale = Math.min(1, 600 / Math.max(source.width, source.height));
  const preview = cropToCanvas(source, { x: 0, y: 0, width: source.width, height: source.height }, scale);
  const ctx = preview.getContext('2d');
  if (ctx) {
    ctx.lineWidth = 4;
    ctx.strokeStyle = detected ? '#2dc653' : '#f4a261';
    ctx.beginPath();
    corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x * scale, p.y * scale) : ctx.lineTo(p.x * scale, p.y * scale)));
    ctx.closePath();
    ctx.stroke();
  }
  return preview.toDataURL('image/jpeg', 0.8);
}
