import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { LangProvider } from './i18n/LangContext';
import { SessionProvider } from './session/Session';
import '@paincheck/shared/styles/base.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SessionProvider>
      <LangProvider>
        <App />
      </LangProvider>
    </SessionProvider>
  </StrictMode>,
);
