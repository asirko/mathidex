import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CollectionActiveService } from '../../../core/collection-active.service';
import { CardCandidatesService } from '../card-candidates.service';
import { ResumeLecture } from '../ecran/scan-ecran';
import { CardCandidate, rankCandidates } from '../matching/candidate-ranking';
import { IndexedCard, buildCardIndex } from '../matching/card-index';
import { FIXTURE_CARDS, FIXTURE_POCKET_SETS, FIXTURE_SETS } from '../matching/card-index.fixture';
import { ChoixCandidats } from './choix-candidats';

const index = buildCardIndex(FIXTURE_CARDS, FIXTURE_SETS, { excluded: FIXTURE_POCKET_SETS });
const dracaufeu: ResumeLecture = { titre: 'Dracaufeu', details: [], rien: false };

describe('ChoixCandidats', () => {
  let fixture: ComponentFixture<ChoixCandidats>;
  let el: HTMLElement;
  let choisies: IndexedCard[];
  let reprises: number;

  async function ouvrir(
    lecture: ResumeLecture | null,
    candidats: CardCandidate[],
    photo: string | null = null,
  ): Promise<void> {
    TestBed.configureTestingModule({
      providers: [{ provide: CardCandidatesService, useValue: { loadIndex: async () => index } }, { provide: CollectionActiveService, useValue: { active: () => ({ id: 'm' }) } }],
    });
    fixture = TestBed.createComponent(ChoixCandidats);
    fixture.componentRef.setInput('lecture', lecture);
    fixture.componentRef.setInput('candidats', candidats);
    fixture.componentRef.setInput('photo', photo);
    choisies = [];
    reprises = 0;
    fixture.componentInstance.carteChoisie.subscribe((carte) => choisies.push(carte));
    fixture.componentInstance.reprendre.subscribe(() => reprises++);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texte = () => el.textContent?.replace(/\s+/g, ' ') ?? '';
  const bouton = (libelle: string) =>
    [...el.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.includes(libelle),
    )!;
  const candidats = () => [...el.querySelectorAll<HTMLButtonElement>('.candidat')];

  beforeEach(() => TestBed.resetTestingModule());

  it('montre ce qui a été lu, la photo et au plus 3 cartes, la plus probable en tête', async () => {
    const proposes = rankCandidates(index, { name: 'Dracaufeu', number: null, setCode: null });
    await ouvrir(dracaufeu, proposes, 'data:image/jpeg;base64,AAAA');

    expect(texte()).toContain('Quelle carte ?');
    expect(texte()).toContain('J’ai lu sur ta photo');
    expect(el.querySelector<HTMLImageElement>('.choix-candidats__photo')?.src).toContain('data:image/jpeg');
    expect(candidats().length).toBe(proposes.length);
    expect(candidats().length).toBeLessThanOrEqual(3);
    expect(candidats()[0].querySelector('.carte__nom')?.textContent?.trim()).toBe(
      proposes[0].card.name,
    );
    expect(el.querySelector('app-recherche-manuelle')).toBeNull();
  });

  it('émet la carte touchée', async () => {
    const proposes = rankCandidates(index, { name: 'Dracaufeu', number: null, setCode: null });
    await ouvrir(dracaufeu, proposes);
    candidats()[1].click();
    expect(choisies.map((c) => c.id)).toEqual([proposes[1].card.id]);
  });

  it('ouvre la recherche manuelle avec « Aucune de celles-ci », et y revient', async () => {
    const proposes = rankCandidates(index, { name: 'Dracaufeu', number: null, setCode: null });
    await ouvrir(dracaufeu, proposes);
    bouton('Aucune de celles-ci').click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.querySelector('app-recherche-manuelle')).not.toBeNull();
    expect(candidats().length).toBe(0);

    bouton('Revenir aux cartes proposées').click();
    fixture.detectChanges();
    expect(candidats().length).toBe(proposes.length);
  });

  it('émet la carte choisie dans la recherche manuelle', async () => {
    await ouvrir(dracaufeu, []);
    const champ = el.querySelector<HTMLInputElement>('input[type="search"]')!;
    champ.value = 'Salameche';
    champ.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('.recherche-manuelle__carte')!.click();
    expect(choisies[0]?.name).toBe('Salamèche');
  });

  it('dit quand rien n’est trouvé et passe directement à la recherche manuelle', async () => {
    await ouvrir(dracaufeu, []);
    expect(texte()).toContain('Je ne trouve pas cette carte');
    expect(texte()).toContain('Chercher une carte');
    expect(el.querySelector('app-recherche-manuelle')).not.toBeNull();
    expect(texte()).not.toContain('Revenir aux cartes proposées');
  });

  it('ouvert sans lecture, ne montre que la recherche manuelle', async () => {
    await ouvrir(null, []);
    expect(texte()).not.toContain('J’ai lu sur ta photo');
    expect(texte()).not.toContain('Je ne trouve pas cette carte');
    expect(el.querySelector('app-recherche-manuelle')).not.toBeNull();
  });

  it('propose de reprendre une photo', async () => {
    await ouvrir(dracaufeu, []);
    bouton('Reprendre une photo').click();
    expect(reprises).toBe(1);
  });
});
