import { Injectable, OnDestroy, signal } from '@angular/core';

import { DemandeAnalyse, ReponseWorker } from './contour.messages';
import { ETAT_INITIAL, EtatGuidage, apresCapture, suivre } from './guidage';

/**
 * Plus grand côté des images analysées, en pixels. Assez pour trouver la carte, assez petit
 * pour quelques analyses par seconde sur une tablette (mesures dans la fiche E7-06). Les
 * seuils de netteté en dépendent (voir `SEUILS_GUIDAGE`).
 */
export const TAILLE_ANALYSE = 360;
/** Écart minimal entre le début de deux analyses (ms) : au plus 4 par seconde. */
const INTERVALLE = 250;
/** Nom des mesures de performance (`performance.getEntriesByName`), une par analyse. */
export const MESURE_ANALYSE = 'guidage:analyse';
/** Au-delà, les mesures de performance sont effacées pour ne pas s'accumuler. */
const MESURES_MAX = 500;

/**
 * Guidage en direct (E7-06, ADR 0031) : quelques fois par seconde, une image réduite du flux
 * part dans un worker qui cherche le contour de la carte ; l'état du guidage suit chaque
 * réponse. Une seule analyse à la fois : si l'appareil est lent, la cadence baisse toute
 * seule, sans jamais bloquer l'interface.
 */
@Injectable()
export class GuidageDirectService implements OnDestroy {
  /** État du guidage, mis à jour à chaque analyse. */
  readonly etat = signal<EtatGuidage>(ETAT_INITIAL);
  /** Le guidage marche : au moins une analyse est revenue, sans erreur depuis. */
  readonly disponible = signal(false);

  private worker: Worker | null = null;
  private video: HTMLVideoElement | null = null;
  private actif: () => boolean = () => false;
  private minuteur: ReturnType<typeof setTimeout> | null = null;
  private debutAnalyse = 0;
  private mesures = 0;

  /**
   * Lance les analyses du flux de `video`, tant que `actif()` est vrai (l'écran est en
   * visée). Sans worker (vieux navigateur, tests), ne fait rien : seul le bouton reste.
   */
  demarrer(video: HTMLVideoElement, actif: () => boolean): void {
    this.arreter();
    if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') return;
    this.video = video;
    this.actif = actif;
    this.worker = new Worker(new URL('./contour.worker', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data }: MessageEvent<ReponseWorker>) => this.recevoir(data);
    this.worker.onerror = () => this.abandonner();
    this.planifier(0);
  }

  arreter(): void {
    if (this.minuteur !== null) clearTimeout(this.minuteur);
    this.minuteur = null;
    this.worker?.terminate();
    this.worker = null;
    this.video = null;
    this.disponible.set(false);
    this.etat.set(ETAT_INITIAL);
  }

  /** Une capture vient de partir : pas de nouvelle capture automatique sur la même carte. */
  marquerCapture(): void {
    this.etat.update(apresCapture);
  }

  ngOnDestroy(): void {
    this.arreter();
  }

  private planifier(delai: number): void {
    if (!this.worker) return;
    this.minuteur = setTimeout(() => void this.analyser(), delai);
  }

  private async analyser(): Promise<void> {
    this.minuteur = null;
    const video = this.video;
    const worker = this.worker;
    if (!video || !worker) return;
    if (
      !this.actif() ||
      video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
      !video.videoWidth
    ) {
      this.planifier(INTERVALLE);
      return;
    }
    const echelle = Math.min(1, TAILLE_ANALYSE / Math.max(video.videoWidth, video.videoHeight));
    this.debutAnalyse = performance.now();
    try {
      // Réduction faite par le navigateur, hors du code de la page ; le bitmap est transféré.
      const image = await createImageBitmap(video, {
        resizeWidth: Math.round(video.videoWidth * echelle),
        resizeHeight: Math.round(video.videoHeight * echelle),
        resizeQuality: 'medium',
      });
      if (this.worker !== worker) {
        image.close();
        return;
      }
      worker.postMessage({ image } satisfies DemandeAnalyse, [image]);
    } catch {
      this.planifier(INTERVALLE);
    }
  }

  private recevoir(reponse: ReponseWorker): void {
    if (reponse.type === 'erreur') {
      this.abandonner();
      return;
    }
    const fin = performance.now();
    this.noterMesure(fin, reponse.ms);
    const { coins, largeur, hauteur, nettete } = reponse;
    this.etat.update((etat) =>
      suivre(etat, { coins, largeur, hauteur, nettete, instant: this.debutAnalyse }),
    );
    this.disponible.set(true);
    this.planifier(Math.max(0, INTERVALLE - (fin - this.debutAnalyse)));
  }

  /** Le worker ou OpenCV ne marche pas : plus de guidage, le bouton de capture reste. */
  private abandonner(): void {
    this.arreter();
  }

  private noterMesure(fin: number, msWorker: number): void {
    if (++this.mesures > MESURES_MAX) {
      performance.clearMeasures(MESURE_ANALYSE);
      this.mesures = 1;
    }
    performance.measure(MESURE_ANALYSE, {
      start: this.debutAnalyse,
      end: fin,
      detail: { worker: msWorker },
    });
  }
}
