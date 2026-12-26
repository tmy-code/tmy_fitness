import { useEffect, useState } from 'react';
import { Layout, NotFound } from './components.tsx';
import { AccueilPage } from './pages/Accueil.tsx';
import { CarnetDetail, CarnetPage } from './pages/Carnet.tsx';
import { ConsignePage } from './pages/Consigne.tsx';
import { EntrainementPage } from './pages/Entrainement.tsx';
import { BouclePage, BouclesPage, ChangerNiveauPage, NiveauxPage } from './pages/Niveaux.tsx';
import { ProgresPage } from './pages/Progres.tsx';
import { PersonnaliseDetail, PersonnalisePage } from './pages/Personnalise.tsx';
import { PremierLancement } from './pages/Serveur.tsx';
import { AjusterPage, ReglagesPage } from './pages/Reglages.tsx';
import { RoutineRun, SouplessePage } from './pages/Souplesse.tsx';
import { TestRun, TestsPage } from './pages/Tests.tsx';
import { navigate, useRoute } from './router.ts';
import { needsServerAddress, sync, useStore } from './store.ts';
import { updaterConfig } from './updater/config.ts';
import { shouldOpenUpdateScreen } from './updater/release.ts';
import { markPrompted, skippedVersion, useUpdater } from './updater/store.ts';
import { UpdateScreen } from './updater/UpdateScreen.tsx';

/** True while the user is typing: a field has the focus, or a text field on screen has text. */
function userIsTyping(): boolean {
  const el = document.activeElement;
  if (el instanceof HTMLElement) {
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || el.isContentEditable) return true;
  }
  return Array.from(document.querySelectorAll('main input, main textarea')).some(
    (field) => (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) && field.type !== 'checkbox' && field.type !== 'radio' && field.value.trim() !== '',
  );
}

/** Opens the "Nouvelle version" screen by itself, only from the home screen, once per session (ADR 0004).
 *  Never while an Entraînement is in progress (a brouillon exists) or while the user is typing: it then waits. */
function useAutoUpdatePrompt(route: string[], ready: boolean, entrainementEnCours: boolean) {
  const updater = useUpdater();
  const [, setTick] = useState(0);
  const release = updater.check.status === 'available' ? updater.check.release : null;
  const open =
    ready &&
    !entrainementEnCours &&
    shouldOpenUpdateScreen({
      route,
      release,
      // A failure of an earlier session must not hide a new release.
      downloadStatus: updater.download.status === 'failed' ? 'idle' : updater.download.status,
      skippedVersion: skippedVersion(),
      promptedThisSession: updater.promptedThisSession,
      // Home has no leave guard; typing is checked below.
      leaveGuarded: false,
    });

  // Look again when the focus leaves a field or the text changes.
  useEffect(() => {
    if (!open) return;
    const again = () => setTimeout(() => setTick((n) => n + 1), 0);
    document.addEventListener('focusout', again);
    document.addEventListener('input', again);
    return () => {
      document.removeEventListener('focusout', again);
      document.removeEventListener('input', again);
    };
  }, [open]);

  useEffect(() => {
    if (!open || userIsTyping()) return;
    markPrompted(true);
    navigate(updaterConfig.screenPath);
  });
}

export function App() {
  const store = useStore();
  const { view, loaded, reachable, syncing, brouillon } = store;
  const route = useRoute();
  useAutoUpdatePrompt(route, loaded && !needsServerAddress(store) && view !== null, brouillon !== null);

  if (!loaded) return null;
  if (needsServerAddress(store)) return <PremierLancement />;
  if (!view) {
    return (
      <Layout title="Accueil">
        <div className="empty">
          {syncing ? (
            <p>Chargement…</p>
          ) : (
            <>
              <p>{reachable ? 'Chargement…' : 'Serveur injoignable.'}</p>
              <p className="muted">L’application doit être ouverte une première fois avec une connexion au serveur.</p>
              <button type="button" className="button" onClick={() => void sync()}>
                Réessayer
              </button>
            </>
          )}
        </div>
      </Layout>
    );
  }

  const { methode, carnet } = view;
  const [section, id] = route;

  if (section === 'reglages' && id === 'mise-a-jour') return <UpdateScreen />;
  // Needs no Méthode.
  if (section === 'personnalise') return <PersonnalisePage carnet={carnet} />;
  if (section === undefined || !methode) return <AccueilPage methode={methode} carnet={carnet} />;
  if (section === 'entrainement') return <EntrainementPage methode={methode} carnet={carnet} />;
  if (section === 'tests') return id ? <TestRun methode={methode} carnet={carnet} testId={id} /> : <TestsPage methode={methode} carnet={carnet} />;
  if (section === 'niveaux' && id === 'changer') return <ChangerNiveauPage methode={methode} carnet={carnet} />;
  if (section === 'niveaux' && id === 'boucle') return <BouclesPage methode={methode} carnet={carnet} />;
  if (section === 'niveaux') return <NiveauxPage methode={methode} carnet={carnet} />;
  if (section === 'boucle' && id) return <BouclePage methode={methode} carnet={carnet} niveauId={id} />;
  if (section === 'consigne' && id) return <ConsignePage methode={methode} carnet={carnet} consigneId={id} />;
  if (section === 'progres') return <ProgresPage methode={methode} carnet={carnet} />;
  if (section === 'carnet') {
    if (!id) return <CarnetPage methode={methode} carnet={carnet} />;
    if (carnet.personnalises.some((e) => e.id === id)) return <PersonnaliseDetail key={id} carnet={carnet} id={id} />;
    return <CarnetDetail key={id} methode={methode} carnet={carnet} id={id} />;
  }
  if (section === 'souplesse') return id ? <RoutineRun methode={methode} routineId={id} /> : <SouplessePage methode={methode} carnet={carnet} />;
  if (section === 'reglages') return <ReglagesPage methode={methode} carnet={carnet} />;
  if (section === 'ajuster' && id) return <AjusterPage key={id} methode={methode} carnet={carnet} consigneId={id} />;
  return <NotFound what="Page" />;
}
