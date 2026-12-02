import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { loadRuntimeConfig, RuntimeConfigContext } from './config';
import { LangProvider } from './i18n/LangContext';
import { SessionProvider } from './session/Session';
import '@paincheck/shared/styles/base.css';

// No service worker or web app manifest: push reminders belong to the patient app only.
// The deployment's settings (e.g. the patient app address for QR codes) are read once, before the app starts.
void loadRuntimeConfig().then((config) => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RuntimeConfigContext.Provider value={config}>
      <SessionProvider>
        <LangProvider>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </LangProvider>
      </SessionProvider>
    </RuntimeConfigContext.Provider>
  </StrictMode>,
));
