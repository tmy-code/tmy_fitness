import { useSyncExternalStore } from 'react';
import { LocalNotifications } from '@capacitor/local-notifications';
import { MARGE_ALERTE_MS } from '../shared/repos.ts';
import { isAndroidApp } from './native.ts';
import { navigate } from './router.ts';

// The end-of-rest alert when the rest screen is not visible: an exact Android alarm with a notification (ADR 0006).

/** Not 4201 or 4202, which the updater uses. */
const ID = 4301;
const CANAL = 'fin-repos';

/** The latest wanted end of rest. The permission window is asynchronous: only the latest request may win. */
let voulu: number | null = null;
let chaine: Promise<void> = Promise.resolve();

/** Whether the phone will alert: refused in Android's settings, or the alarm could not be set. */
type EtatAlerte = 'ok' | 'refusee' | 'echec';
let etat: EtatAlerte = 'ok';
const listeners = new Set<() => void>();
function setEtat(value: EtatAlerte): void {
  etat = value;
  listeners.forEach((l) => l());
}

async function appliquer(): Promise<void> {
  const fin = voulu;
  if (fin === null) {
    await LocalNotifications.cancel({ notifications: [{ id: ID }] });
    // cancel alone leaves a notification already shown.
    await LocalNotifications.removeDeliveredNotificationsById({ ids: [ID] });
    return;
  }
  const { display } = await LocalNotifications.checkPermissions();
  if (display === 'prompt') await LocalNotifications.requestPermissions();
  const { value } = await LocalNotifications.areEnabled();
  setEtat(value ? 'ok' : 'refusee');
  if (!value) return LocalNotifications.cancel({ notifications: [{ id: ID }] });
  // Changed meanwhile, or already over: the plugin would fire a past date at once.
  if (voulu !== fin || fin + MARGE_ALERTE_MS <= Date.now()) return;
  await LocalNotifications.createChannel({ id: CANAL, name: 'Fin du repos', importance: 4, vibration: true, visibility: 1 });
  await LocalNotifications.schedule({
    notifications: [
      {
        id: ID,
        title: 'Repos terminé',
        body: 'Touchez pour reprendre.',
        channelId: CANAL,
        smallIcon: 'ic_stat_repos',
        autoCancel: true,
        schedule: { at: new Date(fin + MARGE_ALERTE_MS), allowWhileIdle: true },
      },
    ],
  });
}

/** Schedules, moves or (null) cancels the alert. Does nothing in the browser, and never blocks the in-app timer. */
export function alerterFinRepos(fin: number | null): void {
  if (!isAndroidApp) return;
  voulu = fin;
  chaine = chaine.then(appliquer).catch(() => setEtat('echec'));
}

/** Tapping the notification opens the workout. */
export function initAlerteRepos(): void {
  void LocalNotifications.addListener('localNotificationActionPerformed', () => {
    if (location.hash !== '#/entrainement' && location.hash !== '#/personnalise') navigate('/entrainement');
  });
}

export function useEtatAlerte(): EtatAlerte {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => etat,
  );
}
