import { describe, expect, it } from 'vitest';
import { formatDate, resumeSeries } from './format.ts';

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
