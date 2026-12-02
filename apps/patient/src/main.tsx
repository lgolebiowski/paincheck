import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { LangProvider } from './i18n/LangContext';
import { StoreProvider } from './storage/StoreContext';
import { api, patientId } from './api/instance';
import { createStore, startSync } from './storage/store';
import { registerServiceWorker } from './push/subscription';
import '@paincheck/shared/styles/base.css';

void registerServiceWorker();

const app = (linked: boolean) => (
  <LangProvider>
    <BrowserRouter>
      <App linked={linked} />
    </BrowserRouter>
  </LangProvider>
);

let root;
if (patientId) {
  const store = createStore({ api, patientId });
  startSync(store);
  root = <StoreProvider store={store}>{app(true)}</StoreProvider>;
} else {
  // Not linked to a patient yet: only the join screen, and nothing is synced.
  root = app(false);
}

createRoot(document.getElementById('root')!).render(<StrictMode>{root}</StrictMode>);
