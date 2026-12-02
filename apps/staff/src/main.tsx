import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import { LangProvider } from './i18n/LangContext';
import { SessionProvider } from './session/Session';
import '@paincheck/shared/styles/base.css';

// No service worker or web app manifest: push reminders belong to the patient app only.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SessionProvider>
      <LangProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </LangProvider>
    </SessionProvider>
  </StrictMode>,
);
