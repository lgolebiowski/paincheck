import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { LangProvider } from './i18n/LangContext';
import { StoreProvider } from './storage/StoreContext';
import { createStore } from './storage/store';
import { createFakeServer } from './test/fakeServer';

vi.mock('./push/subscription', () => ({ syncPushLanguage: vi.fn(async () => {}), getPushState: vi.fn(async () => 'unsupported') }));

const PID = '11111111-1111-4111-8111-111111111111';

describe('patient app routes', () => {
  it('the old history address now just opens the pain check', () => {
    const store = createStore({ api: createFakeServer().apiFor(PID), patientId: PID });
    render(<StoreProvider store={store}><LangProvider><MemoryRouter initialEntries={['/history']}><App linked /></MemoryRouter></LangProvider></StoreProvider>);
    expect(screen.getByRole('heading', { name: 'How much pain are you in right now?' })).toBeInTheDocument();
  });
});
