/** The phone's alarm is set this long after the end of a rest, so the visible rest screen can cancel it first (ADR 0006). */
export const MARGE_ALERTE_MS = 1000;

export type FinRepos = 'en-cours' | 'sonner' | 'silence';

/** What the rest screen does with this much time left. */
export function finRepos(resteMs: number, o: { android: boolean; visible: boolean }): FinRepos {
  if (resteMs > 0) return 'en-cours';
  // Hidden on the phone: the alarm handles it, and the screen must not cancel it.
  if (o.android && !o.visible) return 'en-cours';
  if (!o.android || resteMs > -MARGE_ALERTE_MS) return 'sonner';
  // The notification has already alerted.
  return 'silence';
}
