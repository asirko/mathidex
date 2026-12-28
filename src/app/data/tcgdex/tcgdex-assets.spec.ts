import { cardImageUrl, estImageAnglaise, imagePokemontcg, setAssetUrl } from './tcgdex-assets';

describe('estImageAnglaise', () => {
  it('reconnaît une image anglaise du CDN, pas une française ni une absence', () => {
    expect(estImageAnglaise('https://assets.tcgdex.net/en/dp/dp1/1/low.webp')).toBe(true);
    expect(estImageAnglaise('https://images.pokemontcg.io/sm35/33')).toBe(true);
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

describe('imagePokemontcg', () => {
  it('donne l’image d’une carte que TCGdex n’illustre pas, en petit et en grand', () => {
    const base = imagePokemontcg('sm3.5-33');
    expect(base).toBe('https://images.pokemontcg.io/sm35/33');
    expect(cardImageUrl(base, 'low')).toBe(`${base}.png`);
    expect(cardImageUrl(base, 'high')).toBe(`${base}_hires.png`);
  });

  it('suit le numéro écrit autrement chez pokemontcg.io', () => {
    expect(imagePokemontcg('ecard2-H01')).toBe('https://images.pokemontcg.io/ecard2/H1');
  });

  it('ne donne rien pour une carte ou une extension hors de la table', () => {
    for (const id of ['sm3.5-999', 'sv01-001', 'constructor-1', 'sm3.5', '']) {
      expect(imagePokemontcg(id)).toBeUndefined();
    }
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
