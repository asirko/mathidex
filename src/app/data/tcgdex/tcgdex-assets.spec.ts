import { cardImageUrl, estImageAnglaise, setAssetUrl } from './tcgdex-assets';

describe('estImageAnglaise', () => {
  it('reconnaît une image anglaise du CDN, pas une française ni une absence', () => {
    expect(estImageAnglaise('https://assets.tcgdex.net/en/dp/dp1/1/low.webp')).toBe(true);
    expect(estImageAnglaise('https://assets.tcgdex.net/fr/dp/dp1/1')).toBe(false);
    expect(estImageAnglaise('')).toBe(false);
    expect(estImageAnglaise(undefined)).toBe(false);
  });
});

const CARD = 'https://assets.tcgdex.net/fr/sv/sv01/001';
const LOGO = 'https://assets.tcgdex.net/fr/sv/sv01/logo';

describe('cardImageUrl', () => {
  it('donne la grande image WebP par défaut', () => {
    expect(cardImageUrl(CARD)).toBe(`${CARD}/high.webp`);
  });

  it('accepte la petite image et un autre format', () => {
    expect(cardImageUrl(CARD, 'low')).toBe(`${CARD}/low.webp`);
    expect(cardImageUrl(CARD, 'high', 'png')).toBe(`${CARD}/high.png`);
  });

  it('ignore une barre finale et les espaces', () => {
    expect(cardImageUrl(` ${CARD}/ `, 'low')).toBe(`${CARD}/low.webp`);
  });

  it('renvoie undefined sans image', () => {
    expect(cardImageUrl(undefined)).toBeUndefined();
    expect(cardImageUrl('')).toBeUndefined();
    expect(cardImageUrl('  ')).toBeUndefined();
  });
});

describe('setAssetUrl', () => {
  it('ajoute l’extension du format, WebP par défaut', () => {
    expect(setAssetUrl(LOGO)).toBe(`${LOGO}.webp`);
    expect(setAssetUrl(LOGO, 'png')).toBe(`${LOGO}.png`);
  });

  it('renvoie undefined sans logo', () => {
    expect(setAssetUrl(undefined)).toBeUndefined();
    expect(setAssetUrl('')).toBeUndefined();
  });
});
