import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';

import { CollectionActiveService } from '../../../core/collection-active.service';
import { CollectionCard } from '../../../data/cartes/collection-card.models';
import { CollectionRepository, EcritureRefusee } from '../../../data/cartes/collection-repository';
import { PrixEstimeService } from '../../../data/prix/prix-estime.service';
import { TcgdexService } from '../../../data/tcgdex/tcgdex.service';
import { TitreEnteteService } from '../../../layout/shell/titre-entete.service';
import { FicheCartePage } from './fiche-carte.page';
import { formaterDateLongue } from './fiche-carte-vue';

const ajout = new Date(2026, 11, 15);

function carte(partiel: Partial<CollectionCard> = {}): CollectionCard {
  return {
    id: 'sv03.5-199_holo',
    tcgdexId: 'sv03.5-199',
    setId: 'sv03.5',
    localId: '199',
    name: 'Dracaufeu-ex',
    imageUrl: 'https://assets.tcgdex.net/fr/sv/sv03.5/199',
    variant: 'holo',
    quantity: 1,
    addedAt: ajout,
    estimatedPrice: { eur: 312.43, source: 'cardmarket', fetchedAt: ajout },
    priceHistory: [],
    ...partiel,
  };
}

const pikachu = carte({
  id: 'sv03.5-025_normal',
  tcgdexId: 'sv03.5-025',
  localId: '025',
  name: 'Pikachu',
  variant: 'normal',
  estimatedPrice: { eur: 0.5, source: 'cardmarket', fetchedAt: ajout },
});

describe('FicheCartePage', () => {
  let flux: Subject<CollectionCard[]>;
  let peutModifier: ReturnType<typeof signal<boolean>>;
  let repository: {
    cartes$: Subject<CollectionCard[]>;
    modifier: ReturnType<typeof vi.fn>;
    creerLigne: ReturnType<typeof vi.fn>;
    changerVersion: ReturnType<typeof vi.fn>;
    supprimer: ReturnType<typeof vi.fn>;
  };
  let lire: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<FicheCartePage>;
  let navigateByUrl: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.resetTestingModule();
    flux = new Subject();
    peutModifier = signal(true);
    repository = {
      cartes$: flux,
      modifier: vi.fn(async () => undefined),
      creerLigne: vi.fn(async () => 'nouvelle-ligne'),
      changerVersion: vi.fn(async () => undefined),
      supprimer: vi.fn(async () => undefined),
    };
    lire = vi.fn(async () => ({ estimation: null, details: null }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CollectionRepository, useValue: repository },
        { provide: CollectionActiveService, useValue: { peutModifier } },
        { provide: PrixEstimeService, useValue: { lire } },
        {
          provide: TcgdexService,
          useValue: {
            getCard: async () => ({
              set: { id: 'sv03.5', name: '151', cardCount: { total: 207, official: 165 } },
              rarity: 'Illustration spéciale rare',
              variants: { normal: false, reverse: true, holo: true, firstEdition: false },
              cardmarket: { idProduct: 273800 },
            }),
          },
        },
      ],
    });
    // jsdom n'implémente pas les dialogues modaux.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
    };
    const router = TestBed.inject(Router);
    navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(FicheCartePage);
    fixture.componentRef.setInput('id', 'sv03.5-199_holo');
    fixture.detectChanges();
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const texte = () => el().textContent?.replace(/\s+/g, ' ') ?? '';
  const bouton = (libelle: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('button')].find(
      (b) => b.getAttribute('aria-label') === libelle || b.textContent?.trim() === libelle,
    );

  async function recevoir(liste: CollectionCard[]) {
    flux.next(liste);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('affiche la carte, son prix, son extension et son rang, avec son nom en titre', async () => {
    expect(texte()).toContain('Chargement de la carte');
    await recevoir([pikachu, carte()]);

    expect(TestBed.inject(TitreEnteteService).titre()).toBe('Dracaufeu-ex');
    expect(texte().replace(/\s/g, ' ')).toContain('312,43 €');
    expect(texte()).toContain('Prix moyen sur Cardmarket, inchangé depuis le 15 décembre');
    const identite = [...el().querySelectorAll('.l-fiche__identite > *')].map((e) =>
      e.textContent?.trim(),
    );
    expect(identite).toEqual(['151', 'n° 199/165', 'Illustration spéciale rare']);
    expect(texte()).toContain('15 décembre 2026');
    expect(texte()).toContain('la plus chère');
    expect(el().querySelector('img')?.getAttribute('src')).toBe(
      'https://assets.tcgdex.net/fr/sv/sv03.5/199/high.webp',
    );
  });

  it('remet le titre de l’en-tête en partant', async () => {
    await recevoir([carte()]);
    fixture.destroy();
    expect(TestBed.inject(TitreEnteteService).titre()).toBeNull();
  });

  /** Texte d'un élément, ses morceaux séparés par une espace. */
  function morceaux(e: Element): string {
    const textes: string[] = [];
    const marche = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    while (marche.nextNode()) {
      // Le texte d'une bulle fermée (popover) n'est pas à l'écran.
      if (marche.currentNode.parentElement?.closest('[popover]')) continue;
      const t = marche.currentNode.textContent?.trim();
      if (t) textes.push(t);
    }
    // Les montants ont une espace insécable avant « € ».
    return textes.join(' ').replace(/\s+/g, ' ');
  }
  /** Lignes du tableau : le texte de chaque case. */
  const lignesDuTableau = () =>
    [...el().querySelectorAll('.exemplaires__ligne')].map((tr) =>
      [...tr.querySelectorAll('td')].map(morceaux).filter((t) => t !== ''),
    );
  /** Bouton du bloc d'édition ouvert. */
  const choix = (libelle: string) =>
    [...el().querySelectorAll<HTMLButtonElement>('.exemplaires__bloc button')].find(
      (b) => b.textContent?.trim() === libelle,
    );
  /** Laisse finir les écritures lancées par un toucher (lecture du prix comprise). */
  const attendre = () => new Promise((fin) => setTimeout(fin, 0));
  /** Cases éditables d'une colonne (0 : version, 1 : état, 2 : quantité). */
  const cases = (colonne: number) =>
    [...el().querySelectorAll('.exemplaires__ligne')].map((tr) =>
      tr.querySelectorAll('td')[colonne].querySelector<HTMLButtonElement>('button')!,
    );
  function toucher(b: HTMLButtonElement | undefined) {
    b?.click();
    fixture.detectChanges();
  }

  it('montre le tableau à un lecteur, sans rien de modifiable', async () => {
    peutModifier.set(false);
    await recevoir([carte({ quantity: 2, condition: 'nearMint' })]);
    expect(lignesDuTableau()).toEqual([['Holo', '312,43 € l’une', 'Quasi neuve', '×2']]);
    expect(el().querySelector('.exemplaires button')).toBeNull();
    expect(texte()).not.toContain('Ajouter une version');
  });

  it('montre une ligne par document, doublons compris, de la plus ancienne à la plus récente', async () => {
    const reverse = carte({
      id: 'r',
      variant: 'reverse',
      quantity: 2,
      addedAt: new Date(2026, 11, 1),
      estimatedPrice: { eur: 20, source: 'cardmarket', fetchedAt: ajout },
    });
    const holoAbimee = carte({ id: 'h2', condition: 'poor', addedAt: new Date(2026, 11, 20) });
    await recevoir([holoAbimee, carte(), reverse]);
    expect(lignesDuTableau()).toEqual([
      ['Reverse', '20,00 € l’une', 'À indiquer', '×2'],
      ['Holo', '312,43 € l’une', 'À indiquer', '×1'],
      ['Holo', '312,43 € l’une', 'Abîmée', '×1'],
    ]);
    expect(texte().replace(/\s/g, ' ')).toContain('664,86 €');
    expect(texte()).toContain('Pour tes 4 exemplaires');
  });

  it('ouvre le bloc d’édition d’une case, et le referme en la touchant de nouveau', async () => {
    await recevoir([carte()]);
    const etat = cases(2)[0];
    toucher(etat);
    expect(etat.getAttribute('aria-expanded')).toBe('true');
    expect(el().querySelector('.exemplaires__bloc')).not.toBeNull();
    toucher(etat);
    expect(el().querySelector('.exemplaires__bloc')).toBeNull();
  });

  it('referme le bloc avec Échap', async () => {
    await recevoir([carte()]);
    toucher(cases(2)[0]);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(el().querySelector('.exemplaires__bloc')).toBeNull();
  });

  it('change la quantité dans son bloc, sans descendre sous 1', async () => {
    await recevoir([carte()]);
    toucher(cases(3)[0]);
    expect(bouton('En retirer un en Holo')?.disabled).toBe(true);
    bouton('En ajouter un en Holo')?.click();
    expect(repository.modifier).toHaveBeenCalledWith('sv03.5-199_holo', { quantity: 2 });

    await recevoir([carte({ quantity: 2 })]);
    bouton('En retirer un en Holo')?.click();
    expect(repository.modifier).toHaveBeenLastCalledWith('sv03.5-199_holo', { quantity: 1 });
    toucher(bouton('OK'));
    expect(el().querySelector('.exemplaires__bloc')).toBeNull();
  });

  it('choisit l’état dans la grille complète, ou le retire avec « Je ne sais pas »', async () => {
    await recevoir([carte()]);
    toucher(cases(2)[0]);
    expect(el().querySelectorAll('.exemplaires__bloc .puce')).toHaveLength(8);
    toucher(choix('Excellente'));
    expect(repository.modifier).toHaveBeenCalledWith('sv03.5-199_holo', { condition: 'excellent' });
    expect(el().querySelector('.exemplaires__bloc')).toBeNull();

    await recevoir([carte({ condition: 'excellent' })]);
    toucher(cases(2)[0]);
    expect(choix('Excellente')?.getAttribute('aria-pressed')).toBe('true');
    toucher(choix('Je ne sais pas'));
    expect(repository.modifier).toHaveBeenLastCalledWith('sv03.5-199_holo', { condition: null });
  });

  it('change la version d’une ligne avec le prix d’une ligne de cette version', async () => {
    const historique = [{ eur: 20, date: ajout }];
    const reverse = carte({
      id: 'r',
      variant: 'reverse',
      addedAt: new Date(2026, 11, 20),
      estimatedPrice: { eur: 20, source: 'cardmarket', fetchedAt: ajout },
      priceHistory: historique,
    });
    await recevoir([carte(), reverse]);
    toucher(cases(0)[0]);
    const versions = [...el().querySelectorAll('.exemplaires__bloc .puce')];
    expect(versions.map((b) => b.textContent?.trim())).toEqual(['Normale', 'Reverse', 'Holo', 'Édition 1']);
    toucher(choix('Reverse'));
    await attendre();
    expect(lire).not.toHaveBeenCalled();
    expect(repository.changerVersion).toHaveBeenCalledWith('sv03.5-199_holo', {
      variant: 'reverse',
      estimatedPrice: { eur: 20, source: 'cardmarket', fetchedAt: ajout },
      priceHistory: historique,
    });
  });

  it('lit le prix d’une version que la carte n’a pas encore', async () => {
    lire.mockResolvedValueOnce({
      estimation: { eur: 40, source: 'cardmarket', fetchedAt: ajout },
      details: null,
    });
    await recevoir([carte()]);
    toucher(cases(0)[0]);
    toucher(choix('Reverse'));
    await attendre();
    expect(lire).toHaveBeenCalledWith('sv03.5-199', 'reverse');
    expect(repository.changerVersion).toHaveBeenCalledWith('sv03.5-199_holo', {
      variant: 'reverse',
      estimatedPrice: { eur: 40, source: 'cardmarket', fetchedAt: ajout },
      priceHistory: [],
    });
  });

  it('n’écrit rien en choisissant la version actuelle', async () => {
    await recevoir([carte()]);
    toucher(cases(0)[0]);
    toucher(choix('Holo'));
    await attendre();
    expect(repository.changerVersion).not.toHaveBeenCalled();
  });

  it('ajoute une ligne de n’importe quelle version, avec son prix (ADR 0054)', async () => {
    lire.mockResolvedValueOnce({
      estimation: { eur: 40, source: 'cardmarket', fetchedAt: ajout },
      details: { category: 'Pokémon', rarity: 'Illustration spéciale rare', types: ['Feu'] },
    });
    await recevoir([carte()]);
    toucher(bouton('+ Ajouter une version'));
    const ajouts = [...el().querySelectorAll('#edition-nouvelle .puce')];
    expect(ajouts.map((b) => b.textContent?.trim())).toEqual([
      '+ Normale',
      '+ Reverse',
      '+ Holo',
      '+ Édition 1',
    ]);

    toucher(choix('+ Reverse'));
    await attendre();
    expect(lire).toHaveBeenCalledWith('sv03.5-199', 'reverse');
    expect(repository.creerLigne).toHaveBeenCalledWith({
      tcgdexId: 'sv03.5-199',
      setId: 'sv03.5',
      localId: '199',
      name: 'Dracaufeu-ex',
      imageUrl: 'https://assets.tcgdex.net/fr/sv/sv03.5/199',
      variant: 'reverse',
      estimatedPrice: { eur: 40, source: 'cardmarket', fetchedAt: ajout },
      details: { category: 'Pokémon', rarity: 'Illustration spéciale rare', types: ['Feu'] },
    });
  });

  it('ajoute une ligne d’une version déjà là, avec son prix et son historique', async () => {
    const historique = [
      { eur: 300, date: ajout },
      { eur: 312.43, date: ajout },
    ];
    await recevoir([carte({ priceHistory: historique })]);
    toucher(bouton('+ Ajouter une version'));
    toucher(choix('+ Holo'));
    await attendre();
    expect(lire).not.toHaveBeenCalled();
    expect(repository.creerLigne).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: 'holo',
        estimatedPrice: { eur: 312.43, source: 'cardmarket', fetchedAt: ajout },
        priceHistory: historique,
      }),
    );
  });

  it('reprend les détails d’une ligne déjà là si TCGdex ne répond pas (ADR 0034)', async () => {
    lire.mockRejectedValueOnce(new Error('hors ligne'));
    const details = { category: 'Pokémon', rarity: 'Double rare', types: ['Feu'] };
    await recevoir([carte({ details })]);
    toucher(bouton('+ Ajouter une version'));
    toucher(choix('+ Reverse'));
    await attendre();
    expect(repository.creerLigne).toHaveBeenCalledWith(
      expect.objectContaining({ variant: 'reverse', estimatedPrice: null, details }),
    );
  });

  it('montre l’historique une seule fois par version', async () => {
    const historique = [
      { eur: 300, date: new Date(2026, 11, 1) },
      { eur: 312.43, date: ajout },
    ];
    await recevoir([
      carte({ priceHistory: historique }),
      carte({ id: 'h2', priceHistory: historique, addedAt: new Date(2026, 11, 20) }),
    ]);
    expect(el().querySelectorAll('.l-fiche__historique')).toHaveLength(1);
    // Et sa courbe (E9-09), une seule elle aussi.
    const courbes = el().querySelectorAll('.l-fiche__evolution svg[role="img"]');
    expect(courbes).toHaveLength(1);
    expect(courbes[0].getAttribute('aria-label')).toMatch(/^Prix dans le temps : de 300,00/);
  });

  it('supprime une ligne parmi d’autres sans quitter la fiche', async () => {
    await recevoir([carte(), carte({ id: 'r', variant: 'reverse' })]);
    toucher(bouton('Supprimer la ligne Reverse'));
    const dialogue = el().querySelector<HTMLDialogElement>(
      'dialog[aria-labelledby="titre-suppression"]',
    )!;
    expect(dialogue.textContent).toContain('Retirer Dracaufeu-ex en Reverse ?');
    bouton('Oui, la retirer')?.click();
    await fixture.whenStable();
    expect(repository.supprimer).toHaveBeenCalledWith('r');
    expect(navigateByUrl).not.toHaveBeenCalled();
  });

  it('retire la carte après confirmation et revient à la collection', async () => {
    await recevoir([carte({ quantity: 3 })]);
    toucher(bouton('Supprimer la ligne Holo'));
    const dialogue = el().querySelector<HTMLDialogElement>(
      'dialog[aria-labelledby="titre-suppression"]',
    )!;
    expect(dialogue.open).toBe(true);
    expect(dialogue.textContent).toContain('Tes 3 exemplaires disparaîtront');

    bouton('Non, la garder')?.click();
    expect(dialogue.open).toBe(false);
    expect(repository.supprimer).not.toHaveBeenCalled();

    toucher(bouton('Supprimer la ligne Holo'));
    bouton('Oui, la retirer')?.click();
    await fixture.whenStable();
    expect(repository.supprimer).toHaveBeenCalledWith('sv03.5-199_holo');
    expect(navigateByUrl).toHaveBeenCalledWith('/collection');
  });

  describe('prix vérifié (E8-04)', () => {
    /** Bouton du prix, sous la version de la première ligne. */
    const casePrix = () =>
      el()
        .querySelector('.exemplaires__ligne')!
        .querySelector<HTMLButtonElement>('.exemplaires__case--prix')!;
    const champPrix = () => el().querySelector<HTMLInputElement>('.exemplaires__bloc input')!;
    function taper(valeur: string) {
      champPrix().value = valeur;
      champPrix().dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }
    function valider() {
      el().querySelector('.exemplaires__bloc form')!.dispatchEvent(new Event('submit'));
      fixture.detectChanges();
    }

    it('enregistre le prix tapé pour la ligne, daté du jour', async () => {
      await recevoir([carte()]);
      toucher(casePrix());
      expect(champPrix().value).toBe('');
      expect(el().querySelector('.exemplaires__bloc')?.textContent).not.toContain('Reprendre');
      taper('15,5 €');
      valider();
      expect(repository.modifier).toHaveBeenCalledWith('sv03.5-199_holo', {
        verifiedPrice: { eur: 15.5, verifiedAt: expect.any(Date) },
      });
      expect(el().querySelector('.exemplaires__bloc')).toBeNull();
    });

    it('refuse un prix qui n’en est pas un, sans rien écrire', async () => {
      await recevoir([carte()]);
      toucher(casePrix());
      taper('douze');
      valider();
      expect(repository.modifier).not.toHaveBeenCalled();
      expect(el().querySelector('.exemplaires__bloc [role="alert"]')?.textContent).toContain(
        'Écris un prix en euros',
      );
      expect(champPrix().getAttribute('aria-invalid')).toBe('true');
      taper('12');
      expect(el().querySelector('.exemplaires__bloc [role="alert"]')).toBeNull();
    });

    it('montre le prix vérifié sur sa ligne, et permet de reprendre celui de Cardmarket', async () => {
      const verifiee = carte({ verifiedPrice: { eur: 400, verifiedAt: ajout } });
      await recevoir([verifiee]);
      expect(lignesDuTableau()).toEqual([['Holo', '400,00 € l’une', 'À indiquer', '×1']]);
      toucher(casePrix());
      expect(champPrix().value).toBe('400,00');
      const reprise = [
        ...el().querySelectorAll<HTMLButtonElement>('.exemplaires__bloc button'),
      ].find((b) => b.textContent?.includes('Reprendre le prix de Cardmarket'));
      expect(reprise?.textContent?.replace(/\s/g, ' ').trim()).toBe(
        'Reprendre le prix de Cardmarket (312,43 €)',
      );
      toucher(reprise);
      expect(repository.modifier).toHaveBeenCalledWith('sv03.5-199_holo', { verifiedPrice: null });
    });

    it('n’écrit rien si le prix vérifié ne change pas', async () => {
      await recevoir([carte({ verifiedPrice: { eur: 400, verifiedAt: ajout } })]);
      toucher(casePrix());
      valider();
      expect(repository.modifier).not.toHaveBeenCalled();
    });

    it('montre le prix vérifié à un lecteur, sans saisie', async () => {
      peutModifier.set(false);
      await recevoir([carte({ verifiedPrice: { eur: 400, verifiedAt: ajout } })]);
      expect(lignesDuTableau()).toEqual([['Holo', '400,00 € l’une', 'Non indiqué', '×1']]);
      expect(el().querySelector('.exemplaires .exemplaires__case')).toBeNull();
      expect(el().querySelector('.exemplaires .badge-prix')).not.toBeNull();
    });
  });

  it('propose la page Cardmarket à la saisie du prix d’une Édition 1 seulement (ADR 0053)', async () => {
    const lien = () => el().querySelector<HTMLAnchorElement>('a[href*="cardmarket.com"]');
    const ouvrir = () =>
      el().querySelector<HTMLButtonElement>('button.exemplaires__case--prix')?.click();
    await recevoir([carte()]);
    ouvrir();
    fixture.detectChanges();
    expect(lien()).toBeNull();

    await recevoir([carte({ id: 'edition-1', variant: 'firstEdition' })]);
    ouvrir();
    fixture.detectChanges();
    expect(lien()?.href).toContain('idProduct=273800');
    expect(lien()?.target).toBe('_blank');
  });

  describe('prix à revoir (E8-07)', () => {
    const alertes = () =>
      [...el().querySelectorAll('.exemplaires__alertes li')].map((li) =>
        li.textContent?.replace(/\s+/g, ' ').trim(),
      );

    it('prévient sous le tableau quand Cardmarket estime bien plus que le prix vérifié', async () => {
      await recevoir([
        carte({ condition: 'nearMint', verifiedPrice: { eur: 150, verifiedAt: ajout } }),
      ]);
      expect(alertes()).toEqual([
        'Holo (Quasi neuve) : Cardmarket l’estime à 312,43 €, bien plus que ton prix (150,00 €). Regarde s’il a changé.',
      ]);
    });

    it('ne dit rien quand l’écart reste petit', async () => {
      await recevoir([carte({ verifiedPrice: { eur: 400, verifiedAt: ajout } })]);
      expect(el().querySelector('.exemplaires__alertes')).toBeNull();
    });
  });

  describe('badge « vérifié » (E8-06)', () => {
    const badge = () => el().querySelector<HTMLButtonElement>('.exemplaires__ligne .badge-prix');
    const bulle = () => document.getElementById(badge()?.getAttribute('popovertarget') ?? '');
    function ilYa(mois: number): Date {
      const d = new Date();
      return new Date(d.getFullYear(), d.getMonth() - mois, d.getDate());
    }

    it('n’apparaît que sur une ligne à prix vérifié', async () => {
      await recevoir([carte()]);
      expect(badge()).toBeNull();
    });

    it('ouvre une bulle avec la date du prix vérifié', async () => {
      const verifieLe = ilYa(1);
      await recevoir([carte({ verifiedPrice: { eur: 400, verifiedAt: verifieLe } })]);
      expect(badge()?.classList).not.toContain('badge-prix--ancien');
      expect(badge()?.getAttribute('aria-label')).toBe('Prix vérifié, voir la date');
      expect(bulle()?.hasAttribute('popover')).toBe(true);
      expect(bulle()?.textContent?.trim()).toBe(
        `Prix vérifié le ${formaterDateLongue(verifieLe)}.`,
      );
    });

    it('passe à l’orange quand le prix vérifié a plus de 3 mois', async () => {
      await recevoir([carte({ verifiedPrice: { eur: 400, verifiedAt: ilYa(4) } })]);
      expect(badge()?.classList).toContain('badge-prix--ancien');
      expect(badge()?.getAttribute('aria-label')).toBe(
        'Prix vérifié il y a longtemps, voir la date',
      );
      expect(bulle()?.textContent).toContain('Il a plus de 3 mois : regarde s’il a changé.');
    });
  });

  it('affiche l’erreur d’une écriture refusée', async () => {
    repository.modifier.mockRejectedValueOnce(new EcritureRefusee('Aucune collection ouverte.'));
    await recevoir([carte()]);
    toucher(cases(3)[0]);
    bouton('En ajouter un en Holo')?.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el().querySelector('[role="alert"]')?.textContent).toContain(
      'Aucune collection ouverte.',
    );
  });

  it('dit quand la carte n’est plus dans la collection', async () => {
    await recevoir([pikachu]);
    expect(texte()).toContain("Cette carte n'est plus dans ta collection");
  });
});
