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

import { DUREE_CONFIRMATION_MS, EtatAjout, consigneAjout, texteAjout } from '../ajout/ajout-scan';
import { AjoutScanService } from '../ajout/ajout-scan.service';
import { CameraService } from '../camera.service';
import { CardCandidatesService } from '../card-candidates.service';
import { CardDetectorService } from '../card-detector.service';
import {
  CardReaderService,
  DEFAULT_READ_SETTINGS,
  ParsedCard,
  ReadResult,
} from '../card-reader.service';
import { ChoixCandidats } from '../choix/choix-candidats';
import { requeteCandidats } from '../choix/choix-candidats.models';
import { CardCandidate } from '../matching/candidate-ranking';
import { IndexedCard } from '../matching/card-index';
import { OcrService } from '../ocr.service';
import { CarteEtVariante, ChoixVariante } from '../variante/choix-variante';
import { CARD_RATIO, DEFAULT_ZONES, PixelRect, overlayToVideoRect } from '../image/card-zones';
import { EtapeScan, consigne, rectDansPhoto, resumeLecture } from './scan-ecran';

/** Issue d'une lecture : ce qui a été lu et les cartes proposées, ou l'erreur. */
type Lecture =
  { lu: ParsedCard; photo: string | null; candidats: CardCandidate[] } | { erreur: string };

/**
 * Écran de scan plein écran, sans la navigation (E7-01, maquette `ecrans/scan.html`) :
 * caméra, cadre de visée, déclencheur, puis lecture de la carte avec la chaîne de E3.
 * Après la lecture, l'écran de choix (E7-02) propose les cartes trouvées, ou la recherche
 * manuelle, puis le choix de la variante (E7-04). La carte est alors ajoutée à la
 * collection active (E7-05) et l'écran revient au viseur pour la carte suivante.
 */
@Component({
  selector: 'app-scan-page',
  imports: [ChoixCandidats, ChoixVariante, RouterLink],
  templateUrl: './scan.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScanPage implements OnDestroy {
  protected readonly camera = inject(CameraService);
  private readonly detecteur = inject(CardDetectorService);
  private readonly ocr = inject(OcrService);
  private readonly lecteur = inject(CardReaderService);
  private readonly candidats = inject(CardCandidatesService);
  private readonly ajouts = inject(AjoutScanService);

  protected readonly ratio = CARD_RATIO;
  protected readonly zones = DEFAULT_ZONES;

  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly viseur = viewChild.required<ElementRef<HTMLElement>>('viseur');

  private readonly enLecture = signal(false);
  protected readonly lecture = signal<Lecture | null>(null);
  /** Recherche manuelle ouverte sans lecture (« Chercher à la main »). */
  protected readonly rechercheManuelle = signal(false);
  /** La carte choisie par l'enfant, dont il choisit ensuite la variante. */
  protected readonly choisie = signal<IndexedCard | null>(null);
  /** La carte et sa variante, ajoutées à la collection (E7-05). */
  protected readonly retenue = signal<CarteEtVariante | null>(null);
  /** Où en est l'ajout de la carte retenue. */
  protected readonly ajout = signal<EtatAjout | null>(null);
  protected readonly texteAjout = computed(() => {
    const retenue = this.retenue();
    const ajout = this.ajout();
    return retenue && ajout ? texteAjout(ajout, retenue.carte.name, retenue.variant) : null;
  });
  /** Retour automatique au viseur après « Ajoutée ! ». */
  private retourAuViseur: ReturnType<typeof setTimeout> | undefined;
  /** Change à chaque nouveau scan : une réponse d'ajout arrivée trop tard est ignorée. */
  private tour = 0;

  protected readonly etape = computed<EtapeScan>(() => {
    if (this.enLecture()) return 'lecture';
    if (this.retenue()) return 'retenue';
    if (this.choisie()) return 'variante';
    if (this.rechercheManuelle()) return 'choix';
    const lecture = this.lecture();
    if (lecture) return this.resume()?.rien === false ? 'choix' : 'resultat';
    switch (this.camera.state()) {
      case 'on':
        return 'visee';
      case 'error':
        return 'erreurCamera';
      default:
        return 'demarrage';
    }
  });
  protected readonly consigne = computed(() => {
    const ajout = this.ajout();
    return this.etape() === 'retenue' && ajout ? consigneAjout(ajout) : consigne(this.etape());
  });
  protected readonly resume = computed(() => {
    const lecture = this.lecture();
    return lecture && 'lu' in lecture ? resumeLecture(lecture.lu) : null;
  });
  protected readonly photo = computed(() => {
    const lecture = this.lecture();
    return lecture && 'lu' in lecture ? lecture.photo : null;
  });
  protected readonly propositions = computed(() => {
    const lecture = this.lecture();
    return lecture && 'lu' in lecture ? lecture.candidats : [];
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
    clearTimeout(this.retourAuViseur);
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
      this.lecture.set({
        lu: lu.parsed,
        photo: photoDeLaCarte(lu),
        candidats: await this.chercherCandidats(lu),
      });
    } catch {
      this.lecture.set({ erreur: 'Je n’ai pas réussi à lire la carte.' });
    } finally {
      this.enLecture.set(false);
    }
  }

  protected recommencer(): void {
    clearTimeout(this.retourAuViseur);
    this.tour++;
    this.ajout.set(null);
    this.lecture.set(null);
    this.rechercheManuelle.set(false);
    this.choisie.set(null);
    this.retenue.set(null);
  }

  protected chercherAMain(): void {
    this.rechercheManuelle.set(true);
  }

  protected choisir(carte: IndexedCard): void {
    this.choisie.set(carte);
  }

  /** Retour au choix de la carte, avec les mêmes propositions. */
  protected changerDeCarte(): void {
    this.choisie.set(null);
  }

  protected retenir(retenue: CarteEtVariante): void {
    this.retenue.set(retenue);
    void this.suivreAjout(() => this.ajouts.ajouter(retenue));
  }

  /** La carte était déjà là : l'enfant en ajoute une de plus. */
  protected unDePlus(): void {
    const ajout = this.ajout();
    if (ajout?.statut !== 'doublon') return;
    void this.suivreAjout(() => this.ajouts.ajouterUnDePlus(ajout.carte));
  }

  protected reessayerAjout(): void {
    const retenue = this.retenue();
    if (retenue && this.ajout()?.statut === 'erreur') this.retenir(retenue);
  }

  /** Lance une écriture et affiche son issue ; une fois la carte ajoutée, retour au viseur. */
  private async suivreAjout(ecrire: () => Promise<EtatAjout>): Promise<void> {
    const tour = this.tour;
    this.ajout.set({ statut: 'enCours' });
    const etat = await ecrire();
    if (tour !== this.tour) return;
    this.ajout.set(etat);
    if (etat.statut === 'fait') {
      this.retourAuViseur = setTimeout(() => this.recommencer(), DUREE_CONFIRMATION_MS);
    }
  }

  /**
   * Cartes proposées pour la lecture (E5-06). Index des cartes injoignable : aucune, et
   * l'écran de choix passe à la recherche manuelle, qui dit elle-même ce qui ne va pas.
   */
  private async chercherCandidats(lu: ReadResult): Promise<CardCandidate[]> {
    if (resumeLecture(lu.parsed).rien) return [];
    const requete = requeteCandidats(lu.parsed, lu.name?.ocr.text ?? '', lu.bottom.ocr.text);
    return this.candidats.find(requete).catch(() => []);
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

/** Miniature de la carte redressée, pour la comparer aux propositions ; reste en mémoire. */
function photoDeLaCarte(lu: ReadResult): string | null {
  try {
    return lu.card.toDataURL('image/jpeg', 0.8);
  } catch {
    return null;
  }
}
