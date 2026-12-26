import { describe, expect, it } from 'vitest';
import type { EntrainementPersonnalise, ExercicePersonnalise, SeriePersonnalisee } from './carnet.ts';
import { aCompleter, aPrevoir, changerType, cleExercice, exercicesConnus, nettoyer, nouvelExercice, progresPersonnalise, REPOS_DEFAUT, serieSuivante, type SerieSaisie } from './personnalise.ts';
import { diagnosticNiveau } from './stagnation.ts';
import { ligneFrequence, prochainePartie } from './prochain.ts';
import { objectifsAvecReglages } from './seance.ts';
import { carnetDemo, consigneDemo, demoMethode, entrainementDemo, fait, niveauDemo } from './test-helpers.ts';

const reps = (n: number): SeriePersonnalisee => ({ type: 'reps', reps: n });
const poids = (n: number, kg: number): SeriePersonnalisee => ({ type: 'poids', reps: n, poids: kg });
const duree = (secondes: number): SeriePersonnalisee => ({ type: 'duree', secondes });
const exercice = (nom: string, series: SeriePersonnalisee[], extra: Partial<ExercicePersonnalise> = {}): ExercicePersonnalise => ({ nom, repos: 90, series, ...extra });
const seance = (id: string, date: string, exercices: ExercicePersonnalise[]): EntrainementPersonnalise => ({ id: `perso-test-${id}`, date, exercices });

const list = [
  seance('b', '2026-11-05', [exercice('Développé  Machine', [poids(10, 20), poids(8, 22.5), poids(6, 22.5)], { repos: 120, note: 'siège 3' })]),
  seance('a', '2026-11-02', [exercice('developpe machine', [poids(10, 15), reps(12), duree(60)]), exercice('Tirage', [reps(5)])]),
];

describe('exercise names and prefill', () => {
  it('ignores case, accents and extra spaces', () => {
    expect(cleExercice('  Développé   MACHINE ')).toBe('developpe machine');
  });

  it('keeps the latest of each exercise, most recent first, the later one on equal dates', () => {
    expect(exercicesConnus(list).map((c) => [c.cle, c.date])).toEqual([
      ['developpe machine', '2026-11-05'],
      ['tirage', '2026-11-02'],
    ]);
    const same = [seance('c', '2026-11-02', [exercice('Tirage', [reps(1)])]), seance('d', '2026-11-02', [exercice('tirage', [reps(2)])])];
    expect(exercicesConnus(same)[0]!.exercice.series).toEqual([reps(2)]);
  });

  it('brings back a known exercise as a copy without its note, and starts a new one empty', () => {
    const connus = exercicesConnus(list);
    const connu = nouvelExercice('developpe machine ', connus);
    expect(connu).toEqual({ nom: 'Développé  Machine', repos: 120, series: [poids(10, 20), poids(8, 22.5), poids(6, 22.5)] });
    expect(connu.series[0]).not.toBe(connus[0]!.exercice.series[0]);
    expect(nouvelExercice(' Presse ', connus)).toEqual({ nom: 'Presse', repos: REPOS_DEFAUT, series: [reps(0)] });
  });

  it('copies the last Série and keeps the répétitions across the types that have them', () => {
    expect(serieSuivante([reps(3), poids(5, 10)])).toEqual(poids(5, 10));
    expect(changerType(reps(8), 'poids')).toEqual(poids(8, 0));
    expect(changerType(poids(8, 20), 'reps')).toEqual(reps(8));
    expect(changerType(poids(8, 20), 'duree')).toEqual(duree(0));
    expect(changerType(duree(60), 'poids')).toEqual(poids(0, 0));
  });
});

describe('Séries filled in ahead', () => {
  it('saves only the Séries done, and drops an exercise with none', () => {
    const [a, b] = aPrevoir([reps(8), reps(8)]);
    const faite: SerieSaisie = { ...a!, aFaire: undefined };
    const e = seance('p', '2026-11-02', [exercice('Presse', [faite, b!]), exercice('Tirage', aPrevoir([reps(5)]))]);
    expect(nettoyer(e).exercices.map((x) => [x.nom, x.series])).toEqual([['Presse', [reps(8)]]]);
    expect(aCompleter(e)).toBeNull();
  });

  it('asks for a tick when nothing is done, and leaves an empty Série to be typed', () => {
    expect(aCompleter(seance('p', '2026-11-02', [exercice('Presse', aPrevoir([reps(8)]))]))).toBe('Cochez « Faite » sur les séries que vous avez faites.');
    expect(aPrevoir([reps(0)])).toEqual([reps(0)]);
  });
});

describe('aCompleter', () => {
  const avec = (...exercices: ExercicePersonnalise[]) => aCompleter(seance('x', '2026-11-02', exercices));

  it('names the first thing missing', () => {
    expect(avec()).toBe('Ajoutez au moins un exercice.');
    expect(avec(exercice('Presse', [reps(5)]), exercice(' ', [reps(5)]))).toBe('Donnez un nom à l’exercice 2.');
    expect(avec(exercice('Presse', [reps(5), reps(0)]))).toBe('Presse, série 2 : indiquez les répétitions.');
    expect(avec(exercice('Presse', [poids(5, 0)]))).toBe('Presse, série 1 : indiquez le poids.');
    expect(avec(exercice('Presse', [duree(0)]))).toBe('Presse, série 1 : indiquez la durée.');
    expect(avec(exercice('Presse', [poids(5, 5000)]))).toContain('trop grande');
  });

  it('accepts a complete workout, a cleared name or note included', () => {
    expect(aCompleter({ ...list[0]!, nom: '  ', exercices: [exercice('Presse', [reps(5)], { note: ' ' })] })).toBeNull();
  });
});

describe('progresPersonnalise', () => {
  it('gives one graph per type used, one point per workout, oldest first', () => {
    expect(progresPersonnalise('developpe machine', list)).toEqual([
      { type: 'reps', points: [{ date: '2026-11-02', total: 12, meilleure: 12 }] },
      {
        type: 'poids',
        points: [
          { date: '2026-11-02', total: 15, meilleure: 10 },
          { date: '2026-11-05', total: 22.5, meilleure: 8 },
        ],
      },
      { type: 'duree', points: [{ date: '2026-11-02', total: 60, meilleure: 60 }] },
    ]);
    expect(progresPersonnalise('inconnu', list)).toEqual([]);
  });
});

describe('the Méthode ignores custom workouts', () => {
  it('gives the same results with and without them', () => {
    const niveau = niveauDemo(demoMethode(), 'demo-1');
    const consigne = consigneDemo(demoMethode(), 'demo-1-p1-a1');
    const sans = carnetDemo({ entrainements: [entrainementDemo('2026-11-01', [fait('demo-1-p1-a1', 'A1', [[3, 4]])], { niveau: 'demo-1', partie: 'demo-1-p1' })] });
    const avec = { ...sans, personnalises: list };
    expect(prochainePartie(niveau, avec)).toEqual(prochainePartie(niveau, sans));
    expect(ligneFrequence(niveau, avec, '2026-11-06')).toEqual(ligneFrequence(niveau, sans, '2026-11-06'));
    expect(diagnosticNiveau(niveau, avec)).toEqual(diagnosticNiveau(niveau, sans));
    expect(objectifsAvecReglages(consigne, 'A1', avec, undefined)).toEqual(objectifsAvecReglages(consigne, 'A1', sans, undefined));
  });
});
