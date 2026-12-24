import { Corners } from '../image/card-geometry';
import {
  ETAT_INITIAL,
  EtatGuidage,
  MesureContour,
  SEUILS_GUIDAGE,
  apresCapture,
  consigneGuidage,
  deFace,
  deplacement,
  diagnostiquer,
  interieur,
  nettete,
  partDeLImage,
  pretACapturer,
  suivre,
} from './guidage';

/** Carte de face, 63 × 88 à l'échelle `s`, coin haut-gauche en (x, y). */
function carte(x: number, y: number, s = 2): Corners {
  return [
    { x, y },
    { x: x + 63 * s, y },
    { x: x + 63 * s, y: y + 88 * s },
    { x, y: y + 88 * s },
  ];
}

function mesure(coins: Corners | null, instant = 0, nettete = 1000): MesureContour {
  return { coins, largeur: 360, hauteur: 360, nettete, instant };
}

describe('critères du guidage', () => {
  it('mesure la part de l’image couverte', () => {
    expect(partDeLImage(carte(0, 0), 360, 360)).toBeCloseTo((126 * 176) / (360 * 360));
    expect(partDeLImage(carte(0, 0), 0, 0)).toBe(0);
  });

  it('vaut 1 de face et baisse en perspective', () => {
    expect(deFace(carte(10, 10))).toBe(1);
    // Haut deux fois plus étroit que le bas : carte qui fuit vers le haut.
    const fuyante: Corners = [
      { x: 60, y: 0 },
      { x: 120, y: 0 },
      { x: 180, y: 100 },
      { x: 0, y: 100 },
    ];
    expect(deFace(fuyante)).toBeCloseTo(1 / 3);
  });

  it('mesure le déplacement en fraction de la diagonale', () => {
    expect(deplacement(carte(0, 0), carte(3, 4), 300, 400)).toBeCloseTo(5 / 500);
    expect(deplacement(carte(0, 0), carte(0, 0), 300, 400)).toBe(0);
  });
});

describe('diagnostiquer', () => {
  const bonne = carte(100, 80);

  it('sans carte', () => {
    expect(diagnostiquer(mesure(null), null)).toBe('absente');
  });

  it('carte qui touche le bord : trop près', () => {
    expect(diagnostiquer(mesure(carte(0, 50)), null)).toBe('pres');
  });

  it('carte trop petite : trop loin', () => {
    expect(diagnostiquer(mesure(carte(100, 100, 1)), null)).toBe('loin');
  });

  it('carte de biais', () => {
    const biais: Corners = [
      { x: 140, y: 60 },
      { x: 220, y: 60 },
      { x: 260, y: 300 },
      { x: 100, y: 300 },
    ];
    expect(diagnostiquer(mesure(biais), mesure(biais))).toBe('biais');
  });

  it('carte qui bouge, ou première image', () => {
    expect(diagnostiquer(mesure(bonne), null)).toBe('bouge');
    expect(diagnostiquer(mesure(bonne), mesure(carte(120, 80)))).toBe('bouge');
  });

  it('carte floue', () => {
    expect(diagnostiquer(mesure(bonne, 0, 50), mesure(bonne))).toBe('flou');
  });

  it('carte bien placée', () => {
    expect(diagnostiquer(mesure(bonne), mesure(carte(101, 81)))).toBeNull();
  });
});

describe('suivi et capture automatique', () => {
  const bonne = carte(100, 80);
  const suite = (etat: EtatGuidage, instants: number[], coins: Corners | null = bonne) =>
    instants.reduce((e, t) => suivre(e, mesure(coins, t)), etat);

  it('attend une carte immobile assez longtemps', () => {
    // Première image : « bouge » (rien à comparer) ; puis 2 analyses bien placées.
    let etat = suite(ETAT_INITIAL, [0, 250, 500]);
    expect(etat.analysesBienPlacee).toBe(2);
    expect(pretACapturer(etat)).toBe(false); // 250 ms seulement depuis la 1re bonne image
    etat = suite(etat, [750]);
    expect(pretACapturer(etat)).toBe(false);
    etat = suite(etat, [950]);
    expect(pretACapturer(etat)).toBe(true);
  });

  it('demande au moins deux analyses bien placées, même sur un appareil lent', () => {
    expect(pretACapturer(suite(ETAT_INITIAL, [0, 900]))).toBe(false);
    expect(pretACapturer(suite(ETAT_INITIAL, [0, 700, 1400]))).toBe(true);
  });

  it('repart de zéro si la carte bouge', () => {
    let etat = suite(ETAT_INITIAL, [0, 250, 500, 750]);
    etat = suivre(etat, mesure(carte(150, 80), 1000));
    expect(etat.probleme).toBe('bouge');
    expect(etat.bienPlaceeDepuis).toBeNull();
    expect(pretACapturer(etat)).toBe(false);
  });

  it('ne relit pas la même carte après une capture', () => {
    let etat = apresCapture(suite(ETAT_INITIAL, [0, 250, 500, 750, 1000]));
    etat = suite(etat, [1250, 1500, 1750, 2000, 2250]);
    expect(pretACapturer(etat)).toBe(false);
    expect(consigneGuidage(etat)).toBe('Change de carte');
    // Carte retirée : la capture automatique est réarmée.
    etat = suite(etat, [2500], null);
    expect(etat.coinsCapture).toBeNull();
    etat = suite(etat, [2750, 3000, 3250, 3500, 3750]);
    expect(pretACapturer(etat)).toBe(true);
  });

  it('réarme aussi quand la carte a nettement bougé', () => {
    let etat = apresCapture(suite(ETAT_INITIAL, [0, 250]));
    etat = suivre(etat, mesure(carte(10, 10), 500));
    expect(etat.coinsCapture).toBeNull();
  });
});

describe('consignes', () => {
  const avec = (probleme: EtatGuidage['probleme']) => ({ ...ETAT_INITIAL, probleme });

  it('parle comme à un enfant', () => {
    expect(consigneGuidage(avec('absente'))).toBe('Place ta carte dans le cadre');
    expect(consigneGuidage(avec('loin'))).toBe('Rapproche-toi');
    expect(consigneGuidage(avec('pres'))).toBe('Recule un peu');
    expect(consigneGuidage(avec('biais'))).toBe('Mets-toi plus de face');
    expect(consigneGuidage(avec('bouge'))).toBe('Ne bouge plus');
    expect(consigneGuidage(avec('flou'))).toBe('Ne bouge plus');
    expect(consigneGuidage(avec(null))).toBe('Ne bouge plus');
  });
});

describe('netteté', () => {
  const largeur = 40;
  const image = (pixel: (x: number, y: number) => number) =>
    Uint8Array.from({ length: largeur * largeur }, (_, i) =>
      pixel(i % largeur, Math.floor(i / largeur)),
    );
  const zone = { x: 0, y: 0, width: largeur, height: largeur };

  it('est nulle sur une image unie', () => {
    expect(
      nettete(
        image(() => 128),
        largeur,
        zone,
      ),
    ).toBe(0);
  });

  it('est plus forte sur un damier net que sur un dégradé doux', () => {
    const damier = nettete(
      image((x, y) => ((x + y) % 2 ? 255 : 0)),
      largeur,
      zone,
    );
    const degrade = nettete(
      image((x) => x * 6),
      largeur,
      zone,
    );
    expect(damier).toBeGreaterThan(SEUILS_GUIDAGE.netteteMin);
    expect(degrade).toBeLessThan(SEUILS_GUIDAGE.netteteMin);
  });

  it('prend l’intérieur de la carte', () => {
    const zone = interieur(carte(0, 0, 1), 0.2);
    expect(zone.x).toBeCloseTo(12.6);
    expect(zone.y).toBeCloseTo(17.6);
    expect(zone.width).toBeCloseTo(37.8);
    expect(zone.height).toBeCloseTo(52.8);
  });
});
