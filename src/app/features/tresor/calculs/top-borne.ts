/**
 * Sélection bornée aux N meilleurs (ADR 0047, « Tops ») : chaque ajout coûte au plus N
 * comparaisons, sans jamais trier toute la collection.
 */
export class TopBorne<T> {
  private readonly elements: T[] = [];

  /**
   * @param taille nombre d'éléments gardés.
   * @param avant négatif si `a` passe avant `b`. Un ordre total (départage compris) rend le
   *   résultat indépendant de l'ordre des ajouts.
   */
  constructor(
    private readonly taille: number,
    private readonly avant: (a: T, b: T) => number,
  ) {}

  /** Vrai si `element` entrerait dans le top : sert à éviter de construire un candidat. */
  entrerait(element: T): boolean {
    const n = this.elements.length;
    return this.taille > 0 && (n < this.taille || this.avant(element, this.elements[n - 1]) < 0);
  }

  ajouter(element: T): void {
    if (!this.entrerait(element)) return;
    let i = this.elements.length;
    this.elements.push(element);
    while (i > 0 && this.avant(element, this.elements[i - 1]) < 0) {
      this.elements[i] = this.elements[i - 1];
      i--;
    }
    this.elements[i] = element;
    if (this.elements.length > this.taille) this.elements.pop();
  }

  /** Les meilleurs, du premier au dernier. */
  liste(): T[] {
    return [...this.elements];
  }
}
