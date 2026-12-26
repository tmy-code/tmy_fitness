import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import type { Operation } from '../shared/operations.ts';
import { dismissToast, leaveAllowed, useFeedback } from './feedback.ts';
import { Icon, type IconName } from './icons.tsx';
import { navigate, useRoute } from './router.ts';
import { dismissRejected, needsServerAddress, sync, useStore } from './store.ts';

/** The tabs of the bottom menu (top bar on a wide screen), as in the other TMY apps. */
const TABS: readonly { key: string; path: string; label: string; icon: IconName }[] = [
  { key: 'accueil', path: '/', label: 'Accueil', icon: 'home' },
  { key: 'progres', path: '/progres', label: 'Progrès', icon: 'progres' },
  { key: 'carnet', path: '/carnet', label: 'Carnet', icon: 'carnet' },
  { key: 'souplesse', path: '/souplesse', label: 'Souplesse', icon: 'souplesse' },
];

function currentTab(route: string[]): string {
  if (route[0] === undefined) return 'accueil';
  return TABS.find((t) => t.key === route[0])?.key ?? '';
}

function TabBar() {
  const current = currentTab(useRoute());
  return (
    <nav className="tabbar" aria-label="Menu principal">
      {TABS.map((t) => (
        <a key={t.key} href={`#${t.path}`} className={t.key === current ? 'active' : undefined} aria-current={t.key === current ? 'page' : undefined}>
          <Icon name={t.icon} />
          <span>{t.label}</span>
        </a>
      ))}
    </nav>
  );
}

/** A link that first asks the open screen whether it may be left (unsaved input), then goes there. */
function GuardedLink({ to, className, children, ...rest }: { to: string; className?: string; children: ReactNode; 'aria-label'?: string }) {
  function go(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    void leaveAllowed().then((ok) => {
      if (ok) navigate(to);
    });
  }
  return (
    <a className={className} href={`#${to}`} onClick={go} {...rest}>
      {children}
    </a>
  );
}

export function Layout({
  title,
  back,
  titleAction,
  entry,
  bare,
  children,
}: {
  title: string;
  /** Inner screen: a back arrow before the wordmark leads there. */
  back?: string;
  /** Sits right next to the page's name, for acting on what it names. */
  titleAction?: ReactNode;
  /** A screen with typed input or a workout in progress: no tab bar, so a stray tap cannot leave it. */
  entry?: boolean;
  /** First launch: no tabs, nothing to sync with yet. */
  bare?: boolean;
  children: ReactNode;
}) {
  const route = useRoute();
  // "_fitness" sits at the left of every top bar and leads home; the page's own name is its heading below. The home screen
  // would only repeat it, so its heading is for screen readers only.
  const home = route[0] === undefined && back === undefined;
  return (
    <>
      <header className="topbar">
        <div className="topbar-side">
          {back !== undefined ? (
            <GuardedLink className="back" to={back} aria-label="Retour">
              ‹
            </GuardedLink>
          ) : null}
          <GuardedLink className="home-link" to="/">
            _fitness
          </GuardedLink>
        </div>
        {entry || bare ? null : <TabBar />}
        <div className="topbar-side topbar-end">
          {bare ? null : (
            <>
              <SyncBadge />
              {entry || route[0] === 'reglages' ? null : (
                <a className="icon-button" href="#/reglages" aria-label="Réglages" title="Réglages">
                  <Icon name="settings" />
                </a>
              )}
            </>
          )}
        </div>
      </header>
      <main className={entry || bare ? 'entry' : undefined}>
        <VersionBanner />
        <RejectedBanner />
        {titleAction ? (
          <div className="page-title-row">
            <h1 className="page-title">{title}</h1>
            {titleAction}
          </div>
        ) : (
          <h1 className={home ? 'visually-hidden' : 'page-title'}>{title}</h1>
        )}
        {children}
      </main>
      <ToastHost />
      <ConfirmHost />
    </>
  );
}

/** A short message after an action, with Undo when the action can be taken back. */
function ToastHost() {
  const { toast } = useFeedback();
  return (
    <div className="toast-host" role="status" aria-live="polite">
      {toast ? (
        <div className="toast" key={toast.id}>
          <span>{toast.text}</span>
          {toast.undo ? (
            <button
              type="button"
              onClick={() => {
                const undo = toast.undo!;
                dismissToast();
                void undo.run();
              }}
            >
              {toast.undo.label}
            </button>
          ) : null}
          <button type="button" className="toast-close" onClick={dismissToast} aria-label="Fermer">
            ×
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** The app's own confirm dialog (never window.confirm): the safe choice is first and focused, the other button names the action. */
function ConfirmHost() {
  const { confirm } = useFeedback();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (confirm && !el.open) el.showModal();
    if (!confirm && el.open) el.close();
  }, [confirm]);
  return (
    <dialog
      ref={dialog}
      className="confirm"
      onCancel={(e) => {
        e.preventDefault();
        confirm?.resolve(false);
      }}
    >
      {confirm ? (
        <>
          <p>{confirm.message}</p>
          <div className="actions">
            <button type="button" className="button button-secondary" autoFocus onClick={() => confirm.resolve(false)}>
              {confirm.cancelLabel}
            </button>
            <button type="button" className={`button ${confirm.danger ? 'button-danger-solid' : 'button-primary'}`} onClick={() => confirm.resolve(true)}>
              {confirm.confirmLabel}
            </button>
          </div>
        </>
      ) : null}
    </dialog>
  );
}

function SyncBadge() {
  const store = useStore();
  const { outbox, reachable, contacted, syncing, versionMismatch } = store;
  // Nothing to sync with until the Android app knows the server's address.
  if (needsServerAddress(store)) return null;
  const waiting = outbox.length;
  let label: string;
  let tone: string;
  if (versionMismatch) {
    label = waiting > 0 ? `Bloqué · ${waiting} en attente` : 'Bloqué';
    tone = 'offline';
  } else if (reachable && !contacted) {
    label = 'Connexion…';
    tone = 'syncing';
  } else if (!reachable) {
    label = waiting > 0 ? `Hors ligne · ${waiting} en attente` : 'Hors ligne';
    tone = 'offline';
  } else if (syncing || waiting > 0) {
    label = waiting > 0 ? `Envoi · ${waiting}` : 'Synchronisation…';
    tone = 'syncing';
  } else {
    label = 'À jour';
    tone = 'synced';
  }
  const hint = `${label} · Toucher pour synchroniser`;
  return (
    <button type="button" className={`sync sync-${tone}`} onClick={() => void sync()} title={hint} aria-label={hint}>
      {label}
    </button>
  );
}

function decrire(op: Operation): string {
  switch (op.kind) {
    case 'entrainement':
      return `Entraînement du ${op.data.date}`;
    case 'supprimer-entrainement':
      return 'Suppression d’un entraînement';
    case 'personnalise':
      return `Séance personnalisée du ${op.data.date}`;
    case 'supprimer-personnalise':
      return 'Suppression d’une séance personnalisée';
    case 'parcours':
    case 'supprimer-parcours':
      return 'Changement de niveau';
    case 'reprise':
      return op.data.kind === 'boucle' ? 'Boucle' : 'Mini-boucle';
    case 'exercice-actuel':
      return `Exercice actuel ${op.data.exercice}`;
    case 'programme-actuel':
      return 'Changement de programme';
    case 'note':
      return `Note sur ${op.data.exercice}`;
    case 'ajustement':
    case 'supprimer-ajustement':
      return 'Ajustement d’une consigne';
    case 'reglages':
      return 'Réglages';
  }
}

/** The app and the server speak different API versions: changes stay on the phone until one is updated. */
function VersionBanner() {
  const { versionMismatch, outbox } = useStore();
  if (!versionMismatch) return null;
  const garde = outbox.length > 0 ? ' Vos modifications restent sur le téléphone en attendant.' : '';
  return (
    <p className="banner banner-warn" role="alert">
      {versionMismatch === 'app'
        ? `Mettez l’application à jour : elle n’est plus compatible avec le serveur.${garde}`
        : `Le serveur n’est pas encore à jour pour cette version de l’application.${garde}`}
    </p>
  );
}

function RejectedBanner() {
  const { rejected } = useStore();
  if (rejected.length === 0) return null;
  return (
    <div className="banner banner-error" role="alert">
      <p>{rejected.length === 1 ? 'Une modification a été refusée par le serveur :' : `${rejected.length} modifications ont été refusées par le serveur :`}</p>
      <ul>
        {rejected.map(({ op, reason }, i) => (
          <li key={i}>
            {decrire(op)} : {reason}
          </li>
        ))}
      </ul>
      <button type="button" className="button button-small" onClick={() => void dismissRejected()}>
        Fermer
      </button>
    </div>
  );
}

export function NeedsConnection() {
  const { reachable } = useStore();
  if (reachable) return null;
  return <p className="banner banner-warn">Nécessite une connexion au serveur.</p>;
}

export function NotFound({ what }: { what: string }) {
  return (
    <Layout title="Introuvable" back="/">
      <p className="empty">{what} introuvable.</p>
    </Layout>
  );
}

/** A big − value + control, sized for a thumb mid-workout. */
export function Stepper({ value, onChange, min = 0, step = 1, format }: { value: number; onChange: (v: number) => void; min?: number; step?: number; format?: (v: number) => string }) {
  return (
    <div className="stepper">
      <button type="button" aria-label="Moins" onClick={() => onChange(Math.max(min, value - step))}>
        −
      </button>
      <output>{format ? format(value) : value}</output>
      <button type="button" aria-label="Plus" onClick={() => onChange(value + step)}>
        +
      </button>
    </div>
  );
}

/** The number typed, with a comma or a dot; 0 when empty or unreadable. */
function lireNombre(text: string, decimal: boolean): number {
  const n = Number(text.trim().replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) return 0;
  return decimal ? Math.round(n * 100) / 100 : Math.round(n);
}

/** A typed number; 0 means "not filled in yet" and shows as empty. */
export function ChampNombre({ value, onChange, label, decimal = false, max }: { value: number; onChange: (n: number) => void; label: string; decimal?: boolean; max: number }) {
  const [text, setText] = useState('');
  // Keeps what is being typed ("22,") only while it still reads as the value; otherwise (Chrono, deleted row, over max) shows the value.
  const shown = lireNombre(text, decimal) === value ? text : value === 0 ? '' : String(value).replace('.', ',');
  return (
    <input
      className="num"
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      aria-label={label}
      value={shown}
      onChange={(e) => {
        setText(e.target.value);
        onChange(Math.min(lireNombre(e.target.value, decimal), max));
      }}
    />
  );
}
