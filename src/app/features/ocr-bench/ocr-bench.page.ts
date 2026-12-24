import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe, PercentPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { appVersion } from '../../core/app-version';
import { CardCandidatesService } from '../scan/card-candidates.service';
import { CardReaderService, DEFAULT_READ_SETTINGS, ParsedCard } from '../scan/card-reader.service';
import { CardCandidate } from '../scan/matching/candidate-ranking';
import { parseCopyrightYear } from '../scan/parsing/card-text-parser';
import { BENCH_CARDS, BenchCard } from './bench-cards';
import { Expected, Score, score } from './bench-scoring';
import { SetInfo, blobToCanvas, fetchExpected } from './bench-tcgdex';
import { EssaiDirect } from './essai-direct';
import { Evaluation, codesAttendus, etiquettes } from './essai-direct.models';
import { REAL_PHOTOS } from './real-photos';

type BenchMode = 'live' | 'direct' | 'photo' | 'real';

/** Une entrée du banc : une carte TCGdex, et pour les vraies photos le fichier choisi. */
interface BenchItem extends BenchCard {
  file?: File;
}

interface BenchRow {
  card: BenchItem;
  expected: Expected | null;
  imageUrl: string | null;
  parsed: ParsedCard | null;
  score: Score | null;
  detected: boolean;
  bottomText: string;
  /** Texte lu dans le cartouche du code d'extension (null : cartouche introuvable). */
  badgeText: string | null;
  nameText: string;
  ms: number;
  /** Au plus 3 cartes proposées (E5-06). */
  candidates: CardCandidate[];
  /** Rang de la bonne carte parmi les candidats (1 à 3), null si absente. */
  rank: number | null;
  error: string | null;
}

interface Rate {
  ok: number;
  total: number;
}

/**
 * Banc d'essai : fait passer des cartes TCGdex dans la vraie chaîne de lecture et mesure
 * le taux de réussite (numéro, code, nom). Mode « photo » : la carte est posée de travers
 * sur un fond, floutée et recompressée, pour tester aussi la détection.
 */
@Component({
  selector: 'app-ocr-bench-page',
  imports: [FormsModule, DecimalPipe, PercentPipe, EssaiDirect],
  templateUrl: './ocr-bench.page.html',
  styleUrl: './ocr-bench.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OcrBenchPage implements OnInit {
  private readonly reader = inject(CardReaderService);
  private readonly candidateSearch = inject(CardCandidatesService);
  protected readonly version = appVersion;

  protected readonly mode = signal<BenchMode>('live');
  protected readonly era = signal<'toutes' | BenchCard['era']>('toutes');
  protected readonly splitBottom = signal(DEFAULT_READ_SETTINGS.splitBottom);
  protected readonly numberLine = signal(DEFAULT_READ_SETTINGS.numberLine);
  protected readonly setCodeBadge = signal(DEFAULT_READ_SETTINGS.setCodeBadge);
  protected readonly threshold = signal<'adaptive' | 'otsu' | 'none'>(
    DEFAULT_READ_SETTINGS.threshold === 'adaptive' || DEFAULT_READ_SETTINGS.threshold === 'otsu'
      ? DEFAULT_READ_SETTINGS.threshold
      : 'none',
  );
  protected readonly useWhitelist = signal(DEFAULT_READ_SETTINGS.useWhitelist);
  protected readonly running = signal(false);
  protected readonly rows = signal<BenchRow[]>([]);
  protected readonly copied = signal(false);
  /**
   * Étiquettes des vraies photos : REAL_PHOTOS, plus les photos enregistrées par l'essai en
   * direct (`dataset/evaluations.json`, lu par le récepteur de `npm run banc`).
   */
  protected readonly labels = signal<Readonly<Record<string, string>>>(REAL_PHOTOS);
  /** Vraies photos choisies dont le nom a une étiquette. */
  protected readonly photos = signal<File[]>([]);
  protected readonly unknownPhotos = signal(0);
  private stopRequested = false;

  protected readonly cards = computed<BenchItem[]>(() =>
    this.mode() === 'real'
      ? this.photos().map((file) => ({ id: this.labels()[file.name], era: 'récente', file }))
      : BENCH_CARDS.filter((c) => this.era() === 'toutes' || c.era === this.era()),
  );

  async ngOnInit(): Promise<void> {
    try {
      const response = await fetch('/banc-api/evaluations');
      if (!response.ok) return;
      const evaluations = (await response.json()) as Evaluation[];
      this.labels.set(etiquettes(REAL_PHOTOS, evaluations));
    } catch {
      // Pas de récepteur (production, `npm start`) : les étiquettes fixes suffisent.
    }
  }

  protected pickPhotos(event: Event): void {
    const files = Array.from((event.target as HTMLInputElement).files ?? []);
    const labels = this.labels();
    const known = files
      .filter((f) => f.name in labels)
      .sort((a, b) => a.name.localeCompare(b.name));
    this.photos.set(known);
    this.unknownPhotos.set(files.length - known.length);
  }

  protected readonly summary = computed(() => {
    const done = this.rows().filter((r) => r.score);
    const rate = (pick: (s: Score) => boolean | null, rows = done): Rate => {
      const relevant = rows.filter((r) => pick(r.score as Score) !== null);
      return { ok: relevant.filter((r) => pick(r.score as Score)).length, total: relevant.length };
    };
    const byEra = (era: BenchCard['era']) => done.filter((r) => r.card.era === era);
    return {
      count: done.length,
      number: rate((s) => s.number),
      code: rate((s) => s.code),
      name: rate((s) => s.name),
      nameInText: rate((s) => s.nameInText),
      found: rate((s) => s.number || s.nameInText),
      first: { ok: done.filter((r) => r.rank === 1).length, total: done.length },
      top3: { ok: done.filter((r) => r.rank !== null).length, total: done.length },
      detected: { ok: done.filter((r) => r.detected).length, total: done.length },
      recentNumber: rate((s) => s.number, byEra('récente')),
      oldNumber: rate((s) => s.number, byEra('ancienne')),
      oldName: rate((s) => s.name, byEra('ancienne')),
      avgMs: done.length ? done.reduce((sum, r) => sum + r.ms, 0) / done.length : 0,
    };
  });

  protected ratio(rate: Rate): number {
    return rate.total ? rate.ok / rate.total : 0;
  }

  protected stop(): void {
    this.stopRequested = true;
  }

  protected async run(): Promise<void> {
    if (this.running()) return;
    this.running.set(true);
    this.stopRequested = false;
    this.rows.set([]);
    // L'index des cartes (2 Mo la première fois) ne doit pas fausser le temps de la 1re carte.
    await this.candidateSearch.loadIndex();
    const sets = new Map<string, Promise<SetInfo>>();
    const cards = this.cards();
    for (const [index, card] of cards.entries()) {
      if (this.stopRequested) break;
      const row = await this.runOne(card, index, sets);
      this.rows.update((rows) => [...rows, row]);
    }
    this.running.set(false);
    // Pour lecture automatique (outils de test).
    (globalThis as unknown as Record<string, unknown>)['mathidexBench'] = {
      mode: this.mode(),
      threshold: this.threshold(),
      splitBottom: this.splitBottom(),
      numberLine: this.numberLine(),
      setCodeBadge: this.setCodeBadge(),
      useWhitelist: this.useWhitelist(),
      summary: this.summary(),
      rows: this.exportRows(),
    };
  }

  protected async copy(): Promise<void> {
    const data = {
      version: this.version,
      mode: this.mode(),
      threshold: this.threshold(),
      summary: this.summary(),
      rows: this.exportRows(),
    };
    await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    this.copied.set(true);
    setTimeout(() => this.copied.set(false), 2000);
  }

  private exportRows() {
    return this.rows().map((r) => ({
      id: r.card.id,
      photo: r.card.file?.name,
      attendu:
        r.expected &&
        `${r.expected.localId}/${r.expected.total} ${r.expected.codes[0] ?? ''} ${r.expected.name}`,
      lu: r.parsed && {
        numero: r.parsed.number ? `${r.parsed.number.localId}/${r.parsed.number.total}` : null,
        code: r.parsed.setCode,
        nom: r.parsed.name,
      },
      score: r.score,
      detectee: r.detected,
      texteBas: r.bottomText,
      texteCode: r.badgeText,
      texteNom: r.nameText,
      candidats: r.candidates.map((c) => `${c.card.id} ${c.score}`),
      rang: r.rank,
      ms: Math.round(r.ms),
      erreur: r.error,
    }));
  }

  private async runOne(
    card: BenchItem,
    index: number,
    sets: Map<string, Promise<SetInfo>>,
  ): Promise<BenchRow> {
    const row: BenchRow = {
      card,
      expected: null,
      imageUrl: null,
      parsed: null,
      score: null,
      detected: false,
      bottomText: '',
      badgeText: null,
      nameText: '',
      ms: 0,
      candidates: [],
      rank: null,
      error: null,
    };
    try {
      // Vraies photos : cartes de toutes les époques, code noté selon la série.
      const { card: data, expected } = await fetchExpected(card.id, sets, (info) =>
        card.file
          ? codesAttendus(info.serieId, info.codes)
          : card.era === 'récente'
            ? info.codes
            : [],
      );
      row.expected = expected;
      row.imageUrl = `${data.image}/low.webp`;
      let source: HTMLCanvasElement;
      if (card.file) {
        source = await blobToCanvas(card.file);
      } else {
        const cardImage = await blobToCanvas(await (await fetch(`${data.image}/high.png`)).blob());
        source = this.mode() === 'photo' ? simulatePhoto(cardImage, index) : cardImage;
      }

      const start = performance.now();
      const read = await this.reader.read(
        source,
        { x: 0, y: 0, width: source.width, height: source.height },
        {
          ...DEFAULT_READ_SETTINGS,
          threshold: this.threshold(),
          splitBottom: this.splitBottom(),
          numberLine: this.numberLine(),
          setCodeBadge: this.setCodeBadge(),
          useWhitelist: this.useWhitelist(),
        },
      );
      row.ms = performance.now() - start;
      row.parsed = read.parsed;
      row.detected = read.corners !== null;
      row.bottomText = read.bottom.ocr.text.trim();
      row.badgeText = read.setCodeBadge?.ocr.text.trim() ?? null;
      row.nameText = read.name?.ocr.text.trim() ?? '';
      row.score = score(read.parsed, row.expected, row.nameText);
      row.candidates = await this.candidateSearch.find({
        ...read.parsed,
        nameText: row.nameText,
        copyrightYear: parseCopyrightYear(row.bottomText),
      });
      const rank = row.candidates.findIndex((c) => c.card.id === card.id);
      row.rank = rank < 0 ? null : rank + 1;
    } catch (e) {
      row.error = e instanceof Error ? e.message : String(e);
    }
    return row;
  }
}

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed + 0x6d2b79f5;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Simule une photo : carte agrandie (comme une photo réelle), tournée de ±12°, décalée,
 * sur un fond sombre légèrement texturé, puis floutée. Reproductible pour un index donné.
 */
function simulatePhoto(card: HTMLCanvasElement, index: number): HTMLCanvasElement {
  const random = seeded(index + 1);
  const photo = document.createElement('canvas');
  photo.width = 2400;
  photo.height = 3200;
  const ctx = photo.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  const shade = 25 + Math.round(random() * 40);
  ctx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 15})`;
  ctx.fillRect(0, 0, photo.width, photo.height);
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = `rgba(255, 255, 255, ${random() * 0.05})`;
    ctx.fillRect(random() * photo.width, random() * photo.height, 20, 20);
  }
  const cardHeight = photo.height * (0.6 + random() * 0.2);
  const cardWidth = (cardHeight * card.width) / card.height;
  ctx.filter = 'blur(1.2px)';
  ctx.translate(
    photo.width / 2 + (random() - 0.5) * 300,
    photo.height / 2 + (random() - 0.5) * 300,
  );
  ctx.rotate(((random() - 0.5) * 24 * Math.PI) / 180);
  ctx.drawImage(card, -cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight);
  return photo;
}
