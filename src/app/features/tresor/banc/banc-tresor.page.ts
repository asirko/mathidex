import { ChangeDetectionStrategy, Component, OnDestroy, signal } from '@angular/core';

import { DemandeTresor, ReponseTresor } from '../calcul/tresor.messages';
import {
  LIGNES_PAR_TRANCHE,
  aTransferer,
  cederALInterface,
  versEntreeColonnesParTranches,
} from '../calcul/entree-colonnes';
import {
  BUDGET_CALCUL_MS,
  LIGNES_REFERENCE,
  genererCollection,
  mediane,
} from './collection-generee';

/** Calculs mesurés après un calcul de chauffe. */
const MESURES = 5;

interface Ligne {
  libelle: string;
  ms: number;
  /** Seuil au-delà duquel la ligne est signalée ; aucun s'il n'y a pas de budget. */
  budget?: number;
}

/**
 * Banc du Trésor sur l'appareil (ADR 0047, E9-02) : génère une collection fictive, puis
 * mesure ce que coûte son calcul tel que l'app le fait (conversion par tranches, transfert,
 * calcul dans le worker). Réservé au super-admin en production, comme le banc OCR.
 */
@Component({
  selector: 'app-banc-tresor-page',
  template: `
    <header class="barre">
      <a href="/ocr-bench">← Banc d'essai</a>
      <h1>Banc du Trésor</h1>
    </header>
    <p class="discret">
      Collection fictive à l'historique plein (50 prix par ligne). Budget du calcul :
      {{ budget }} ms. Pendant la mesure, l'écran doit rester fluide : le compteur ci-dessous
      doit continuer de tourner.
    </p>
    <div class="commandes">
      @for (n of tailles; track n) {
        <button class="bouton" type="button" [disabled]="enCours()" (click)="mesurer(n)">
          Mesurer {{ n.toLocaleString('fr-FR') }} lignes
        </button>
      }
      <span class="chiffre" aria-hidden="true">{{ battement() }}</span>
    </div>
    @if (etape(); as e) {
      <p role="status">{{ e }}</p>
    }
    @if (resultats().length > 0) {
      <table>
        <thead>
          <tr><th>Étape (médiane sur {{ mesures }} calculs)</th><th>Durée</th></tr>
        </thead>
        <tbody>
          @for (r of resultats(); track r.libelle) {
            <tr [class.hors-budget]="r.budget !== undefined && r.ms > r.budget">
              <td>{{ r.libelle }}</td>
              <td class="chiffre">{{ r.ms.toFixed(1) }} ms</td>
            </tr>
          }
        </tbody>
      </table>
    }
  `,
  styles: `
    :host { display: block; padding: 12px; font-family: system-ui, sans-serif; }
    .barre { display: flex; align-items: baseline; gap: 16px; }
    .barre h1 { margin: 0; font-size: 1.4rem; }
    .commandes { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin: 12px 0; }
    table { border-collapse: collapse; margin-top: 12px; }
    td, th { padding: 6px 12px; border-bottom: 1px solid var(--trait); text-align: left; }
    .hors-budget td { color: var(--attention); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BancTresorPage implements OnDestroy {
  protected readonly tailles = [10_000, LIGNES_REFERENCE];
  protected readonly budget = BUDGET_CALCUL_MS;
  protected readonly mesures = MESURES;
  protected readonly enCours = signal(false);
  protected readonly etape = signal<string | null>(null);
  protected readonly resultats = signal<Ligne[]>([]);
  /** Tourne à chaque image : s'il s'arrête, l'interface est figée. */
  protected readonly battement = signal(0);

  private worker: Worker | null = null;
  private image = requestAnimationFrame(() => this.battre());

  ngOnDestroy(): void {
    cancelAnimationFrame(this.image);
    this.worker?.terminate();
  }

  protected async mesurer(nombre: number): Promise<void> {
    this.enCours.set(true);
    this.resultats.set([]);
    try {
      this.etape.set(`Génération de ${nombre.toLocaleString('fr-FR')} lignes…`);
      await cederALInterface();
      const cartes = genererCollection(nombre, new Date());
      this.worker ??= new Worker(new URL('../calcul/tresor.worker', import.meta.url), {
        type: 'module',
      });
      const conversions: number[] = [];
      const tranches: number[] = [];
      const allersRetours: number[] = [];
      const calculs: number[] = [];
      for (let m = 0; m <= MESURES; m++) {
        this.etape.set(m === 0 ? 'Calcul de chauffe…' : `Calcul ${m} sur ${MESURES}…`);
        let top = performance.now();
        let plusLongue = 0;
        const debut = performance.now();
        const entree = await versEntreeColonnesParTranches(cartes, new Date(), async () => {
          plusLongue = Math.max(plusLongue, performance.now() - top);
          await cederALInterface();
          top = performance.now();
        });
        plusLongue = Math.max(plusLongue, performance.now() - top);
        const converti = performance.now();
        const reponse = await this.calculer(entree, m);
        if (m === 0) continue;
        conversions.push(converti - debut);
        tranches.push(plusLongue);
        allersRetours.push(performance.now() - debut);
        calculs.push(reponse.ms);
      }
      this.resultats.set([
        { libelle: 'Conversion par tranches (interface, durée totale)', ms: mediane(conversions) },
        {
          libelle: `Plus longue tranche de ${LIGNES_PAR_TRANCHE} lignes (écran figé)`,
          ms: mediane(tranches),
          budget: 50,
        },
        { libelle: 'Travail du worker (reconstitution et calcul)', ms: mediane(calculs), budget: BUDGET_CALCUL_MS },
        { libelle: 'Aller-retour complet, jusqu’au résultat', ms: mediane(allersRetours) },
      ]);
      this.etape.set(null);
    } catch (e) {
      this.etape.set(`Échec : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      this.enCours.set(false);
    }
  }

  private calculer(entree: DemandeTresor['entree'], id: number): Promise<{ ms: number }> {
    const worker = this.worker!;
    return new Promise((resoudre, rejeter) => {
      worker.onmessage = ({ data }: MessageEvent<ReponseTresor>) =>
        data.type === 'resultat' ? resoudre({ ms: data.ms }) : rejeter(new Error(data.message));
      worker.onerror = () => rejeter(new Error('Le worker du Trésor ne répond pas.'));
      worker.postMessage({ id, entree } satisfies DemandeTresor, aTransferer(entree));
    });
  }

  private battre(): void {
    this.battement.update((n) => (n + 1) % 1000);
    this.image = requestAnimationFrame(() => this.battre());
  }
}
