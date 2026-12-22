import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { initAlerteRepos } from './alerte-repos.ts';
import { App } from './App.tsx';
import { initAndroidApp, isAndroidApp } from './native.ts';
import { initStore } from './store.ts';
import { initUpdater } from './updater/store.ts';
import './tokens.css';
import './styles.css';

// The Android app bundles its screens, so it has no service worker.
if (isAndroidApp) initAndroidApp();
else registerSW({ immediate: true });
void initStore();
// In-app updates (ADR 0004): fire and forget, the app never waits for it.
if (isAndroidApp) initUpdater();
if (isAndroidApp) initAlerteRepos();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
