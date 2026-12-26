import type { Carnet, Entrainement } from '../shared/carnet.ts';
import { consigneEffective } from '../shared/consigne.ts';
import type { Bloc, Cible, Consigne, Methode, Niveau, Partie } from '../shared/methode.ts';

export interface Lieu {
  niveau: Niveau;
  partie: Partie;
  bloc: Bloc;
  consigne: Consigne;
}

/** Where each Consigne sits in the Méthode, by id. */
export function indexConsignes(methode: Methode): Map<string, Lieu> {
  const index = new Map<string, Lieu>();
  for (const niveau of methode.niveaux)
    for (const partie of niveau.parties) for (const bloc of partie.blocs) for (const consigne of bloc.consignes) index.set(consigne.id, { niveau, partie, bloc, consigne });
  return index;
}

/** What each Série of a past Exercice was aiming for (its Consigne's or its Test step's), to know its unit; undefined when the Méthode no longer has it. */
export function ciblesFaites(methode: Methode, carnet: Carnet): (e: Entrainement, x: Entrainement['exercices'][number]) => (Cible | undefined)[] {
  const index = indexConsignes(methode);
  return (e, x) => {
    if (e.kind === 'test') {
      const cible = methode.tests.find((t) => t.id === e.test)?.etapes.find((s) => s.id === x.ref)?.cible;
      return x.series.map(() => cible);
    }
    const consigne = index.get(x.ref)?.consigne;
    const series = consigne ? consigneEffective(consigne, carnet).series : [];
    return x.series.map((_, i) => (series[i] ?? series.at(-1))?.cible);
  };
}

/** "A1 · Pompes démo, mains surélevées", or the bare code for an Exercice missing from the Méthode. */
export function nomExercice(methode: Methode, code: string): string {
  const e = methode.exercices.find((x) => x.code === code);
  return e ? `${code} · ${e.nom}` : code;
}

/** The Exercice a picture file is for: its name without the extension, with "_" standing for "/" (B3_B.jpg is B3/B). */
export function codeDepuisNom(nomFichier: string, codes: string[]): string | undefined {
  const base = nomFichier.replace(/\.[^.]*$/, '').trim().toUpperCase();
  return codes.find((c) => c.toUpperCase() === base || c.toUpperCase() === base.replace(/_/g, '/'));
}

export function descriptionExercice(methode: Methode, code: string): string | undefined {
  return methode.exercices.find((x) => x.code === code)?.description;
}

export function pageExercice(methode: Methode, code: string): number | undefined {
  return methode.exercices.find((x) => x.code === code)?.page;
}
