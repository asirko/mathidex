import { Injectable, signal } from '@angular/core';
import type { Worker as TesseractWorker } from 'tesseract.js';

export type OcrState = 'idle' | 'loading' | 'ready' | 'error';

export interface OcrOptions {
  /** Mode de segmentation Tesseract (PSM), ex. '6' bloc, '7' ligne, '11' texte épars. */
  psm: string;
  /** Caractères autorisés ; vide = tous. */
  whitelist?: string;
}

export interface OcrResult {
  text: string;
  /** Confiance moyenne 0–100. */
  confidence: number;
  /** Durée de la reconnaissance seule, en ms. */
  ms: number;
}

/** Chemins servis par notre Hosting (voir angular.json et ADR 0006). */
const TESSERACT_PATHS = {
  workerPath: '/tesseract/worker.min.js',
  corePath: '/tesseract/core',
  langPath: '/tesseract/lang',
};

/**
 * OCR dans le navigateur. Tesseract.js (et son Web Worker) n'est chargé qu'au premier
 * appel, puis réutilisé.
 */
@Injectable({ providedIn: 'root' })
export class OcrService {
  readonly state = signal<OcrState>('idle');
  /** Progression du chargement (0–1) et étape en cours. */
  readonly progress = signal<{ status: string; value: number } | null>(null);
  /** Durée du chargement de Tesseract (worker, moteur, langues), en ms. */
  readonly loadMs = signal<number | null>(null);
  readonly error = signal<string | null>(null);

  private worker: Promise<TesseractWorker> | null = null;

  /** Précharge le moteur (utile dès l'ouverture de l'écran de scan). */
  warmUp(): Promise<TesseractWorker> {
    this.worker ??= this.createWorker();
    return this.worker;
  }

  async recognize(image: HTMLCanvasElement, options: OcrOptions): Promise<OcrResult> {
    const worker = await this.warmUp();
    await worker.setParameters({
      // PSM est une enum de chaînes côté Tesseract.js.
      tessedit_pageseg_mode: options.psm as never,
      tessedit_char_whitelist: options.whitelist ?? '',
    });
    const start = performance.now();
    const { data } = await worker.recognize(image);
    return { text: data.text, confidence: data.confidence, ms: performance.now() - start };
  }

  async terminate(): Promise<void> {
    const worker = this.worker;
    this.worker = null;
    this.state.set('idle');
    if (worker) await (await worker).terminate();
  }

  private async createWorker(): Promise<TesseractWorker> {
    this.state.set('loading');
    this.error.set(null);
    const start = performance.now();
    try {
      // Tesseract.js est en CommonJS : en build de production, l'import dynamique
      // l'expose sous `default`, en développement directement.
      const module = await import('tesseract.js');
      const { createWorker, OEM } = (
        'default' in module && module.default ? module.default : module
      ) as typeof module;
      const worker = await createWorker(['fra', 'eng'], OEM.LSTM_ONLY, {
        ...TESSERACT_PATHS,
        gzip: true,
        workerBlobURL: false,
        logger: (m) => this.progress.set({ status: m.status, value: m.progress }),
      });
      this.loadMs.set(performance.now() - start);
      this.state.set('ready');
      this.progress.set(null);
      return worker;
    } catch (e) {
      this.worker = null;
      this.state.set('error');
      this.error.set(e instanceof Error ? e.message : String(e));
      throw e;
    }
  }
}
