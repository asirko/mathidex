import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { CameraService } from '../camera.service';
import { CardCandidatesService } from '../card-candidates.service';
import { CardDetectorService } from '../card-detector.service';
import { CardReaderService, DEFAULT_READ_SETTINGS, ParsedCard } from '../card-reader.service';
import { OcrService } from '../ocr.service';
import { CARD_RATIO, DEFAULT_ZONES, PixelRect, overlayToVideoRect } from '../image/card-zones';
import { EtapeScan, consigne, rectDansPhoto, resumeLecture } from './scan-ecran';

/** Issue d'une lecture : ce qui a été lu, ou l'erreur. */
type Lecture = { lu: ParsedCard } | { erreur: string };

/**
 * Écran de scan plein écran, sans la navigation (E7-01, maquette `ecrans/scan.html`) :
 * caméra, cadre de visée, déclencheur, puis lecture de la carte avec la chaîne de E3.
 * En attendant le choix des candidats (E7-02), affiche ce qui a été lu.
 */
@Component({
  selector: 'app-scan-page',
  imports: [RouterLink],
  templateUrl: './scan.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScanPage implements OnDestroy {
  protected readonly camera = inject(CameraService);
  private readonly detecteur = inject(CardDetectorService);
  private readonly ocr = inject(OcrService);
  private readonly lecteur = inject(CardReaderService);
  private readonly candidats = inject(CardCandidatesService);

  protected readonly ratio = CARD_RATIO;
  protected readonly zones = DEFAULT_ZONES;

  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly viseur = viewChild.required<ElementRef<HTMLElement>>('viseur');

  private readonly enLecture = signal(false);
  protected readonly lecture = signal<Lecture | null>(null);

  protected readonly etape = computed<EtapeScan>(() => {
    if (this.enLecture()) return 'lecture';
    if (this.lecture()) return 'resultat';
    switch (this.camera.state()) {
      case 'on':
        return 'visee';
      case 'error':
        return 'erreurCamera';
      default:
        return 'demarrage';
    }
  });
  protected readonly consigne = computed(() => consigne(this.etape()));
  protected readonly resume = computed(() => {
    const lecture = this.lecture();
    return lecture && 'lu' in lecture ? resumeLecture(lecture.lu) : null;
  });
  protected readonly erreurLecture = computed(() => {
    const lecture = this.lecture();
    return lecture && 'erreur' in lecture ? lecture.erreur : null;
  });

  constructor() {
    afterNextRender(() => {
      void this.demarrerCamera();
      // Chargés pendant que l'enfant cadre la carte : la lecture sera plus rapide.
      this.detecteur.warmUp().catch(() => undefined);
      this.ocr.warmUp().catch(() => undefined);
      this.candidats.loadIndex().catch(() => undefined);
    });
  }

  ngOnDestroy(): void {
    this.camera.stop();
  }

  protected async demarrerCamera(): Promise<void> {
    await this.camera.start(this.video().nativeElement);
  }

  protected async declencher(): Promise<void> {
    if (this.etape() !== 'visee') return;
    this.enLecture.set(true);
    try {
      const { image, repli } = await this.capturer();
      const lu = await this.lecteur.read(image, repli, DEFAULT_READ_SETTINGS);
      this.lecture.set({ lu: lu.parsed });
    } catch {
      this.lecture.set({ erreur: 'Je n’ai pas réussi à lire la carte.' });
    } finally {
      this.enLecture.set(false);
    }
  }

  protected recommencer(): void {
    this.lecture.set(null);
  }

  /** Vraie photo si possible (plus nette), sinon l'image courante de la vidéo. */
  private async capturer(): Promise<{ image: HTMLCanvasElement; repli: PixelRect }> {
    const video = this.video().nativeElement;
    const cadre = overlayToVideoRect(video, this.viseur().nativeElement);
    const photo = await this.camera.takePhoto();
    if (!photo) return { image: this.camera.grabFrame(video), repli: cadre };

    const bitmap = await createImageBitmap(photo);
    const image = document.createElement('canvas');
    image.width = bitmap.width;
    image.height = bitmap.height;
    image.getContext('2d')?.drawImage(bitmap, 0, 0);
    bitmap.close();
    const repli = rectDansPhoto(
      cadre,
      { width: video.videoWidth, height: video.videoHeight },
      { width: image.width, height: image.height },
    );
    return { image, repli };
  }
}
