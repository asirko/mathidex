import { Box, badgeTextRect, badgeVariants, findSetCodeBadge } from './set-code-badge';

const WIDTH = 1260;
const HEIGHT = 1760;

function card(background = 200): Uint8Array {
  return new Uint8Array(WIDTH * HEIGHT).fill(background);
}

function fill(gray: Uint8Array, x: number, y: number, w: number, h: number, value: number) {
  for (let r = y; r < y + h; r++) gray.fill(value, r * WIDTH + x, r * WIDTH + x + w);
}

/** Cartouche « PAL FR » simplifié : rectangle noir, filet blanc, trois lettres blanches. */
function drawBadge(gray: Uint8Array, x: number, y: number, w = 80, h = 47) {
  fill(gray, x, y, w, h, 20);
  // Filet blanc intérieur.
  fill(gray, x + 3, y + 3, w - 6, 2, 230);
  fill(gray, x + 3, y + h - 5, w - 6, 2, 230);
  fill(gray, x + 3, y + 3, 2, h - 6, 230);
  fill(gray, x + w - 5, y + 3, 2, h - 6, 230);
  // Lettres : traits verticaux blancs.
  for (let i = 0; i < 5; i++) fill(gray, x + 12 + i * 12, y + 12, 4, h - 24, 240);
}

/**
 * Le cartouche trouvé est le rectangle noir entier, ou l'intérieur de son filet blanc quand
 * le filet le coupe de sa bordure : dans les deux cas il couvre les lettres.
 */
function expectBadge(box: Box | null, x: number, y: number, w = 80, h = 47) {
  expect(box).not.toBeNull();
  const b = box as Box;
  expect(b.x).toBeGreaterThanOrEqual(x);
  expect(b.y).toBeGreaterThanOrEqual(y);
  expect(b.x + b.width).toBeLessThanOrEqual(x + w);
  expect(b.y + b.height).toBeLessThanOrEqual(y + h);
  expect(b.width).toBeGreaterThanOrEqual(0.8 * w);
  expect(b.height).toBeGreaterThanOrEqual(0.7 * h);
}

describe('findSetCodeBadge', () => {
  it('trouve le cartouche à sa place sur une carte récente', () => {
    const gray = card();
    drawBadge(gray, 116, 1650);
    // Marque de règlement « G » : carré à bord noir, plus haut que large.
    fill(gray, 88, 1652, 22, 3, 20);
    fill(gray, 88, 1690, 22, 3, 20);
    fill(gray, 88, 1652, 3, 41, 20);
    fill(gray, 107, 1652, 3, 41, 20);
    // Numéro « 004/193 » : traits sombres fins.
    for (let i = 0; i < 7; i++) fill(gray, 210 + i * 16, 1660, 4, 24, 30);

    expectBadge(findSetCodeBadge(gray, WIDTH, HEIGHT), 116, 1650);
  });

  it('suit le cartouche décalé par un redressement imprécis', () => {
    const gray = card();
    drawBadge(gray, 70, 1620, 90, 40);
    expectBadge(findSetCodeBadge(gray, WIDTH, HEIGHT), 70, 1620, 90, 40);
  });

  it('trouve le cartouche sur un fond foncé (seuil plus bas)', () => {
    const gray = card(70);
    drawBadge(gray, 116, 1650);
    expectBadge(findSetCodeBadge(gray, WIDTH, HEIGHT), 116, 1650);
  });

  it('renvoie null sans cartouche (vieille carte, texte seul)', () => {
    const gray = card();
    for (let i = 0; i < 10; i++) fill(gray, 100 + i * 16, 1660, 4, 24, 30);
    expect(findSetCodeBadge(gray, WIDTH, HEIGHT)).toBeNull();
  });

  it('écarte une bande sombre trop large (bord de carte)', () => {
    const gray = card();
    fill(gray, 0, 1700, WIDTH, 40, 20);
    expect(findSetCodeBadge(gray, WIDTH, HEIGHT)).toBeNull();
  });
});

describe('badgeTextRect', () => {
  it('retire le cadre du cartouche', () => {
    expect(badgeTextRect({ x: 100, y: 200, width: 80, height: 50 })).toEqual({
      x: 106,
      y: 206,
      width: 68,
      height: 38,
    });
  });
});

describe('badgeVariants', () => {
  // Lettre blanche floue sur fond noir : cœur 240, bords 140 et 100, fond 20.
  const gray = new Uint8Array([20, 20, 100, 140, 240, 240, 140, 100, 20, 20]);

  it('rend trois versions aux lettres noires sur fond blanc', () => {
    const [thin, inverted, bold] = badgeVariants(gray);
    expect(inverted[0]).toBe(255);
    expect(inverted[4]).toBe(0);
    for (const pixels of [thin, bold]) {
      expect(pixels[0]).toBe(255);
      expect(pixels[4]).toBe(0);
    }
  });

  it('garde moins de pixels noirs en binarisation fine (lettres non empâtées)', () => {
    const [thin, , bold] = badgeVariants(gray);
    const black = (pixels: Uint8Array) => pixels.filter((v) => v === 0).length;
    expect(black(thin)).toBeLessThan(black(bold));
  });
});
