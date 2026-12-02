import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { LangProvider } from '../i18n/LangContext';
import { StoreProvider } from '../storage/StoreContext';
import { createStore } from '../storage/store';
import { createFakeServer } from '../test/fakeServer';
import { PainCheck } from './PainCheck';

const PID = '11111111-1111-4111-8111-111111111111';

function setup() {
  const server = createFakeServer();
  const store = createStore({ api: server.apiFor(PID), patientId: PID });
  render(
    <StoreProvider store={store}><LangProvider><MemoryRouter><PainCheck /></MemoryRouter></LangProvider></StoreProvider>,
  );
  return { store, server };
}

describe('PainCheck flow', () => {
  beforeEach(() => window.localStorage.clear());

  it('records a reading only after confirmation', async () => {
    const { server } = setup();
    await userEvent.click(screen.getByRole('button', { name: /pain level 7/i }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(server.data(PID).readings.map((r) => r.level)).toEqual([7]));
    expect(screen.getByText('Thank you')).toBeInTheDocument();
  });

  it('cancelling does not record', async () => {
    const { server } = setup();
    await userEvent.click(screen.getByRole('button', { name: /pain level 3/i }));
    await userEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 0));
    expect(server.data(PID).readings).toHaveLength(0);
  });

  it('switches to Polish', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'PL' }));
    expect(screen.getByRole('heading', { name: 'Jak bardzo Cię teraz boli?' })).toBeInTheDocument();
  });

  it('offers no way to see past readings, before or after recording one', async () => {
    setup();
    expect(screen.queryByRole('link', { name: /history/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /pain level 5/i }));
    await userEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(screen.getByText('Thank you')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
