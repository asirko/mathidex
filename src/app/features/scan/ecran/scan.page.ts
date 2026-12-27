import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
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
import { GuidageDirectService } from '../guidage/guidage-direct.service';
import { consigneGuidage, pretACapturer } from '../guidage/guidage';
import { CarteEtExemplaires, ChoixVariante } from '../variante/choix-variante';
import { CARD_RATIO, DEFAULT_ZONES, PixelRect, overlayToVideoRect } from '../image/card-zones';
import { EtapeScan, consigne, rectDansPhoto, resumeLecture } from './scan-ecran';

/** Issue d'une lecture : ce qui a été lu et les cartes proposées, ou l'erreur. */
type Lecture =
  { lu: ParsedCard; photo: string | null; candidats: CardCandidate[] } | { erreur: string };

/**
 * Écran de scan plein écran, sans la navigation (E7-01, maquette `ecrans/scan.html`) :
 * caméra, cadre de visée, déclencheur, puis lecture de la carte avec la chaîne de E3.
 * Après la lecture, l'écran de choix (E7-02) propose les cartes trouvées, ou la recherche
 * manuelle, puis le nombre d'exemplaires par version (E7-08). Ils sont alors ajoutés à la
 * collection active (E7-05) et l'écran revient, pour la carte suivante, au viseur ou à la
 * recherche manuelle si l'enfant l'avait choisie (E7-10).
 *
 * Pendant la visée, le guidage en direct (E7-06) dessine le contour de la carte, dit à
 * l'enfant quoi corriger et déclenche la capture tout seul quand la carte est bien placée.
 */
@Component({
  selector: 'app-scan-page',
  imports: [ChoixCandidats, ChoixVariante, RouterLink],
  templateUrl: './scan.page.html',
  providers: [GuidageDirectService],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScanPage implements OnDestroy {
  protected readonly camera = inject(CameraService);
  private readonly detecteur = inject(CardDetectorService);
  private readonly ocr = inject(OcrService);
  private readonly lecteur = inject(CardReaderService);
  private readonly candidats = inject(CardCandidatesService);
  private readonly ajouts = inject(AjoutScanService);
  private readonly guidage = inject(GuidageDirectService);

  protected readonly ratio = CARD_RATIO;
  protected readonly zones = DEFAULT_ZONES;

  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly viseur = viewChild.required<ElementRef<HTMLElement>>('viseur');

  private readonly enLecture = signal(false);
  protected readonly lecture = signal<Lecture | null>(null);
  /** Recherche manuelle choisie par l'enfant, avec ou sans lecture ; gardée d'une carte à l'autre. */
  protected readonly rechercheManuelle = signal(false);
  /** La carte choisie par l'enfant, dont il indique ensuite les exemplaires. */
  protected readonly choisie = signal<IndexedCard | null>(null);
  /** La carte et ses exemplaires par version, ajoutés à la collection (E7-05). */
  protected readonly retenue = signal<CarteEtExemplaires | null>(null);
  /** Où en est l'ajout de la carte retenue. */
  protected readonly ajout = signal<EtatAjout | null>(null);
  protected readonly texteAjout = computed(() => {
    const retenue = this.retenue();
    const ajout = this.ajout();
    return retenue && ajout ? texteAjout(ajout, retenue.carte.name, retenue.exemplaires) : null;
  });
  /** Passage automatique à la carte suivante après « Ajoutée ! ». */
  private passageALaSuivante: ReturnType<typeof setTimeout> | undefined;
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
  /** Guidage en direct actif : on est en visée et le worker répond. */
  private readonly guide = computed(() => this.etape() === 'visee' && this.guidage.disponible());
  protected readonly consigne = computed(() => {
    if (this.guide()) return consigneGuidage(this.guidage.etat());
    const ajout = this.ajout();
    return this.etape() === 'retenue' && ajout ? consigneAjout(ajout) : consigne(this.etape());
  });
  /**
   * Contour de la carte à dessiner sur la vidéo, dans les pixels de l'image analysée : le
   * SVG prend sa taille et se cale sur la vidéo comme elle (`object-fit: cover`).
   */
  protected readonly contour = computed(() => {
    if (!this.guide()) return null;
    const etat = this.guidage.etat();
    const mesure = etat.mesure;
    if (!mesure?.coins) return null;
    return {
      vue: `0 0 ${mesure.largeur} ${mesure.hauteur}`,
      points: mesure.coins.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
      bienPlacee: etat.probleme === null && !etat.coinsCapture,
    };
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
      void this.demarrerCamera().then(() =>
        this.guidage.demarrer(this.video().nativeElement, () => this.etape() === 'visee'),
      );
      // Chargés pendant que l'enfant cadre la carte : la lecture sera plus rapide.
      this.detecteur.warmUp().catch(() => undefined);
      this.ocr.warmUp().catch(() => undefined);
      this.candidats.loadIndex().catch(() => undefined);
    });
    // Capture automatique : la carte est bien placée depuis assez longtemps.
    effect(() => {
      if (this.etape() === 'visee' && pretACapturer(this.guidage.etat())) {
        untracked(() => void this.declencher());
      }
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.passageALaSuivante);
    this.camera.stop();
  }

  protected async demarrerCamera(): Promise<void> {
    await this.camera.start(this.video().nativeElement);
  }

  protected async declencher(): Promise<void> {
    if (this.etape() !== 'visee') return;
    this.guidage.marquerCapture();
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

  /** Retour au viseur. */
  protected recommencer(): void {
    this.rechercheManuelle.set(false);
    this.suivante();
  }

  /** Carte suivante, trouvée comme la précédente : au viseur ou à la main. */
  protected suivante(): void {
    clearTimeout(this.passageALaSuivante);
    this.tour++;
    this.ajout.set(null);
    this.lecture.set(null);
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

  protected retenir(retenue: CarteEtExemplaires): void {
    this.retenue.set(retenue);
    void this.suivreAjout(() => this.ajouts.ajouter(retenue));
  }

  protected reessayerAjout(): void {
    const retenue = this.retenue();
    if (retenue && this.ajout()?.statut === 'erreur') this.retenir(retenue);
  }

  /** Lance une écriture et affiche son issue ; une fois la carte ajoutée, passe à la suivante. */
  private async suivreAjout(ecrire: () => Promise<EtatAjout>): Promise<void> {
    const tour = this.tour;
    this.ajout.set({ statut: 'enCours' });
    const etat = await ecrire();
    if (tour !== this.tour) return;
    this.ajout.set(etat);
    if (etat.statut === 'fait') {
      this.passageALaSuivante = setTimeout(() => this.suivante(), DUREE_CONFIRMATION_MS);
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
