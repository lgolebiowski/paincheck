import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { LangProvider } from './i18n/LangContext';
import { SessionProvider } from './session/Session';
import { sampleData } from '@paincheck/shared/domain/seed';
import { createFakeStaffServer } from './test/fakeStaffServer';

const KEY_STORAGE = 'painStaff.key';

function setup({ path = '/', signedInAs }: { path?: string; signedInAs?: string } = {}) {
  const server = createFakeStaffServer('right-key');
  if (signedInAs) window.localStorage.setItem(KEY_STORAGE, signedInAs);
  const view = () => render(
    <SessionProvider createApi={server.createApi}>
      <LangProvider><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></LangProvider>
    </SessionProvider>,
  );
  return { server, view };
}

const signIn = async (key: string) => {
  await userEvent.type(screen.getByLabelText('Staff key'), key);
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
};
const listedLabels = () => within(screen.getByRole('list', { name: 'Patients' })).getAllByRole('listitem').map((li) => li.querySelector('span span')?.textContent);

describe('staff app', () => {
  beforeEach(() => window.localStorage.clear());

  describe('sign-in', () => {
    it('asks for the staff key and refuses a wrong one without storing it', async () => {
      setup().view();
      expect(screen.getByRole('heading', { name: 'Staff sign-in' })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      expect(screen.getByRole('alert')).toHaveTextContent('Enter the staff key.');
      await signIn('wrong-key');
      expect(await screen.findByRole('alert')).toHaveTextContent('That key was not accepted.');
      expect(window.localStorage.getItem(KEY_STORAGE)).toBeNull();
    });

    it('accepts the right key, remembers it on this device, and opens the patient list', async () => {
      setup().view();
      await signIn('  right-key ');
      expect(await screen.findByRole('heading', { name: 'Patients' })).toBeInTheDocument();
      expect(window.localStorage.getItem(KEY_STORAGE)).toBe('right-key');
    });

    it('explains when the server is unreachable or has staff access switched off', async () => {
      const { server, view } = setup();
      view();
      server.state.offline = true;
      await signIn('right-key');
      expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server. Try again.');
      server.state.offline = false;
      server.state.disabled = true;
      await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Staff access is not set up on this server yet.');
    });

    it('signs out when the stored key stops working', async () => {
      setup({ signedInAs: 'old-key' }).view();
      expect(await screen.findByRole('heading', { name: 'Staff sign-in' })).toBeInTheDocument();
      expect(window.localStorage.getItem(KEY_STORAGE)).toBeNull();
    });

    it('signs out on request', async () => {
      setup({ signedInAs: 'right-key' }).view();
      await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
      expect(screen.getByRole('heading', { name: 'Staff sign-in' })).toBeInTheDocument();
      expect(window.localStorage.getItem(KEY_STORAGE)).toBeNull();
    });
  });

  describe('patient list', () => {
    it('shows an empty list', async () => {
      setup({ signedInAs: 'right-key' }).view();
      expect(await screen.findByText('No patients yet. Patients are added in the management app.')).toBeInTheDocument();
    });

    it('lists patients by displayId, numbers in number order, with their description; no way to add or delete', async () => {
      const { server, view } = setup({ signedInAs: 'right-key' });
      server.seed('Bed 10', 'Room 1', ['Bed 2', 'Hip replacement']);
      view();
      await screen.findByRole('list', { name: 'Patients' });
      expect(listedLabels()).toEqual(['Bed 2', 'Bed 10', 'Room 1']);
      expect(screen.getByText('Hip replacement')).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /add patient/i })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /add|delete/i })).not.toBeInTheDocument();
    });

    it('offers a retry when the list cannot be loaded', async () => {
      const { server, view } = setup({ signedInAs: 'right-key' });
      server.seed('Bed 1');
      server.state.offline = true;
      view();
      expect(await screen.findByRole('alert')).toHaveTextContent('Could not load patients.');
      server.state.offline = false;
      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByText('Bed 1')).toBeInTheDocument();
    });

    it('sends unknown paths to the patient list', async () => {
      setup({ signedInAs: 'right-key', path: '/nope' }).view();
      expect(await screen.findByRole('heading', { name: 'Patients' })).toBeInTheDocument();
    });
  });

  describe('linking a phone', () => {
    it('from the list, creates a new code for a patient (codes are never shown twice)', async () => {
      const { server, view } = setup({ signedInAs: 'right-key' });
      server.seed('Bed 4');
      view();
      await userEvent.click(await screen.findByRole('link', { name: 'Link phone for Bed 4' }));
      expect(screen.getByText(/Codes are only shown once/)).toBeInTheDocument();
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Create code' }));
      const invite = server.invites.at(-1)!;
      expect(await screen.findByText(`${invite.code.slice(0, 5)}-${invite.code.slice(5)}`)).toBeInTheDocument();
      expect(invite.patientId).toBe(server.patients[0]!.id);
      await userEvent.click(screen.getByRole('button', { name: 'Create a new code' }));
      expect(server.invites).toHaveLength(2);
    });

    it('says so when the patient no longer exists', async () => {
      setup({ signedInAs: 'right-key', path: '/patients/missing/invite' }).view();
      await userEvent.click(await screen.findByRole('button', { name: 'Create code' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('This patient is no longer on the list.');
    });

    it('goes back to the sign-in screen if the key is refused while creating a code', async () => {
      const { server, view } = setup({ signedInAs: 'right-key' });
      server.seed('Bed 3');
      view();
      await userEvent.click(await screen.findByRole('link', { name: 'Link phone for Bed 3' }));
      server.state.key = 'changed-key';
      await userEvent.click(screen.getByRole('button', { name: 'Create code' }));
      expect(await screen.findByRole('heading', { name: 'Staff sign-in' })).toBeInTheDocument();
      expect(server.invites).toHaveLength(0);
    });
  });

  it('switches to Polish', async () => {
    setup({ signedInAs: 'right-key' }).view();
    await userEvent.click(await screen.findByRole('button', { name: 'PL' }));
    expect(screen.getByRole('heading', { name: 'Pacjenci' })).toBeInTheDocument();
    expect(screen.getByText('Ocena bólu · Personel')).toBeInTheDocument();
  });

  describe('linked phones and patient history', () => {
    it('offers Link phone only for patients whose phone is not linked yet', async () => {
      const { server, view } = setup({ signedInAs: 'right-key' });
      server.seed('Bed 1', 'Bed 2');
      server.link(server.patients[0]!.id);
      view();
      await screen.findByRole('list', { name: 'Patients' });
      expect(screen.queryByRole('link', { name: 'Link phone for Bed 1' })).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Link phone for Bed 2' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Open pain history for Bed 1' })).toHaveTextContent(/Phone linked/);
      expect(screen.getByRole('link', { name: 'Open pain history for Bed 2' })).toHaveTextContent('No phone linked yet');
    });

    it('tapping a patient opens their pain history', async () => {
      const { server, view } = setup({ signedInAs: 'right-key' });
      server.seed('Bed 12');
      const id = server.patients[0]!.id;
      server.link(id);
      server.setHistory(id, sampleData());
      view();
      await userEvent.click(await screen.findByRole('link', { name: 'Open pain history for Bed 12' }));
      expect(await screen.findByRole('heading', { name: 'Pain history · Bed 12' })).toBeInTheDocument();
      expect(screen.getByText('Average pain')).toBeInTheDocument();
      expect(screen.getByRole('img', { name: /Pain readings from/ })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Timeline' })).toBeInTheDocument();
      expect(screen.getAllByText(/Morphine 2.5 mg/).length).toBeGreaterThan(0);
      // The phone is linked, so no linking is offered here either.
      expect(screen.queryByRole('link', { name: /link/i })).not.toBeInTheDocument();
    });

    it('shows an empty history and offers to link a phone', async () => {
      const { server, view } = setup({ signedInAs: 'right-key' });
      server.seed('Bed 3');
      view();
      await userEvent.click(await screen.findByRole('link', { name: 'Open pain history for Bed 3' }));
      expect(await screen.findByText('No pain readings yet.')).toBeInTheDocument();
      expect(screen.getByText('No phone linked yet')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('link', { name: 'Link phone' }));
      expect(screen.getByRole('heading', { name: 'Link phone · Bed 3' })).toBeInTheDocument();
    });

    it('says so when the patient no longer exists', async () => {
      setup({ signedInAs: 'right-key', path: '/patients/missing' }).view();
      expect(await screen.findByRole('alert')).toHaveTextContent('This patient is no longer on the list.');
    });
  });
});
