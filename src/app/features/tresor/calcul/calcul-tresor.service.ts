import { Injectable, OnDestroy, inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, map, switchMap } from 'rxjs';

import { CollectionActiveService } from '../../../core/collection-active.service';
import { CollectionRepository } from '../../../data/cartes/collection-repository';
import { calculerTresor } from '../calculs/calcul-tresor';
import {
  CacheTresor,
  EtatTresor,
  ListeCartes,
  ResultatCalcul,
  planifierCalculs,
} from './planification';
import {
  EntreeColonnes,
  aTransferer,
  cederALInterface,
  depuisColonnes,
  versEntreeColonnesParTranches,
} from './entree-colonnes';
import { DemandeTresor, ReponseTresor } from './tresor.messages';

/** Nom des mesures de performance (`performance.getEntriesByName`), une par calcul. */
export const MESURE_TRESOR = 'tresor:calcul';

/**
 * Calcul du Trésor de la collection active (ADR 0047, E9-02). Il reprend les cartes déjà
 * écoutées (même requête que l'écran Collection : Firestore partage la cible, aucune lecture
 * de plus), les convertit en colonnes par tranches (l'interface reprend la main entre deux),
 * les transfère sans copie et fait la passe unique dans un Web Worker. Sans `Worker`
 * (tests, vieux navigateur), le calcul se fait sur le fil principal.
 *
 * L'écran s'abonne à `suivre()` tant qu'il est ouvert : rien ne tourne en dehors. Les
 * résultats restent en mémoire, par collection, pour la durée de la session.
 */
@Injectable({ providedIn: 'root' })
export class CalculTresorService implements OnDestroy {
  private readonly collectionActive = inject(CollectionActiveService);
  private readonly cartes = inject(CollectionRepository);
  private readonly cache = new CacheTresor();
  private readonly listes: Observable<ListeCartes> = toObservable(this.collectionActive.active).pipe(
    switchMap((active) =>
      active
        ? this.cartes.ecouter(active.id).pipe(map((cartes) => ({ collectionId: active.id, cartes })))
        : EMPTY,
    ),
  );

  private worker: Worker | null = null;
  private prochainId = 0;
  private readonly enAttente = new Map<
    number,
    { resoudre: (r: ResultatCalcul) => void; rejeter: (e: Error) => void }
  >();

  /** États du Trésor de la collection active, tant qu'on y est abonné. */
  suivre(): Observable<EtatTresor> {
    return planifierCalculs(this.listes, (liste) => this.calculer(liste), this.cache);
  }

  ngOnDestroy(): void {
    this.worker?.terminate();
    this.worker = null;
    this.cache.vider();
  }

  /** Calcul d'une liste ; se désabonner abandonne le résultat (le worker finit quand même). */
  private calculer(liste: ListeCartes): Observable<ResultatCalcul> {
    return new Observable<ResultatCalcul>((abonne) => {
      let actif = true;
      const debut = performance.now();
      // Abandonné pendant la conversion : on s'arrête à la tranche suivante.
      const ceder = async () => {
        await cederALInterface();
        if (!actif) throw new CalculAbandonne();
      };
      versEntreeColonnesParTranches(liste.cartes, new Date(), ceder)
        .then((entree) => this.envoyer(entree))
        .then(
        (r) => {
          if (!actif) return;
          mesurer(debut, liste.cartes.length, r.ms);
          abonne.next(r);
          abonne.complete();
        },
        (e) => {
          if (actif && !(e instanceof CalculAbandonne)) abonne.error(e);
        },
      );
      return () => {
        actif = false;
      };
    });
  }

  private envoyer(entree: EntreeColonnes): Promise<ResultatCalcul> {
    const worker = this.obtenirWorker();
    if (!worker) {
      // Hors du fil courant tout de même, pour que l'écran affiche d'abord « calcul ».
      return new Promise((resoudre, rejeter) =>
        setTimeout(() => {
          try {
            const debut = performance.now();
            resoudre({ tresor: calculerTresor(depuisColonnes(entree)), ms: performance.now() - debut });
          } catch (e) {
            rejeter(e instanceof Error ? e : new Error(String(e)));
          }
        }),
      );
    }
    const id = ++this.prochainId;
    return new Promise((resoudre, rejeter) => {
      this.enAttente.set(id, { resoudre, rejeter });
      worker.postMessage({ id, entree } satisfies DemandeTresor, aTransferer(entree));
    });
  }

  private obtenirWorker(): Worker | null {
    if (this.worker) return this.worker;
    if (typeof Worker === 'undefined') return null;
    const worker = new Worker(new URL('./tresor.worker', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<ReponseTresor>) => this.recevoir(data);
    // Worker cassé (chargement impossible…) : les calculs en cours échouent, le suivant
    // recrée un worker.
    worker.onerror = () => {
      worker.terminate();
      if (this.worker === worker) this.worker = null;
      this.rejeterTout(new Error('Le calcul du Trésor a échoué.'));
    };
    this.worker = worker;
    return worker;
  }

  private recevoir(reponse: ReponseTresor): void {
    const attente = this.enAttente.get(reponse.id);
    if (!attente) return;
    this.enAttente.delete(reponse.id);
    if (reponse.type === 'resultat') attente.resoudre({ tresor: reponse.tresor, ms: reponse.ms });
    else attente.rejeter(new Error(reponse.message));
  }

  private rejeterTout(erreur: Error): void {
    for (const attente of this.enAttente.values()) attente.rejeter(erreur);
    this.enAttente.clear();
  }
}

/** Calcul dont plus personne n'attend le résultat. */
class CalculAbandonne extends Error {}

/** Mesure aller-retour (conversion, transfert, calcul), lisible dans les outils du navigateur. */
function mesurer(debut: number, lignes: number, msCalcul: number): void {
  try {
    performance.measure(MESURE_TRESOR, { start: debut, detail: { lignes, msCalcul } });
  } catch {
    // Navigateur sans mesures détaillées : on s'en passe.
  }
}
