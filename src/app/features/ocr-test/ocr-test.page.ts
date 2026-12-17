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

import { CameraService } from '../scan/camera.service';
import { OcrResult, OcrService } from '../scan/ocr.service';
import {
  CARD_RATIO,
  DEFAULT_ZONES,
  Zone,
  cropToCanvas,
  normalizeCard,
  overlayToVideoRect,
  preprocessCanvas,
  zoneToRect,
} from '../scan/image/card-zones';
import { CardNumber, parseBottomText, parseCardName } from '../scan/parsing/card-text-parser';

interface ZoneAnalysis {
  rawUrl: string;
  processedUrl: string;
  threshold: number | null;
  inverted: boolean;
  ocr: OcrResult;
}

interface Analysis {
  at: Date;
  source: 'caméra' | 'fichier';
  cardUrl: string;
  bottom: ZoneAnalysis;
  name: ZoneAnalysis | null;
  parsed: { number: CardNumber | null; setCode: string | null; name: string | null };
  timings: { label: string; ms: number }[];
  totalMs: number;
}

const BOTTOM_WHITELIST = '0123456789/ ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Page de mise au point de la reconnaissance : photo → zones recadrées → OCR → parsing,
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
  protected readonly ocr = inject(OcrService);
  protected readonly cardRatio = CARD_RATIO;

  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly guide = viewChild.required<ElementRef<HTMLElement>>('guide');

  // Réglages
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
  protected readonly hasCapture = computed(() => this.result() !== null);

  private lastCard: { canvas: HTMLCanvasElement; source: Analysis['source']; captureMs: number } | null =
    null;

  ngOnDestroy(): void {
    this.camera.stop();
  }

  protected async startCamera(): Promise<void> {
    await this.camera.start(this.video().nativeElement);
    // On charge Tesseract en parallèle, pendant que l'utilisateur cadre la carte.
    this.ocr.warmUp().catch(() => undefined);
  }

  protected stopCamera(): void {
    this.camera.stop();
  }

  protected async capture(): Promise<void> {
    const video = this.video().nativeElement;
    const start = performance.now();
    const rect = overlayToVideoRect(video, this.guide().nativeElement);
    const canvas = normalizeCard(video, rect);
    this.lastCard = { canvas, source: 'caméra', captureMs: performance.now() - start };
    await this.analyze();
  }

  protected async importFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const start = performance.now();
    const bitmap = await createImageBitmap(file);
    const canvas = normalizeCard(bitmap, { x: 0, y: 0, width: bitmap.width, height: bitmap.height });
    bitmap.close();
    this.lastCard = { canvas, source: 'fichier', captureMs: performance.now() - start };
    await this.analyze();
  }

  /** Relance l'analyse de la dernière image avec les réglages actuels. */
  protected async reanalyze(): Promise<void> {
    if (this.lastCard) await this.analyze();
  }

  protected setZone(which: 'bottom' | 'name', key: keyof Zone, value: number): void {
    const target = which === 'bottom' ? this.bottomZone : this.nameZone;
    target.update((zone) => ({ ...zone, [key]: value }));
  }

  protected resetSettings(): void {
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
    if (!this.lastCard || this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    const { canvas: card, source, captureMs } = this.lastCard;
    const timings: Analysis['timings'] = [{ label: source === 'caméra' ? 'Capture' : 'Import', ms: captureMs }];
    const time = async <T>(label: string, fn: () => T | Promise<T>): Promise<T> => {
      const start = performance.now();
      const value = await fn();
      timings.push({ label, ms: performance.now() - start });
      return value;
    };

    try {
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
        source,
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

  /** Miniature de la carte avec les zones lues encadrées. */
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
