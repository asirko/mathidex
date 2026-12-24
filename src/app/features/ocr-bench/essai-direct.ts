import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { PercentPipe } from '@angular/common';

import { appVersion } from '../../core/app-version';
import { cardImageUrl } from '../../data/tcgdex/tcgdex-assets';
import { CardCandidatesService } from '../scan/card-candidates.service';
import { CardReaderService, DEFAULT_READ_SETTINGS, ReadResult } from '../scan/card-reader.service';
import { ChoixCandidats } from '../scan/choix/choix-candidats';
import { requeteCandidats } from '../scan/choix/choix-candidats.models';
import { resumeLecture } from '../scan/ecran/scan-ecran';
import { CardCandidate } from '../scan/matching/candidate-ranking';
import { IndexedCard } from '../scan/matching/card-index';
import { SetInfo, blobToCanvas, fetchExpected } from './bench-tcgdex';
import { Evaluation, LectureEssai, Taux, bilan, codesAttendus, evaluer } from './essai-direct.models';

type Etape = 'photo' | 'lecture' | 'choix' | 'evaluation';

/** Une étape de la lecture, montrée en image avec ce que l'OCR y a lu. */
interface EtapeVue {
  titre: string;
  image: string;
  texte: string | null;
}

/** Ce qu'il faut garder d'une lecture pour l'écran de choix et l'évaluation. */
interface LectureVue {
  fichier: File;
  resultat: LectureEssai;
  resume: ReturnType<typeof resumeLecture>;
  photoCarte: string | null;
  etapes: EtapeVue[];
  candidats: CardCandidate[];
}

/** Carte désignée comme la bonne, ou introuvable (`carte: null`). */
interface Designee {
  carte: IndexedCard | null;
  image: string | undefined;
  evaluation: Evaluation;
}

/**
 * Essai en direct du banc (E3-16, ADR 0033) : photo prise avec l'appareil, vraie chaîne de
 * lecture montrée étape par étape, choix de la bonne carte comme dans le scan, note et
 * commentaire. Avec `npm run banc`, la photo et l'évaluation sont écrites dans `dataset/` ;
 * sinon l'évaluation se copie en JSON et la photo n'est gardée nulle part.
 */
@Component({
  selector: 'app-essai-direct',
  imports: [ChoixCandidats, PercentPipe],
  templateUrl: './essai-direct.html',
  styleUrl: './essai-direct.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EssaiDirect implements OnInit {
  private readonly lecteur = inject(CardReaderService);
  private readonly candidatsService = inject(CardCandidatesService);
  private readonly sets = new Map<string, Promise<SetInfo>>();

  protected readonly etape = signal<Etape>('photo');
  protected readonly lecture = signal<LectureVue | null>(null);
  protected readonly designee = signal<Designee | null>(null);
  protected readonly commentaire = signal('');
  protected readonly erreur = signal<string | null>(null);
  protected readonly occupe = signal(false);
  protected readonly message = signal<string | null>(null);
  /** Exemples déjà enregistrés par le récepteur ; null : pas de récepteur. */
  protected readonly recepteur = signal<number | null>(null);
  /** Évaluations de la séance, la plus récente en tête. */
  protected readonly seance = signal<{ evaluation: Evaluation; image: string | undefined }[]>([]);

  protected readonly bilan = computed(() => bilan(this.seance().map((s) => s.evaluation)));
  protected readonly candidatsCarte = computed(() => this.lecture()?.candidats ?? []);

  async ngOnInit(): Promise<void> {
    // Chargés pendant qu'on prend la photo : la première lecture sera plus rapide.
    this.candidatsService.loadIndex().catch(() => undefined);
    try {
      const reponse = await fetch('/banc-api/etat');
      if (reponse.ok) this.recepteur.set(((await reponse.json()) as { exemples: number }).exemples);
    } catch {
      // Pas de récepteur : production ou `npm start`.
    }
  }

  protected ratio(taux: Taux): number {
    return taux.total ? taux.ok / taux.total : 0;
  }

  protected async photoChoisie(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const fichier = input.files?.[0];
    input.value = '';
    if (!fichier) return;
    this.erreur.set(null);
    this.message.set(null);
    this.etape.set('lecture');
    try {
      this.lecture.set(await this.lire(fichier));
      this.etape.set('choix');
    } catch (e) {
      this.erreur.set(`Lecture impossible : ${e instanceof Error ? e.message : String(e)}`);
      this.etape.set('photo');
    }
  }

  protected async choisir(carte: IndexedCard | null): Promise<void> {
    const lecture = this.lecture();
    if (!lecture || this.occupe()) return;
    this.occupe.set(true);
    this.erreur.set(null);
    try {
      const attendu = carte
        ? (
            await fetchExpected(carte.id, this.sets, (info) =>
              codesAttendus(info.serieId, info.codes),
            )
          ).expected
        : null;
      this.commentaire.set('');
      this.designee.set({
        carte,
        image: carte ? cardImageUrl(carte.image, 'low') : undefined,
        evaluation: this.evaluation(lecture, carte?.id ?? null, attendu),
      });
      this.etape.set('evaluation');
    } catch (e) {
      this.erreur.set(`TCGdex injoignable : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      this.occupe.set(false);
    }
  }

  protected async enregistrer(): Promise<void> {
    const lecture = this.lecture();
    const designee = this.designee();
    if (!lecture || !designee || this.occupe()) return;
    this.occupe.set(true);
    this.erreur.set(null);
    const evaluation = { ...designee.evaluation, commentaire: this.commentaire().trim() };
    try {
      const reponse = await fetch('/banc-api/exemples', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ photo: await lireDataUrl(lecture.fichier), evaluation }),
      });
      const corps = (await reponse.json()) as Evaluation & { erreur?: string };
      if (!reponse.ok) throw new Error(corps.erreur ?? `HTTP ${reponse.status}`);
      this.recepteur.update((n) => (n ?? 0) + 1);
      this.terminer(corps, `Exemple enregistré : dataset/photos/${corps.photo}`);
    } catch (e) {
      this.erreur.set(`Enregistrement impossible : ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      this.occupe.set(false);
    }
  }

  protected async copier(): Promise<void> {
    const designee = this.designee();
    if (!designee) return;
    const evaluation = { ...designee.evaluation, commentaire: this.commentaire().trim() };
    try {
      await navigator.clipboard.writeText(JSON.stringify(evaluation, null, 2));
      this.terminer(evaluation, 'Évaluation copiée (la photo n’est pas gardée).');
    } catch {
      // Presse-papiers absent hors HTTPS (téléphone sur le réseau local sans `npm run banc`).
      this.erreur.set('Copie impossible ici : lance `npm run banc` pour enregistrer.');
    }
  }

  /** Carte suivante sans rien garder de celle-ci. */
  protected recommencer(): void {
    this.lecture.set(null);
    this.designee.set(null);
    this.erreur.set(null);
    this.etape.set('photo');
  }

  protected changerDeCarte(): void {
    this.designee.set(null);
    this.etape.set('choix');
  }

  private terminer(evaluation: Evaluation, message: string): void {
    const image = this.designee()?.image;
    this.seance.update((s) => [{ evaluation, image }, ...s]);
    this.message.set(message);
    this.recommencer();
  }

  private evaluation(
    lecture: LectureVue,
    tcgdexId: string | null,
    attendu: Parameters<typeof evaluer>[0]['attendu'],
  ): Evaluation {
    return evaluer({
      lecture: lecture.resultat,
      tcgdexId,
      attendu,
      commentaire: '',
      version: appVersion,
      date: new Date(),
    });
  }

  private async lire(fichier: File): Promise<LectureVue> {
    const source = await blobToCanvas(fichier);
    const debut = performance.now();
    const lu = await this.lecteur.read(
      source,
      { x: 0, y: 0, width: source.width, height: source.height },
      DEFAULT_READ_SETTINGS,
    );
    const resume = resumeLecture(lu.parsed);
    const texteNom = lu.name?.ocr.text.trim() ?? '';
    const texteBas = lu.bottom.ocr.text.trim();
    const candidats = resume.rien
      ? []
      : await this.candidatsService
          .find(requeteCandidats(lu.parsed, texteNom, texteBas))
          .catch(() => []);
    return {
      fichier,
      resume,
      photoCarte: versImage(lu.card, 'image/jpeg'),
      etapes: etapesVues(lu),
      candidats,
      resultat: {
        parsed: lu.parsed,
        detectee: lu.corners !== null,
        texteNom,
        texteBas,
        texteCode: lu.setCodeBadge?.ocr.text.trim() ?? null,
        candidats: candidats.map((c) => c.card.id),
        ms: performance.now() - debut,
      },
    };
  }
}

/** Les étapes de la lecture, pour montrer ce que « voit » l'ordinateur. */
function etapesVues(lu: ReadResult): EtapeVue[] {
  const etapes: EtapeVue[] = [];
  const ajouter = (titre: string, canvas: HTMLCanvasElement | undefined, texte: string | null) => {
    const image = canvas && versImage(canvas, 'image/png');
    if (image) etapes.push({ titre, image, texte });
  };
  ajouter(
    lu.corners ? '1. Carte trouvée et redressée' : '1. Carte pas trouvée : photo entière',
    lu.card,
    null,
  );
  ajouter('2. Zone du nom', lu.name?.processed, lu.name?.ocr.text.trim() ?? null);
  const numero = lu.numberLine ?? lu.bottom;
  ajouter('3. Ligne du numéro', numero.processed, numero.ocr.text.trim());
  ajouter(
    "4. Code d'extension",
    lu.setCodeBadge?.processed,
    lu.setCodeBadge?.ocr.text.trim() ?? null,
  );
  return etapes;
}

function versImage(canvas: HTMLCanvasElement, type: string): string | null {
  try {
    return canvas.toDataURL(type, 0.8);
  } catch {
    return null;
  }
}

function lireDataUrl(fichier: Blob): Promise<string> {
  return new Promise((resoudre, rejeter) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resoudre(lecteur.result as string);
    lecteur.onerror = () => rejeter(lecteur.error ?? new Error('Lecture de la photo impossible'));
    lecteur.readAsDataURL(fichier);
  });
}
