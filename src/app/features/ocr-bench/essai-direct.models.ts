/**
 * E3-16 — Essai en direct du banc (ADR 0033) : évaluation d'une lecture, bilan de la
 * séance, étiquettes des photos enregistrées. Fonctions pures.
 */

import { ParsedCard } from '../scan/card-reader.service';
import { Expected, Score, score } from './bench-scoring';

/** Séries TCGdex dont les cartes portent le code d'extension dans un cartouche noir. */
const SERIES_AVEC_CARTOUCHE = new Set(['sv', 'me']);

/**
 * Codes d'extension attendus sur la carte : seulement pour les séries à cartouche (avant
 * Écarlate et Violet, le code est absent ou ailleurs, le banc ne le note pas).
 */
export function codesAttendus(serieId: string | null, codes: string[]): string[] {
  return serieId && SERIES_AVEC_CARTOUCHE.has(serieId) ? codes : [];
}

/** Ce que la chaîne de lecture a produit pour une photo. */
export interface LectureEssai {
  parsed: ParsedCard;
  detectee: boolean;
  texteNom: string;
  texteBas: string;
  texteCode: string | null;
  /** Identifiants TCGdex des candidats, dans l'ordre proposé. */
  candidats: string[];
  ms: number;
}

/** Une évaluation, telle qu'écrite dans `dataset/evaluations.json`. */
export interface Evaluation {
  /** Nom du fichier dans `dataset/photos/` (fixé par le récepteur). */
  photo?: string;
  /** Carte photographiée ; null si on ne l'a pas trouvée dans TCGdex. */
  tcgdexId: string | null;
  date: string;
  version: string;
  attendu: { nom: string; numero: string; code: string | null } | null;
  lu: { nom: string | null; numero: string | null; code: string | null };
  textes: { nom: string; bas: string; code: string | null };
  score: Score | null;
  /** Rang de la bonne carte parmi les candidats (1 à 3), null si absente. */
  rang: number | null;
  candidats: string[];
  carteDetectee: boolean;
  ms: number;
  commentaire: string;
}

export function evaluer(options: {
  lecture: LectureEssai;
  tcgdexId: string | null;
  attendu: Expected | null;
  commentaire: string;
  version: string;
  date: Date;
}): Evaluation {
  const { lecture, tcgdexId, attendu } = options;
  const { parsed } = lecture;
  const rang = tcgdexId ? lecture.candidats.indexOf(tcgdexId) + 1 : 0;
  return {
    tcgdexId,
    date: options.date.toISOString(),
    version: options.version,
    attendu: attendu && {
      nom: attendu.name,
      numero: `${attendu.localId}/${attendu.total}`,
      code: attendu.codes[0] ?? null,
    },
    lu: {
      nom: parsed.name,
      numero: parsed.number ? `${parsed.number.localId}/${parsed.number.total}` : null,
      code: parsed.setCode,
    },
    textes: { nom: lecture.texteNom, bas: lecture.texteBas, code: lecture.texteCode },
    score: attendu ? score(parsed, attendu, lecture.texteNom) : null,
    rang: rang > 0 ? rang : null,
    candidats: lecture.candidats,
    carteDetectee: lecture.detectee,
    ms: Math.round(lecture.ms),
    commentaire: options.commentaire.trim(),
  };
}

export interface Taux {
  ok: number;
  total: number;
}

/** Bilan d'une série d'essais (les cartes introuvables ne comptent que dans `essais`). */
export interface Bilan {
  essais: number;
  nom: Taux;
  nomDansTexte: Taux;
  numero: Taux;
  code: Taux;
  premiere: Taux;
  dansLes3: Taux;
}

export function bilan(evaluations: readonly Evaluation[]): Bilan {
  const notees = evaluations.filter((e) => e.score !== null);
  const taux = (choix: (s: Score) => boolean | null): Taux => {
    const valeurs = notees.map((e) => choix(e.score as Score)).filter((v) => v !== null);
    return { ok: valeurs.filter(Boolean).length, total: valeurs.length };
  };
  return {
    essais: evaluations.length,
    nom: taux((s) => s.name),
    nomDansTexte: taux((s) => s.nameInText),
    numero: taux((s) => s.number),
    code: taux((s) => s.code),
    premiere: { ok: notees.filter((e) => e.rang === 1).length, total: notees.length },
    dansLes3: { ok: notees.filter((e) => e.rang !== null).length, total: notees.length },
  };
}

/**
 * Étiquettes des vraies photos : celles de `real-photos.ts`, plus les photos enregistrées
 * par le banc dont la carte est connue.
 */
export function etiquettes(
  fixes: Readonly<Record<string, string>>,
  evaluations: readonly Evaluation[],
): Record<string, string> {
  const resultat: Record<string, string> = { ...fixes };
  for (const e of evaluations) {
    if (e.photo && e.tcgdexId) resultat[e.photo] = e.tcgdexId;
  }
  return resultat;
}
