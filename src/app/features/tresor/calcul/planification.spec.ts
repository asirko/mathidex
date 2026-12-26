import { Observable, Subject, of, throwError } from 'rxjs';

import { CollectionCard } from '../../../data/cartes/collection-card.models';
import { Tresor } from '../calculs/calcul-tresor';
import {
  CacheTresor,
  EtatTresor,
  ListeCartes,
  PAUSE_RECALCUL_MS,
  ResultatCalcul,
  planifierCalculs,
} from './planification';

/** Un « trésor » reconnaissable : seule sa valeur sert aux tests. */
const tresor = (valeurEur: number) => ({ valeurEur }) as Tresor;
const liste = (collectionId: string, n = 1): ListeCartes => ({
  collectionId,
  cartes: Array.from({ length: n }, (_, i) => ({ id: `c${i}` }) as CollectionCard),
});

describe('planifierCalculs', () => {
  let listes: Subject<ListeCartes>;
  let cache: CacheTresor;
  let etats: EtatTresor[];
  interface Calcul {
    liste: ListeCartes;
    sortie: Subject<ResultatCalcul>;
    termine: boolean;
    abandonne: boolean;
  }
  let calculs: Calcul[];

  function calculer(l: ListeCartes): Observable<ResultatCalcul> {
    const calcul: Calcul = { liste: l, sortie: new Subject(), termine: false, abandonne: false };
    calculs.push(calcul);
    return new Observable<ResultatCalcul>((abonne) => {
      const s = calcul.sortie.subscribe(abonne);
      return () => {
        if (!calcul.termine) calcul.abandonne = true;
        s.unsubscribe();
      };
    });
  }

  function finir(i: number, valeurEur: number, ms = 10): void {
    calculs[i].termine = true;
    calculs[i].sortie.next({ tresor: tresor(valeurEur), ms });
    calculs[i].sortie.complete();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    listes = new Subject();
    cache = new CacheTresor();
    etats = [];
    calculs = [];
    planifierCalculs(listes, calculer, cache).subscribe((e) => etats.push(e));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('calcule la première liste tout de suite', () => {
    listes.next(liste('a'));
    expect(calculs).toHaveLength(1);
    expect(etats).toEqual([{ statut: 'calcul', tresor: null }]);
    finir(0, 12);
    expect(etats.at(-1)).toEqual({ statut: 'pret', tresor: tresor(12), ms: 10 });
  });

  it('attend une pause avant de recalculer une nouvelle liste', () => {
    listes.next(liste('a'));
    finir(0, 12);
    listes.next(liste('a', 2));
    vi.advanceTimersByTime(PAUSE_RECALCUL_MS - 1);
    expect(calculs).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(calculs).toHaveLength(2);
  });

  it("ne garde que la dernière liste d'une rafale", () => {
    listes.next(liste('a'));
    finir(0, 12);
    for (let n = 2; n <= 10; n++) {
      listes.next(liste('a', n));
      vi.advanceTimersByTime(100);
    }
    vi.advanceTimersByTime(PAUSE_RECALCUL_MS);
    expect(calculs).toHaveLength(2);
    expect(calculs[1].liste.cartes).toHaveLength(10);
  });

  it("montre l'ancien résultat pendant le recalcul", () => {
    listes.next(liste('a'));
    finir(0, 12);
    listes.next(liste('a', 2));
    vi.advanceTimersByTime(PAUSE_RECALCUL_MS);
    expect(etats.at(-1)).toEqual({ statut: 'calcul', tresor: tresor(12) });
    finir(1, 20);
    expect(etats.at(-1)).toEqual({ statut: 'pret', tresor: tresor(20), ms: 10 });
  });

  it('abandonne un calcul dépassé par une liste plus récente', () => {
    listes.next(liste('a'));
    listes.next(liste('a', 2));
    vi.advanceTimersByTime(PAUSE_RECALCUL_MS);
    expect(calculs).toHaveLength(2);
    expect(calculs[0].abandonne).toBe(true);
    finir(0, 12);
    expect(etats.some((e) => e.statut === 'pret' && e.tresor.valeurEur === 12)).toBe(false);
    finir(1, 20);
    expect(etats.at(-1)).toEqual({ statut: 'pret', tresor: tresor(20), ms: 10 });
  });

  it('ne recalcule pas la même liste : le résultat gardé sert tel quel', () => {
    const l = liste('a');
    listes.next(l);
    finir(0, 12, 42);
    listes.next(l);
    vi.advanceTimersByTime(PAUSE_RECALCUL_MS);
    expect(calculs).toHaveLength(1);
    expect(etats.at(-1)).toEqual({ statut: 'pret', tresor: tresor(12), ms: 42 });
  });

  it("reprend le résultat gardé d'une collection à la réouverture de l'écran", () => {
    const l = liste('a');
    listes.next(l);
    finir(0, 12);
    const autres: EtatTresor[] = [];
    planifierCalculs(of(l), calculer, cache).subscribe((e) => autres.push(e));
    expect(autres).toEqual([{ statut: 'pret', tresor: tresor(12), ms: 10 }]);
    expect(calculs).toHaveLength(1);
  });

  it("ne montre pas le trésor d'une autre collection pendant le calcul", () => {
    listes.next(liste('a'));
    finir(0, 12);
    listes.next(liste('b'));
    vi.advanceTimersByTime(PAUSE_RECALCUL_MS);
    expect(etats.at(-1)).toEqual({ statut: 'calcul', tresor: null });
  });

  it("passe en erreur en gardant le dernier résultat, et continue avec la liste suivante", () => {
    const echecs: EtatTresor[] = [];
    let appel = 0;
    const flux = new Subject<ListeCartes>();
    planifierCalculs(
      flux,
      () => (++appel === 2 ? throwError(() => new Error('panne')) : of({ tresor: tresor(appel), ms: 1 })),
      new CacheTresor(),
    ).subscribe((e) => echecs.push(e));
    flux.next(liste('a'));
    flux.next(liste('a', 2));
    vi.advanceTimersByTime(PAUSE_RECALCUL_MS);
    expect(echecs.at(-1)).toEqual({ statut: 'erreur', tresor: tresor(1) });
    flux.next(liste('a', 3));
    vi.advanceTimersByTime(PAUSE_RECALCUL_MS);
    expect(echecs.at(-1)).toEqual({ statut: 'pret', tresor: tresor(3), ms: 1 });
  });
});
