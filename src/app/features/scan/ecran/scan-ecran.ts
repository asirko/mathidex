import { PixelRect } from '../image/card-zones';
import { ParsedCard } from '../card-reader.service';

/**
 * Étapes de l'écran de scan (E7-01), puis du choix de la carte (E7-02) et de sa variante
 * (E7-04).
 */
export type EtapeScan =
  | 'demarrage'
  | 'visee'
  | 'lecture'
  | 'resultat'
  | 'choix'
  | 'variante'
  | 'retenue'
  | 'erreurCamera';

/** Consigne affichée en haut de l'écran, en mots d'enfant. */
export function consigne(etape: EtapeScan): string {
  switch (etape) {
    case 'demarrage':
      return 'J’allume la caméra…';
    case 'visee':
      return 'Place ta carte dans le cadre';
    case 'lecture':
      return 'Ne bouge plus';
    case 'resultat':
      return 'Voilà ce que j’ai lu';
    case 'choix':
      return 'Quelle carte ?';
    case 'variante':
      return 'Combien en ajouter ?';
    case 'retenue':
      return 'C’est noté !';
    case 'erreurCamera':
      return 'Pas de caméra';
  }
}

interface Taille {
  width: number;
  height: number;
}

/**
 * Report d'un rectangle de la vidéo dans la photo prise par le capteur, dont la résolution
 * diffère. Approximatif : la photo couvre en principe le même champ que la vidéo.
 */
export function rectDansPhoto(rect: PixelRect, video: Taille, photo: Taille): PixelRect {
  const sx = photo.width / video.width;
  const sy = photo.height / video.height;
  return {
    x: Math.round(rect.x * sx),
    y: Math.round(rect.y * sy),
    width: Math.round(rect.width * sx),
    height: Math.round(rect.height * sy),
  };
}

/** Ce qui a été lu sur la carte, prêt à afficher. */
export interface ResumeLecture {
  /** Nom lu, sinon une phrase qui dit qu'on ne l'a pas lu. */
  titre: string;
  /** Numéro et code d'extension lus, dans cet ordre. */
  details: string[];
  /** Rien d'exploitable : ni nom, ni numéro, ni code. */
  rien: boolean;
}

export function resumeLecture(lu: ParsedCard): ResumeLecture {
  const details: string[] = [];
  if (lu.number) details.push(`N° ${lu.number.localId}/${lu.number.total}`);
  if (lu.setCode) details.push(`Extension ${lu.setCode}`);
  const nom = lu.name?.trim() || null;
  return {
    titre: nom ?? 'Nom pas lu',
    details,
    rien: !nom && details.length === 0,
  };
}
