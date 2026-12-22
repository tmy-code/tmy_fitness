import { describe, expect, it } from 'vitest';
import { finRepos, MARGE_ALERTE_MS } from './repos.ts';

describe('finRepos', () => {
  const phone = { android: true, visible: true };

  it('waits while time is left', () => {
    expect(finRepos(1, phone)).toBe('en-cours');
  });

  it('leaves a hidden phone screen to the alarm', () => {
    expect(finRepos(-5000, { android: true, visible: false })).toBe('en-cours');
  });

  it('beeps at the end, and always in the browser', () => {
    expect(finRepos(0, phone)).toBe('sonner');
    expect(finRepos(1 - MARGE_ALERTE_MS, phone)).toBe('sonner');
    expect(finRepos(-60_000, { android: false, visible: false })).toBe('sonner');
  });

  it('stays quiet once the notification has alerted', () => {
    expect(finRepos(-MARGE_ALERTE_MS, phone)).toBe('silence');
  });
});
