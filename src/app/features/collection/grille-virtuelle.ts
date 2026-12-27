import { ElementRef, Signal, afterRenderEffect, computed, signal, untracked } from '@angular/core';

/**
 * Défilement virtuel de la grille Collection (E10-07, ADR 0048) : seules les rangées proches
 * de la partie visible existent dans la page. La grille garde ses colonnes CSS (3 à 6 selon
 * l'écran) ; on lit leur nombre et on mesure la hauteur d'une rangée, puis on ne dessine
 * que les vignettes des rangées visibles, décalées à leur place dans une boîte qui a la
 * hauteur de toute la grille.
 */

/** Ce qu'il faut savoir de l'écran pour choisir les rangées à dessiner. */
export interface MesuresGrille {
  colonnes: number;
  /** Hauteur d'une rangée, écart compris, en pixels ; 0 si pas encore mesurée. */
  hauteurRangee: number;
  /** Défilement depuis le haut de la grille (négatif tant qu'elle est plus bas). */
  haut: number;
  /** Hauteur de la zone qui défile ; 0 sans mise en page (tests). */
  hauteurVue: number;
}

/** Rangées à dessiner, de `debut` (incluse) à `fin` (exclue), sur `rangees` en tout. */
export interface FenetreGrille {
  debut: number;
  fin: number;
  rangees: number;
}

/**
 * Hauteur de rangée supposée avant la première mesure : assez pour ne dessiner au premier
 * affichage que les premières rangées, corrigée dès que la grille est mesurée.
 */
export const HAUTEUR_RANGEE_SUPPOSEE = 250;

/** Rangées dessinées en plus au-dessus et au-dessous de la partie visible. */
export const MARGE_RANGEES = 3;

/**
 * Rangées à dessiner pour `n` vignettes. Sans mesures (pas de mise en page, ou rangée pas
 * encore mesurée), toutes les rangées : rien ne manque, au prix de la légèreté.
 */
export function fenetreVisible(n: number, m: MesuresGrille, marge = MARGE_RANGEES): FenetreGrille {
  const colonnes = Math.max(1, m.colonnes);
  const rangees = Math.ceil(n / colonnes);
  if (m.hauteurVue <= 0 || m.hauteurRangee <= 0) return { debut: 0, fin: rangees, rangees };
  const premiere = Math.floor(Math.max(0, m.haut) / m.hauteurRangee) - marge;
  const derniere = Math.ceil(Math.max(0, m.haut + m.hauteurVue) / m.hauteurRangee) + marge;
  const debut = Math.min(rangees, Math.max(0, premiere));
  return { debut, fin: Math.min(rangees, Math.max(debut, derniere)), rangees };
}

/** Nombre de colonnes d'une grille CSS d'après sa valeur calculée (`grid-template-columns`). */
export function colonnesCalculees(gridTemplateColumns: string): number {
  const pistes = gridTemplateColumns
    .trim()
    .split(/\s+/)
    .filter((p) => p !== '' && p !== 'none');
  return Math.max(1, pistes.length);
}

/** Position gardée d'une grille, pour la retrouver au retour de la fiche. */
interface PositionGardee {
  defilement: number;
  vignettes: number;
  mesures: MesuresGrille;
}

/** Positions gardées pour la session, par clé (la collection). */
const positions = new Map<string, PositionGardee>();

/**
 * Branche le défilement virtuel sur la boîte `boite` (qui contient la `.grille`) : à créer
 * dans le contexte d'injection d'un composant (`afterRenderEffect`). `cle` identifie la
 * grille (la collection) pour retrouver sa position ; `nombre` est le nombre de vignettes.
 */
export class DefilementVirtuel {
  // Sans mise en page (tests, `ResizeObserver` absent), toutes les vignettes sont dessinées.
  private readonly mesures = signal<MesuresGrille>(
    typeof ResizeObserver === 'undefined'
      ? { colonnes: 3, hauteurRangee: 0, haut: 0, hauteurVue: 0 }
      : {
          colonnes: 3,
          hauteurRangee: HAUTEUR_RANGEE_SUPPOSEE,
          haut: 0,
          hauteurVue: window.innerHeight,
        },
  );

  /** Rangées à dessiner. */
  readonly fenetre: Signal<FenetreGrille> = computed(() =>
    fenetreVisible(this.nombre(), this.mesures()),
  );
  /** Index de la première et après la dernière vignette à dessiner. */
  readonly tranche = computed(() => {
    const { debut, fin } = this.fenetre();
    const colonnes = this.mesures().colonnes;
    return { debut: debut * colonnes, fin: fin * colonnes };
  });
  /** Hauteur de toute la grille, pour que la barre de défilement soit juste ; `null` sans mesure. */
  readonly hauteurTotale = computed(() => {
    const { hauteurRangee } = this.mesures();
    return hauteurRangee > 0 ? this.fenetre().rangees * hauteurRangee : null;
  });
  /** Zone qui défile, une fois la grille branchée. */
  private zone: HTMLElement | null = null;

  /** Vrai quand on a défilé dans la grille (son haut est passé au-dessus de la zone). */
  readonly descendu = computed(() => this.mesures().haut > 0);

  /**
   * Ramène le haut de la grille juste sous `hauteurBarre` pixels (la barre collante) :
   * après une nouvelle recherche, la liste reprend à son début.
   */
  revenirAuDebut(hauteurBarre: number): void {
    const boite = this.boite()?.nativeElement;
    if (!boite || !this.zone) return;
    const haut = this.zone.getBoundingClientRect().top - boite.getBoundingClientRect().top;
    if (haut + hauteurBarre > 0) this.zone.scrollTop -= haut + hauteurBarre;
  }
  /** Décalage de la première rangée dessinée. */
  readonly decalage = computed(() => this.fenetre().debut * this.mesures().hauteurRangee);

  constructor(
    private readonly boite: Signal<ElementRef<HTMLElement> | undefined>,
    private readonly nombre: Signal<number>,
    private readonly cle: Signal<string | null>,
  ) {
    const gardee = this.positionGardee();
    if (gardee) this.mesures.set({ ...gardee.mesures, haut: gardee.defilement });

    // La grille n'existe qu'une fois la liste chargée : on se branche dès qu'elle apparaît.
    afterRenderEffect((auNettoyage) => {
      const boite = this.boite()?.nativeElement;
      // Seule l'apparition de la grille relance le branchement, pas les mesures qu'il pose.
      if (boite) auNettoyage(untracked(() => this.brancher(boite)));
    });
  }

  private positionGardee(): PositionGardee | null {
    const cle = this.cle();
    const gardee = cle ? positions.get(cle) : undefined;
    return gardee && gardee.vignettes === this.nombre() ? gardee : null;
  }

  /** Suit le défilement et la taille de la grille ; renvoie de quoi arrêter. */
  private brancher(boite: HTMLElement): () => void {
    if (typeof ResizeObserver === 'undefined') return () => undefined;
    const zone =
      (boite.closest('.l-app__contenu') as HTMLElement | null) ?? document.documentElement;
    this.zone = zone;

    let image = 0;
    const planifier = () => {
      if (image) return;
      image = requestAnimationFrame(() => {
        image = 0;
        this.mesurer(boite, zone);
      });
    };
    zone.addEventListener('scroll', planifier, { passive: true });
    const observateur = new ResizeObserver(planifier);
    observateur.observe(boite);
    observateur.observe(zone);

    // Retour de la fiche : la grille a déjà sa hauteur, on remet le défilement où il était.
    // Sinon en haut : la zone garde le défilement de la page précédente.
    const gardee = this.positionGardee();
    zone.scrollTop = gardee ? gardee.defilement + this.debutDansLaZone(boite, zone) : 0;
    this.mesurer(boite, zone);

    return () => {
      zone.removeEventListener('scroll', planifier);
      observateur.disconnect();
      cancelAnimationFrame(image);
    };
  }

  /** Position du haut de la grille dans le contenu de la zone qui défile. */
  private debutDansLaZone(boite: HTMLElement, zone: HTMLElement): number {
    return boite.getBoundingClientRect().top - zone.getBoundingClientRect().top + zone.scrollTop;
  }

  private mesurer(boite: HTMLElement, zone: HTMLElement): void {
    const grille = boite.querySelector<HTMLElement>('.grille');
    const caseVue = grille?.firstElementChild as HTMLElement | null | undefined;
    if (!grille) return;
    const style = getComputedStyle(grille);
    const colonnes = colonnesCalculees(style.gridTemplateColumns);
    const ecart = Number.parseFloat(style.rowGap) || 0;
    const hauteurCase = caseVue?.getBoundingClientRect().height ?? 0;
    const precedentes = this.mesures();
    const mesures: MesuresGrille = {
      colonnes,
      hauteurRangee: hauteurCase > 0 ? hauteurCase + ecart : precedentes.hauteurRangee,
      haut: zone.getBoundingClientRect().top - boite.getBoundingClientRect().top,
      hauteurVue: zone.clientHeight,
    };
    this.mesures.set(mesures);
    // Gardée à chaque mesure : au départ vers la fiche, la grille n'est plus mesurable.
    const cle = this.cle();
    if (cle) positions.set(cle, { defilement: mesures.haut, vignettes: this.nombre(), mesures });
  }
}
