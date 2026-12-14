import { isAndroidApp } from '../native.ts';
import { checkNow, updateNow, useUpdater } from './store.ts';
import { UI, updateErrorText } from './texts.ts';

/** The "Application" block of Réglages: the version and the manual check for an update (ADR 0004). */
export function UpdateSettings() {
  const u = useUpdater();
  const version = u.build?.versionName ?? '';

  if (!isAndroidApp) {
    return (
      <section className="card">
        <h2>{UI.settingsTitle}</h2>
        <p className="muted">{UI.settingsWeb}</p>
      </section>
    );
  }

  if (u.build?.debuggable) {
    return (
      <section className="card">
        <h2>{UI.settingsTitle}</h2>
        <p className="muted">{UI.settingsTest(version)}</p>
        <button type="button" className="button button-block" disabled>
          {UI.check}
        </button>
        <p className="muted small">{UI.testHint}</p>
      </section>
    );
  }

  const checking = u.check.status === 'checking';
  const busy = u.download.status !== 'idle' && u.download.status !== 'failed';
  const release = u.check.status === 'available' ? u.check.release : null;

  return (
    <section className="card">
      <h2>{UI.settingsTitle}</h2>
      {version ? <p className="muted">{UI.settingsVersion(version)}</p> : null}
      <button type="button" className="button button-block" disabled={checking || !u.enabled} onClick={() => void checkNow(true)}>
        {checking ? UI.checking : UI.check}
      </button>
      {!u.enabled && !checking ? <p className="muted small">{UI.unavailable}</p> : null}
      <div role="status">
        {u.check.status === 'up-to-date' && !busy ? <p className="banner banner-ok">{UI.latest}</p> : null}
        {u.check.status === 'error' ? <p className="banner banner-error">{updateErrorText(u.check.code)}</p> : null}
        {busy || release ? (
          <>
            <p>{busy ? UI.inProgress : UI.available(release?.version ?? '')}</p>
            <button type="button" className="button button-primary button-block" onClick={updateNow}>
              {u.download.status === 'ready' ? UI.install : busy ? UI.seeProgress : UI.download}
            </button>
          </>
        ) : null}
      </div>
    </section>
  );
}
