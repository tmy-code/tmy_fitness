import type { Carnet } from '../shared/carnet.ts';
import type { Methode } from '../shared/methode.ts';

const COLUMNS = [
  'date',
  'type',
  'niveau',
  'seance_ou_programme',
  'bloc',
  'consigne',
  'exercice',
  'nom_exercice',
  'serie',
  'objectif',
  'resultat',
  'repetitions_forcees',
  'lest_kg',
  'note',
  'poids_kg',
  'duree_s',
];

// Semicolons and a byte-order mark, so a French Excel opens the file in columns with accents intact.
function cell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[;"\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** The Carnet as one row per Série, readable without the app. */
export function exportCsv(methode: Methode | null, carnet: Pick<Carnet, 'entrainements' | 'personnalises'>): string {
  const niveaux = new Map(methode?.niveaux.map((n) => [n.id, n]) ?? []);
  const noms = new Map(methode?.exercices.map((e) => [e.code, e.nom]) ?? []);
  const lieux = new Map<string, { bloc: string }>();
  for (const n of methode?.niveaux ?? []) for (const p of n.parties) for (const b of p.blocs) for (const c of b.consignes) lieux.set(c.id, { bloc: b.nom });

  // One block of rows per workout, so both kinds can be merged and sorted by date.
  const blocs: { date: string; rows: (string | number | null | undefined)[][] }[] = [];
  for (const e of carnet.entrainements.filter((x) => x.termine)) {
    const niveau = e.niveau ? niveaux.get(e.niveau) : undefined;
    const partie = niveau?.parties.find((p) => p.id === e.partie);
    blocs.push({
      date: e.date,
      rows: e.exercices.flatMap((x) =>
        x.series.map((s, i) => [
          e.date,
          e.kind,
          niveau?.nom ?? e.niveau,
          partie?.nom ?? e.partie,
          lieux.get(x.ref)?.bloc,
          x.ref,
          x.exercice,
          noms.get(x.exercice),
          i + 1,
          s.objectif,
          s.resultat,
          s.forcees || null,
          x.lest ?? null,
          i === 0 ? x.note : null,
          null,
          null,
        ]),
      ),
    });
  }
  for (const e of carnet.personnalises) {
    blocs.push({
      date: e.date,
      rows: e.exercices.flatMap((x) =>
        x.series.map((s, i) => [
          e.date,
          'personnalise',
          null,
          e.nom,
          null,
          null,
          null,
          x.nom,
          i + 1,
          null,
          s.type === 'duree' ? null : s.reps,
          null,
          null,
          i === 0 ? x.note : null,
          // A decimal comma: French Excel misreads "22.5".
          s.type === 'poids' ? String(s.poids).replace('.', ',') : null,
          s.type === 'duree' ? s.secondes : null,
        ]),
      ),
    });
  }
  const rows = [COLUMNS.join(';')];
  for (const bloc of blocs.sort((a, b) => a.date.localeCompare(b.date))) rows.push(...bloc.rows.map((r) => r.map(cell).join(';')));
  return `﻿${rows.join('\r\n')}\r\n`;
}
