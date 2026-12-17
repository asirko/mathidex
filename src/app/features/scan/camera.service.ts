import { Injectable, signal } from '@angular/core';

export type CameraState = 'off' | 'starting' | 'on' | 'error';

/** Accès à la caméra arrière de la tablette. */
@Injectable({ providedIn: 'root' })
export class CameraService {
  readonly state = signal<CameraState>('off');
  readonly error = signal<string | null>(null);
  /** Résolution réellement obtenue (ex. « 1920 × 1080 »). */
  readonly resolution = signal<string | null>(null);

  private stream: MediaStream | null = null;

  async start(video: HTMLVideoElement): Promise<void> {
    this.stop();
    this.state.set('starting');
    this.error.set(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Caméra non disponible (il faut une page en HTTPS ou localhost).');
      }
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 3840 },
          height: { ideal: 2160 },
        },
      });
      await this.enableContinuousFocus();
      video.srcObject = this.stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      this.resolution.set(`${video.videoWidth} × ${video.videoHeight}`);
      this.state.set('on');
    } catch (e) {
      this.state.set('error');
      this.error.set(describeCameraError(e));
      this.stop(false);
    }
  }

  /**
   * Vraie photo en pleine résolution du capteur (API ImageCapture), bien plus nette
   * qu'une image du flux vidéo. Renvoie null si le navigateur ne la propose pas.
   */
  async takePhoto(): Promise<Blob | null> {
    const track = this.stream?.getVideoTracks()[0];
    if (!track || typeof ImageCapture === 'undefined') return null;
    try {
      const capture = new ImageCapture(track);
      const capabilities = await capture.getPhotoCapabilities();
      return await capture.takePhoto({
        imageWidth: capabilities.imageWidth?.max,
        imageHeight: capabilities.imageHeight?.max,
      });
    } catch {
      return null;
    }
  }

  /** Image courante du flux vidéo, en entier. */
  grabFrame(video: HTMLVideoElement): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    return canvas;
  }

  stop(resetState = true): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    if (resetState) {
      this.state.set('off');
      this.resolution.set(null);
    }
  }

  /** Mise au point continue si l'appareil la propose (sans effet sinon). */
  private async enableContinuousFocus(): Promise<void> {
    const track = this.stream?.getVideoTracks()[0];
    const capabilities = track?.getCapabilities?.() as { focusMode?: string[] } | undefined;
    if (track && capabilities?.focusMode?.includes('continuous')) {
      try {
        await track.applyConstraints({
          advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
        });
      } catch {
        // Pas grave : on garde la mise au point par défaut.
      }
    }
  }
}

function describeCameraError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  switch (name) {
    case 'NotAllowedError':
      return "L'accès à la caméra a été refusé. Autorise-le dans les réglages du navigateur.";
    case 'NotFoundError':
      return 'Aucune caméra trouvée.';
    case 'NotReadableError':
      return 'La caméra est déjà utilisée par une autre application.';
    default:
      return e instanceof Error ? e.message : String(e);
  }
}
