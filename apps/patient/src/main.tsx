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

const store = createStore({ api, patientId });
startSync(store);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider store={store}>
      <LangProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </LangProvider>
    </StoreProvider>
  </StrictMode>,
);
