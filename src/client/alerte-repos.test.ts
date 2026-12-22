import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MARGE_ALERTE_MS } from '../shared/repos.ts';

const plugin = vi.hoisted(() => ({
  cancel: vi.fn(async () => {}),
  removeDeliveredNotificationsById: vi.fn(async () => {}),
  checkPermissions: vi.fn(async () => ({ display: 'granted' })),
  requestPermissions: vi.fn(async () => ({ display: 'granted' })),
  areEnabled: vi.fn(async () => ({ value: true })),
  createChannel: vi.fn(async () => {}),
  schedule: vi.fn(async (_: { notifications: { schedule: { at: Date } }[] }) => ({ notifications: [] })),
  addListener: vi.fn(),
}));
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: plugin }));
vi.mock('./native.ts', () => ({ isAndroidApp: true }));
// The hook only needs to read the current value here.
vi.mock('react', () => ({ useSyncExternalStore: (_: unknown, get: () => unknown) => get() }));

const { alerterFinRepos, useEtatAlerte } = await import('./alerte-repos.ts');

/** Lets the promise chain run to its end. */
const fini = () => new Promise((resolve) => setTimeout(resolve, 0));
const heures = () => plugin.schedule.mock.calls.map(([arg]) => arg.notifications[0]!.schedule.at.getTime());

beforeEach(() => vi.clearAllMocks());

describe('end-of-rest alert', () => {
  it('is set 1 s after the end, moves with +30 s and is cancelled with the rest', async () => {
    const fin = Date.now() + 60_000;
    alerterFinRepos(fin);
    await fini();
    alerterFinRepos(fin + 30_000);
    await fini();
    expect(heures()).toEqual([fin + MARGE_ALERTE_MS, fin + 30_000 + MARGE_ALERTE_MS]);
    alerterFinRepos(null);
    await fini();
    expect(plugin.cancel).toHaveBeenCalled();
    expect(plugin.removeDeliveredNotificationsById).toHaveBeenCalled();
  });

  it('schedules nothing when the rest is skipped during the permission question', async () => {
    let repondre!: (v: { display: string }) => void;
    plugin.checkPermissions.mockResolvedValueOnce({ display: 'prompt' });
    plugin.requestPermissions.mockReturnValueOnce(new Promise((resolve) => (repondre = resolve)));
    alerterFinRepos(Date.now() + 60_000);
    await fini();
    alerterFinRepos(null);
    repondre({ display: 'granted' });
    await fini();
    expect(plugin.schedule).not.toHaveBeenCalled();
    expect(plugin.cancel).toHaveBeenCalled();
  });

  it('says when notifications are refused', async () => {
    plugin.areEnabled.mockResolvedValueOnce({ value: false });
    alerterFinRepos(Date.now() + 60_000);
    await fini();
    expect(useEtatAlerte()).toBe('refusee');
    expect(plugin.schedule).not.toHaveBeenCalled();
  });
});
