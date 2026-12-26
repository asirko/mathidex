/**
 * Cohérence sur un gros jeu généré : chaque agrégat de la passe unique est comparé à un
 * calcul naïf (tri complet, parcours ligne × semaine, recherche linéaire). Exactitude
 * seulement : la mesure du temps est le rôle du banc (E9-02).
 */

import { VARIANTS } from '../../../data/cartes/collection-card.models';
import {
  BARRES_MAX,
  JOUR_MS,
  POINTS_COURBE,
  SEMAINE_MS,
  calculerTresor,
  cleMois,
} from './calcul-tresor';
import { EntreeTresor, LigneTresor } from './entree-tresor';

/** Générateur pseudo-aléatoire à graine (mulberry32) : le jeu est le même à chaque test. */
function aleatoire(graine: number): () => number {
  let a = graine;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAINTENANT = new Date(2026, 11, 26, 12).getTime();
const RARETES = [
  'Commune',
  'Peu commune',
  'Rare',
  'Double rare',
  'Illustration rare',
  'Ultra rare',
];
const TYPES = [
  'Feu',
  'Eau',
  'Plante',
  'Électrique',
  'Psy',
  'Combat',
  'Obscurité',
  'Métal',
  'Dragon',
  'Incolore',
  'Dresseur',
  'Énergie',
];

function genererEntree(nombre: number, graine: number): EntreeTresor {
  const hasard = aleatoire(graine);
  const entier = (n: number) => Math.floor(hasard() * n);
  const prix = () => (hasard() < 0.6 ? entier(150) : hasard() < 0.9 ? entier(3000) : entier(50000));
  const lignes: LigneTresor[] = [];
  for (let i = 0; i < nombre; i++) {
    const ajouteeLe = MAINTENANT - entier(500 * JOUR_MS);
    const points = hasard() < 0.05 ? 0 : 1 + entier(50);
    // L'historique peut commencer avant l'ajout (recopié d'une autre ligne) et des dates
    // tomber pile sur un point de la courbe.
    const dates: number[] = [];
    let t = ajouteeLe - entier(60 * JOUR_MS);
    for (let p = 0; p < points; p++) {
      dates.push(Math.min(t, MAINTENANT - 1));
      t += hasard() < 0.2 ? SEMAINE_MS : entier(20 * JOUR_MS);
    }
    const prixHistorique = dates.map(prix);
    const sansPrix = hasard() < 0.05;
    const estimation = sansPrix ? null : points > 0 ? prixHistorique[points - 1] : prix();
    const verifie = hasard() < 0.05;
    const prixVerifie = verifie ? prix() : null;
    lignes.push({
      id: `doc-${i}`,
      tcgdexId: `carte-${entier(nombre / 2)}`,
      // Peu de noms : beaucoup d'égalités de prix et de noms à départager.
      nom: `Pokémon ${entier(40)}`,
      setId: `serie-${entier(30)}`,
      localId: String(entier(300)),
      imageUrl: '',
      variant: VARIANTS[entier(VARIANTS.length)],
      quantite: 1 + (hasard() < 0.2 ? entier(5) : 0),
      ajouteeLe,
      prix: prixVerifie ?? estimation,
      estimation,
      prixVerifie,
      verifieLe: verifie ? MAINTENANT - entier(400 * JOUR_MS) : null,
      datesHistorique: dates,
      prixHistorique,
      rarete: hasard() < 0.1 ? null : RARETES[entier(RARETES.length)],
      type: hasard() < 0.1 ? null : TYPES[entier(TYPES.length)],
    });
  }
  return { maintenant: MAINTENANT, lignes };
}

/** Prix à une date par recherche linéaire, d'après la règle de l'ADR. */
function prixNaif(l: LigneTresor, t: number): number | null {
  if (t >= MAINTENANT) return l.prix;
  if (l.prixVerifie !== null && l.verifieLe !== null && l.verifieLe <= t) return l.prixVerifie;
  if (l.datesHistorique.length === 0) return l.estimation;
  let prix = l.prixHistorique[0];
  Array.from(l.datesHistorique).forEach((d, i) => {
    if (d <= t) prix = l.prixHistorique[i];
  });
  return prix;
}

const avecPrix = (l: LigneTresor): l is LigneTresor & { prix: number } => l.prix !== null;
const collateur = new Intl.Collator('fr');
const departager = (a: LigneTresor, b: LigneTresor) =>
  collateur.compare(a.nom, b.nom) || (a.id < b.id ? -1 : 1);

describe('calculerTresor : cohérence sur un gros jeu généré', () => {
  const entree = genererEntree(20_000, 2026);
  const { lignes } = entree;
  const tresor = calculerTresor(entree);

  it('totaux', () => {
    const valeur = lignes.filter(avecPrix).reduce((s, l) => s + l.prix * l.quantite, 0);
    const exemplaires = lignes.reduce((s, l) => s + l.quantite, 0);
    const sansPrix = lignes.filter((l) => l.prix === null).reduce((s, l) => s + l.quantite, 0);
    expect(tresor.valeurEur).toBe(valeur / 100);
    expect(tresor.exemplaires).toBe(exemplaires);
    expect(tresor.exemplairesSansPrix).toBe(sansPrix);
    expect(tresor.cartes).toBe(new Set(lignes.map((l) => l.tcgdexId)).size);
    expect(tresor.prixMoyenEur).toBe(Math.round(valeur / (exemplaires - sansPrix)) / 100);
  });

  it('top 10 et podium : identiques à un tri complet', () => {
    const tri = lignes.filter(avecPrix).sort((a, b) => b.prix - a.prix || departager(a, b));
    expect(tresor.top10.map((c) => c.id)).toEqual(tri.slice(0, 10).map((l) => l.id));
    expect(tresor.podium.map((c) => c.id)).toEqual(tri.slice(0, 3).map((l) => l.id));
    const valeurTop = tri.slice(0, 10).reduce((s, l) => s + l.prix * l.quantite, 0);
    expect(tresor.partTop10).toBeCloseTo(valeurTop / (tresor.valeurEur * 100), 12);
  });

  it('tranches : chaque exemplaire avec prix dans une seule tranche', () => {
    const compter = (de: number, a: number) =>
      lignes
        .filter(avecPrix)
        .filter((l) => l.prix >= de && l.prix < a)
        .reduce((s, l) => s + l.quantite, 0);
    expect(tresor.tranches.map((t) => t.exemplaires)).toEqual([
      compter(0, 100),
      compter(100, 500),
      compter(500, 2000),
      compter(2000, Infinity),
    ]);
  });

  it('répartitions : 8 barres au plus et somme égale à la valeur totale', () => {
    const naif = (cle: (l: LigneTresor) => string | null) => {
      const somme = new Map<string | null, number>();
      for (const l of lignes.filter(avecPrix)) {
        somme.set(cle(l), (somme.get(cle(l)) ?? 0) + l.prix * l.quantite);
      }
      return somme;
    };
    const cas = [
      [tresor.repartitions.rarete, naif((l) => l.rarete)],
      [tresor.repartitions.type, naif((l) => l.type)],
      [tresor.repartitions.serie, naif((l) => l.setId)],
      [tresor.repartitions.mois, naif((l) => cleMois(l.ajouteeLe))],
    ] as const;
    for (const [repartition, somme] of cas) {
      expect(repartition.barres.length + (repartition.autres ? 1 : 0)).toBeLessThanOrEqual(
        BARRES_MAX,
      );
      for (const barre of repartition.barres) {
        expect(Math.round(barre.valeurEur * 100)).toBe(somme.get(barre.cle));
      }
      const total = repartition.barres.reduce((s, b) => s + Math.round(b.valeurEur * 100), 0);
      expect(total + Math.round((repartition.autres?.valeurEur ?? 0) * 100)).toBe(
        Math.round(tresor.valeurEur * 100),
      );
    }
    // Plus de 8 séries et de 8 mois : le reste est bien regroupé.
    expect(tresor.repartitions.serie.autres?.categories).toBe(30 - (BARRES_MAX - 1));
    expect(tresor.repartitions.mois.autres).not.toBeNull();
  });

  it('variations : valeur de départ et hausses/baisses identiques au calcul naïf', () => {
    for (const variation of [tresor.variation7, tresor.variation30]) {
      const depuis = MAINTENANT - variation.jours * JOUR_MS;
      const existantes = lignes.filter((l) => l.ajouteeLe <= depuis);
      let depart = 0;
      const ecarts: { l: LigneTresor; ecart: number }[] = [];
      for (const l of existantes) {
        const p0 = prixNaif(l, depuis);
        if (p0 === null) continue;
        depart += p0 * l.quantite;
        if (l.prix !== null && l.prix !== p0) ecarts.push({ l, ecart: l.prix - p0 });
      }
      expect(variation.valeurDepartEur).toBe(depart / 100);
      expect(variation.variationEur).toBe((Math.round(tresor.valeurEur * 100) - depart) / 100);
      const hausses = ecarts
        .filter((e) => e.ecart > 0)
        .sort((a, b) => b.ecart - a.ecart || departager(a.l, b.l));
      const baisses = ecarts
        .filter((e) => e.ecart < 0)
        .sort((a, b) => a.ecart - b.ecart || departager(a.l, b.l));
      expect(variation.hausses.map((m) => m.id)).toEqual(hausses.slice(0, 3).map((e) => e.l.id));
      expect(variation.baisses.map((m) => m.id)).toEqual(baisses.slice(0, 3).map((e) => e.l.id));
    }
  });

  it('courbe : chaque point égal à la somme ligne par ligne du prix à cette date', () => {
    expect(tresor.courbe).toHaveLength(POINTS_COURBE);
    for (const point of tresor.courbe) {
      let valeur = 0;
      for (const l of lignes) {
        if (l.ajouteeLe > point.date) continue;
        const p = prixNaif(l, point.date);
        if (p !== null) valeur += p * l.quantite;
      }
      expect(Math.round(point.valeurEur * 100)).toBe(valeur);
    }
    expect(tresor.courbe.at(-1)).toEqual({ date: MAINTENANT, valeurEur: tresor.valeurEur });
  });

  it('ne dépend pas de l’ordre des lignes', () => {
    const inverse = calculerTresor({ ...entree, lignes: [...lignes].reverse() });
    expect(inverse).toEqual(tresor);
  });
});
