import { ParsedCard } from '../card-reader.service';
import { EtapeScan, consigne, rectDansPhoto, resumeLecture } from './scan-ecran';

const rien: ParsedCard = { number: null, setCode: null, name: null };
const numero58 = { localId: '58', total: '102', number: 58, totalNumber: 102 };

describe('consigne de l’écran de scan', () => {
  it('a un texte pour chaque étape', () => {
    const etapes: EtapeScan[] = [
      'demarrage',
      'visee',
      'lecture',
      'resultat',
      'choix',
      'variante',
      'retenue',
      'erreurCamera',
    ];
    for (const etape of etapes) expect(consigne(etape)).not.toBe('');
  });

  it('dit de placer la carte pendant la visée et de ne plus bouger à la lecture', () => {
    expect(consigne('visee')).toBe('Place ta carte dans le cadre');
    expect(consigne('lecture')).toBe('Ne bouge plus');
  });
});

describe('report du cadre de la vidéo dans la photo', () => {
  it('met à l’échelle de la photo', () => {
    expect(
      rectDansPhoto(
        { x: 100, y: 50, width: 630, height: 880 },
        { width: 1920, height: 1080 },
        { width: 3840, height: 2160 },
      ),
    ).toEqual({ x: 200, y: 100, width: 1260, height: 1760 });
  });

  it('arrondit au pixel', () => {
    expect(
      rectDansPhoto({ x: 1, y: 1, width: 3, height: 3 }, { width: 3, height: 3 }, { width: 4, height: 4 }),
    ).toEqual({ x: 1, y: 1, width: 4, height: 4 });
  });
});

describe('résumé de la lecture', () => {
  it('donne le nom, le numéro et le code lus', () => {
    expect(resumeLecture({ name: 'Pikachu', number: numero58, setCode: 'SVI' })).toEqual({
      titre: 'Pikachu',
      details: ['N° 58/102', 'Extension SVI'],
      rien: false,
    });
  });

  it('dit que le nom n’a pas été lu quand seul le numéro l’est', () => {
    expect(resumeLecture({ ...rien, number: numero58 })).toEqual({
      titre: 'Nom pas lu',
      details: ['N° 58/102'],
      rien: false,
    });
  });

  it('signale une lecture vide (nom blanc compris)', () => {
    expect(resumeLecture(rien).rien).toBe(true);
    expect(resumeLecture({ ...rien, name: '  ' }).rien).toBe(true);
  });
});
