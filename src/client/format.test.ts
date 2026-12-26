import { describe, expect, it } from 'vitest';
import { formatDate, formatMois, formatResultats, resumeSeries } from './format.ts';

describe('formatResultats', () => {
  const serie = (resultat: number | null, forcees = 0) => ({ objectif: null, resultat, forcees });
  const reps = { type: 'reps', n: 8 } as const;

  it('gives répétitions and durations their unit', () => {
    expect(formatResultats([serie(8), serie(8, 2), serie(null)], [reps, reps, { type: 'max' }])).toBe('8 / 8 + 2 / — rép.');
    expect(formatResultats([serie(60), serie(45)], [{ type: 'duree', secondes: 60 }, { type: 'max', secondes: true }])).toBe('1 min / 45 s');
  });

  it('claims no unit for a Cible the Méthode no longer has', () => {
    expect(formatResultats([serie(8), serie(7)], [reps, undefined])).toBe('8 / 7');
  });
});

it('formatMois names the month and the year', () => {
  expect(formatMois('2025-10-31')).toBe('Octobre 2025');
});

describe('formatDate', () => {
  it('adds the year only when it is not the current one', () => {
    const now = new Date(2026, 11, 26);
    expect(formatDate('2026-10-16', now)).toBe('ven. 16 oct.');
    expect(formatDate('2025-10-31', now)).toBe('ven. 31 oct. 2025');
  });
});

describe('resumeSeries', () => {
  it('groups consecutive equal Séries', () => {
    const serie = { type: 'poids', reps: 10, poids: 22.5 } as const;
    expect(resumeSeries([serie, serie, serie])).toBe('3 × 10 à 22,5 kg');
  });

  it('keeps mixed types apart and in order', () => {
    expect(
      resumeSeries([
        { type: 'reps', reps: 12 },
        { type: 'duree', secondes: 90 },
        { type: 'duree', secondes: 90 },
        { type: 'reps', reps: 12 },
      ]),
    ).toBe('1 × 12 rép., 2 × 1 min 30, 1 × 12 rép.');
  });
});
