import { entrainementPersonnalise, type EntrainementPersonnalise, type ExercicePersonnalise, type SeriePersonnalisee, type TypeSerie } from './carnet.ts';
import type { PointProgres } from './progres.ts';

// The Séance personnalisée: a workout the trainee makes up. Nothing here touches the Méthode's Objectifs (ADR 0005).
// In a Brouillon, a value of 0 means "not filled in yet".

export const REPOS_DEFAUT = 90;

/** In a Brouillon, a Série filled in ahead (from last time, or copied) is still to be done until ticked or typed over; it is never saved. */
export type SerieSaisie = SeriePersonnalisee & { aFaire?: boolean };

export function aFaire(s: SerieSaisie): boolean {
  return s.aFaire === true;
}

export function rempli(s: SeriePersonnalisee): boolean {
  return s.type === 'duree' ? s.secondes > 0 : s.reps > 0 || (s.type === 'poids' && s.poids > 0);
}

/** Séries filled in ahead, marked as still to be done; an empty one stays to be typed. */
export function aPrevoir(series: SeriePersonnalisee[]): SerieSaisie[] {
  return series.map((s) => (rempli(s) ? { ...s, aFaire: true } : s));
}

/** The same name, ignoring case, accents and extra spaces, is the same exercise. */
export function cleExercice(nom: string): string {
  return nom.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
}

export function nouvelEntrainementPersonnalise(id: string, date: string): EntrainementPersonnalise {
  return { id, date, exercices: [] };
}

export interface ExerciceConnu {
  cle: string;
  date: string;
  exercice: ExercicePersonnalise;
}

/** Each exercise as it was done last, the most recent first. */
export function exercicesConnus(list: EntrainementPersonnalise[]): ExerciceConnu[] {
  const connus = new Map<string, ExerciceConnu>();
  // A stable sort, so on equal dates the later item wins.
  for (const e of [...list].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const exercice of e.exercices) {
      const cle = cleExercice(exercice.nom);
      connus.delete(cle);
      connus.set(cle, { cle, date: e.date, exercice });
    }
  }
  return [...connus.values()].reverse();
}

/** A known exercise comes back as it was done last (without its note); a new one starts empty. */
export function nouvelExercice(nom: string, connus: ExerciceConnu[]): ExercicePersonnalise {
  const connu = connus.find((c) => c.cle === cleExercice(nom))?.exercice;
  if (!connu) return { nom: nom.trim(), repos: REPOS_DEFAUT, series: [{ type: 'reps', reps: 0 }] };
  return { nom: connu.nom, repos: connu.repos, series: structuredClone(connu.series) };
}

export function serieSuivante(series: SeriePersonnalisee[]): SeriePersonnalisee {
  return { ...series.at(-1)! };
}

export function changerType(serie: SeriePersonnalisee, type: TypeSerie): SeriePersonnalisee {
  if (serie.type === type) return serie;
  if (type === 'duree') return { type, secondes: 0 };
  const reps = serie.type === 'duree' ? 0 : serie.reps;
  return type === 'reps' ? { type, reps } : { type, reps, poids: 0 };
}

/** What gets saved: without the Séries not done, nor the empty names and notes a cleared field leaves behind, which the schema refuses. */
export function nettoyer(e: EntrainementPersonnalise): EntrainementPersonnalise {
  return {
    ...e,
    nom: e.nom?.trim() || undefined,
    exercices: e.exercices.map((x) => ({ ...x, note: x.note?.trim() || undefined, series: x.series.filter((s) => !aFaire(s)) })).filter((x) => x.series.length > 0),
  };
}

/** What still has to be filled in before saving, in French; null when the workout can be saved. */
export function aCompleter(e: EntrainementPersonnalise): string | null {
  if (e.exercices.length === 0) return 'Ajoutez au moins un exercice.';
  for (const [i, x] of e.exercices.entries()) {
    if (!x.nom.trim()) return `Donnez un nom à l’exercice ${i + 1}.`;
    for (const [j, s] of x.series.entries()) {
      if (aFaire(s)) continue;
      const manque =
        s.type === 'duree' ? (s.secondes ? null : 'la durée') : !s.reps ? 'les répétitions' : s.type === 'poids' && !s.poids ? 'le poids' : null;
      if (manque) return `${x.nom.trim()}, série ${j + 1} : indiquez ${manque}.`;
    }
  }
  if (nettoyer(e).exercices.length === 0) return 'Cochez « Faite » sur les séries que vous avez faites.';
  return entrainementPersonnalise.safeParse(nettoyer(e)).success ? null : 'Une valeur est trop grande : corrigez-la avant d’enregistrer.';
}

/**
 * The graphs of one exercise, one per type of Série used, one point per workout, oldest first. total / meilleure are:
 * reps: all répétitions / best Série; poids: heaviest weight / most répétitions at it; duree: all seconds / longest Série.
 */
export function progresPersonnalise(cle: string, list: EntrainementPersonnalise[]): { type: TypeSerie; points: PointProgres[] }[] {
  const tries = [...list].sort((a, b) => a.date.localeCompare(b.date));
  return (['reps', 'poids', 'duree'] as const).flatMap((type) => {
    const points = tries.flatMap((e): PointProgres[] => {
      const series = e.exercices.filter((x) => cleExercice(x.nom) === cle).flatMap((x) => x.series.filter((s) => s.type === type));
      if (series.length === 0) return [];
      if (type === 'poids') {
        const poids = series.flatMap((s) => (s.type === 'poids' ? [s] : []));
        const max = Math.max(...poids.map((s) => s.poids));
        return [{ date: e.date, total: max, meilleure: Math.max(...poids.filter((s) => s.poids === max).map((s) => s.reps)) }];
      }
      const valeurs = series.map((s) => (s.type === 'duree' ? s.secondes : s.reps));
      return [{ date: e.date, total: valeurs.reduce((a, b) => a + b, 0), meilleure: Math.max(...valeurs) }];
    });
    return points.length > 0 ? [{ type, points }] : [];
  });
}
