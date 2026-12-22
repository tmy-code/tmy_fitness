import { describe, expect, it } from 'vitest';
import { resumeSeries } from './format.ts';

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
