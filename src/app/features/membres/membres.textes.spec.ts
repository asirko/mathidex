import { donneesPartageMembre, texteRetrait, texteTransfert } from './membres.textes';

describe('textes de la page Membres', () => {
  it('partage le lien avec le rôle en français', () => {
    const lien = 'https://mathidex.fr/invitation/xyz';
    expect(donneesPartageMembre('Mathis', 'editor', lien)).toEqual({
      title: 'Invitation Mathidex',
      text: "Je t'invite dans la collection « Mathis » sur Mathidex, en éditeur. Le lien ne sert qu'une fois et expire dans 7 jours.",
      url: lien,
    });
    expect(donneesPartageMembre('Mathis', 'viewer', lien).text).toContain('en lecteur.');
  });

  it('explique le retrait', () => {
    expect(texteRetrait('Mamie')).toBe(
      'Mamie ne verra plus la collection. Pour revenir, il lui faudra une nouvelle invitation.',
    );
  });

  it('explique le transfert', () => {
    expect(texteTransfert('Maman')).toBe(
      'Maman deviendra propriétaire. Tu deviendras éditeur et ne pourras plus gérer les membres.',
    );
  });
});
