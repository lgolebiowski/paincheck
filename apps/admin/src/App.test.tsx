import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { LangProvider } from './i18n/LangContext';
import { SessionProvider } from './session/Session';
import { createFakeAdminServer } from './test/fakeAdminServer';

const KEY_STORAGE = 'painAdmin.key';

function setup({ signedInAs }: { signedInAs?: string } = {}) {
  const server = createFakeAdminServer('admin-key');
  if (signedInAs) window.localStorage.setItem(KEY_STORAGE, signedInAs);
  const view = () => render(<SessionProvider createApi={server.createApi}><LangProvider><App /></LangProvider></SessionProvider>);
  return { server, view };
}
const rows = () => within(screen.getByRole('list', { name: 'Patients' })).getAllByRole('listitem');
const listed = () => rows().map((li) => li.querySelector('span span')?.textContent);
const openAddForm = async () => userEvent.click(await screen.findByRole('button', { name: 'Add patient' }));
const submitAdd = () => userEvent.click(within(screen.getByRole('form', { name: 'Add patient' })).getByRole('button', { name: 'Add' }));

describe('management app', () => {
  beforeEach(() => window.localStorage.clear());

  describe('sign-in', () => {
    it('asks for the admin key, refuses a wrong one, and remembers a right one', async () => {
      setup().view();
      expect(screen.getByRole('heading', { name: 'Management sign-in' })).toBeInTheDocument();
      await userEvent.type(screen.getByLabelText('Admin key'), 'wrong');
      await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('That key was not accepted.');
      expect(window.localStorage.getItem(KEY_STORAGE)).toBeNull();
      await userEvent.clear(screen.getByLabelText('Admin key'));
      await userEvent.type(screen.getByLabelText('Admin key'), 'admin-key');
      await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      expect(await screen.findByRole('heading', { name: 'Patients' })).toBeInTheDocument();
      expect(window.localStorage.getItem(KEY_STORAGE)).toBe('admin-key');
    });

    it('says when management access is not set up on the server', async () => {
      const { server, view } = setup();
      server.state.disabled = true;
      view();
      await userEvent.type(screen.getByLabelText('Admin key'), 'admin-key');
      await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Management access is not set up on this server yet.');
    });

    it('signs out on request', async () => {
      setup({ signedInAs: 'admin-key' }).view();
      await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
      expect(screen.getByRole('heading', { name: 'Management sign-in' })).toBeInTheDocument();
      expect(window.localStorage.getItem(KEY_STORAGE)).toBeNull();
    });

    it('signs out when the stored key stops working', async () => {
      setup({ signedInAs: 'old-key' }).view();
      expect(await screen.findByRole('heading', { name: 'Management sign-in' })).toBeInTheDocument();
      expect(window.localStorage.getItem(KEY_STORAGE)).toBeNull();
    });
  });

  describe('patient list', () => {
    it('lists patients by displayId with their description; the internal id is not shown', async () => {
      const { server, view } = setup({ signedInAs: 'admin-key' });
      server.seed('Bed 10', ['Bed 2', 'Hip replacement']);
      view();
      await screen.findByRole('list', { name: 'Patients' });
      expect(listed()).toEqual(['Bed 2', 'Bed 10']);
      expect(screen.getByText('Hip replacement')).toBeInTheDocument();
      for (const p of server.patients) expect(screen.queryByText(p.id, { exact: false })).not.toBeInTheDocument();
    });

    it('shows an empty list', async () => {
      setup({ signedInAs: 'admin-key' }).view();
      expect(await screen.findByText('No patients yet.')).toBeInTheDocument();
    });
  });

  describe('adding', () => {
    it('adds a patient with a displayId and an optional description', async () => {
      const { server, view } = setup({ signedInAs: 'admin-key' });
      view();
      await openAddForm();
      await userEvent.type(screen.getByLabelText('Display ID'), '  Bed   4 ');
      await userEvent.type(screen.getByLabelText('Description (optional)'), 'Knee arthroscopy');
      await submitAdd();
      expect(await screen.findByRole('status')).toHaveTextContent('Bed 4 added.');
      expect(listed()).toEqual(['Bed 4']);
      expect(server.patients[0]).toMatchObject({ displayId: 'Bed 4', description: 'Knee arthroscopy' });
      expect(screen.queryByRole('form', { name: 'Add patient' })).not.toBeInTheDocument();
    });

    it('stores an optional bed and shows it on the list', async () => {
      const { server, view } = setup({ signedInAs: 'admin-key' });
      view();
      await openAddForm();
      await userEvent.type(screen.getByLabelText('Display ID'), 'Patient 1');
      await userEvent.type(screen.getByLabelText('Bed (optional)'), ' 4B ');
      await submitAdd();
      expect(await screen.findByRole('status')).toHaveTextContent('Patient 1 added.');
      expect(server.patients[0]).toMatchObject({ displayId: 'Patient 1', bed: '4B' });
      expect(rows()[0]).toHaveTextContent('Bed 4B');
    });

    it('needs a displayId; the description can be left empty', async () => {
      const { server, view } = setup({ signedInAs: 'admin-key' });
      view();
      await openAddForm();
      await submitAdd();
      expect(screen.getByRole('alert')).toHaveTextContent('Enter a display ID of up to 40 characters.');
      expect(server.patients).toHaveLength(0);
      await userEvent.type(screen.getByLabelText('Display ID'), 'Room 1');
      await submitAdd();
      expect(await screen.findByRole('status')).toHaveTextContent('Room 1 added.');
      expect(server.patients[0]).not.toHaveProperty('description');
    });

    it('refuses a displayId another patient has, keeping the form', async () => {
      const { server, view } = setup({ signedInAs: 'admin-key' });
      server.seed('Bed 2');
      view();
      await openAddForm();
      await userEvent.type(screen.getByLabelText('Display ID'), 'bed 2');
      await submitAdd();
      expect(await screen.findByRole('alert')).toHaveTextContent('Another patient already has this display ID.');
      expect(screen.getByLabelText('Display ID')).toHaveValue('bed 2');
      expect(server.patients).toHaveLength(1);
    });

    it('cancel closes the form without adding', async () => {
      const { server, view } = setup({ signedInAs: 'admin-key' });
      view();
      await openAddForm();
      await userEvent.type(screen.getByLabelText('Display ID'), 'Bed 9');
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('form', { name: 'Add patient' })).not.toBeInTheDocument();
      expect(server.patients).toHaveLength(0);
    });
  });

  describe('deleting', () => {
    it('asks for confirmation, then deletes the patient', async () => {
      const { server, view } = setup({ signedInAs: 'admin-key' });
      server.seed('Bed 1', 'Bed 2');
      view();
      await userEvent.click(await screen.findByRole('button', { name: 'Delete Bed 1' }));
      const dialog = screen.getByRole('alertdialog', { name: 'Delete Bed 1?' });
      expect(dialog).toHaveTextContent('all their pain readings and doses');
      expect(server.patients).toHaveLength(2);
      await userEvent.click(within(dialog).getByRole('button', { name: 'Delete patient' }));
      expect(await screen.findByRole('status')).toHaveTextContent('Bed 1 deleted.');
      expect(listed()).toEqual(['Bed 2']);
      expect(server.patients.map((p) => p.displayId)).toEqual(['Bed 2']);
    });

    it('cancelling keeps the patient', async () => {
      const { server, view } = setup({ signedInAs: 'admin-key' });
      server.seed('Bed 1');
      view();
      await userEvent.click(await screen.findByRole('button', { name: 'Delete Bed 1' }));
      await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
      expect(server.patients).toHaveLength(1);
    });

    it('explains when deleting fails and keeps the patient listed', async () => {
      const { server, view } = setup({ signedInAs: 'admin-key' });
      server.seed('Bed 1');
      view();
      await userEvent.click(await screen.findByRole('button', { name: 'Delete Bed 1' }));
      server.state.offline = true;
      await userEvent.click(screen.getByRole('button', { name: 'Delete patient' }));
      expect(await within(screen.getByRole('alertdialog')).findByRole('alert')).toHaveTextContent('Could not delete the patient.');
      expect(listed()).toEqual(['Bed 1']);
    });
  });

  it('switches to Polish', async () => {
    setup({ signedInAs: 'admin-key' }).view();
    await userEvent.click(await screen.findByRole('button', { name: 'PL' }));
    expect(screen.getByRole('heading', { name: 'Pacjenci' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dodaj pacjenta' })).toBeInTheDocument();
  });
});
