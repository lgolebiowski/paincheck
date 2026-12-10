import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { LangProvider } from './i18n/LangContext';
import { SessionProvider } from './session/Session';
import { sampleData } from '@paincheck/shared/domain/seed';
import type { Dose, Reading } from '@paincheck/shared/domain/types';
import { REFRESH_MS } from './screens/Patients';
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
/** Patient cards in order; each card's accessible name starts with the patient's displayId. */
const cards = () => within(screen.getByRole('list', { name: 'Patients' })).getAllByRole('link');
const listedLabels = () => cards().map((a) => a.getAttribute('aria-label')!.split(',')[0]);
const card = (displayId: string) => screen.getByRole('link', { name: new RegExp(`^${displayId},`) });
const findCard = (displayId: string) => screen.findByRole('link', { name: new RegExp(`^${displayId},`) });
const MIN = 60_000;
const reading = (id: string, minAgo: number, level: number): Reading => ({ id, at: Date.now() - minAgo * MIN, level });
const dose = (id: string, minAgo: number, drug: Dose['drug'] = 'P'): Dose => ({ id, at: Date.now() - minAgo * MIN, drug, by: '214' });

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

    it('patients without readings: grey card, bed on the right, no Link phone or add/delete on the list', async () => {
      const { server, view } = setup({ signedInAs: 'right-key' });
      const [p10] = server.seed({ displayId: 'Patient 10', bed: '4' }, 'Patient 2');
      server.link(p10!);
      view();
      await screen.findByRole('list', { name: 'Patients' });
      expect(listedLabels()).toEqual(['Patient 2', 'Patient 10']);
      expect(card('Patient 10')).toHaveTextContent('Bed 4');
      expect(card('Patient 10')).toHaveTextContent('No readings yet');
      expect(card('Patient 2')).toHaveTextContent('No phone linked yet');
      expect(card('Patient 2')).toHaveTextContent('–');
      expect(screen.queryByRole('link', { name: /link phone/i })).not.toBeInTheDocument();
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
      expect(await findCard('Bed 1')).toBeInTheDocument();
    });

    it('sends unknown paths to the patient list', async () => {
      setup({ signedInAs: 'right-key', path: '/nope' }).view();
      expect(await screen.findByRole('heading', { name: 'Patients' })).toBeInTheDocument();
    });
  });

  describe('linking a phone', () => {
    it('from the patient’s history, creates a new code (codes are never shown twice)', async () => {
      const { server, view } = setup({ signedInAs: 'right-key' });
      server.seed('Bed 4');
      view();
      await userEvent.click(await findCard('Bed 4'));
      await userEvent.click(await screen.findByRole('link', { name: 'Link phone' }));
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
      await userEvent.click(await findCard('Bed 3'));
      await userEvent.click(await screen.findByRole('link', { name: 'Link phone' }));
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
    it('tapping a patient opens their pain history', async () => {
      const { server, view } = setup({ signedInAs: 'right-key' });
      server.seed('Bed 12');
      const id = server.patients[0]!.id;
      server.link(id);
      server.setHistory(id, sampleData());
      view();
      await userEvent.click(await findCard('Bed 12'));
      expect(await screen.findByRole('heading', { name: 'Pain history' })).toBeInTheDocument();
      expect(screen.getByText('Bed 12', { selector: 'strong' })).toBeInTheDocument();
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
      await userEvent.click(await findCard('Bed 3'));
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

  describe('ward overview (as in the design)', () => {
    function ward() {
      const ctx = setup({ signedInAs: 'right-key' });
      const [p1, p2, p3, p4] = ctx.server.seed(
        { displayId: 'Patient 1', bed: '3' }, { displayId: 'Patient 2', bed: '8' }, { displayId: 'Patient 3', bed: '7' },
        { displayId: 'Patient 4', bed: '5' }, { displayId: 'Patient 5' },
      );
      for (const id of [p1, p2, p3, p4]) ctx.server.link(id!);
      ctx.server.setHistory(p1!, { readings: [reading('a', 18, 7)], doses: [dose('a1', 200, 'M')] }); // waiting, no dose since
      ctx.server.setHistory(p2!, { readings: [reading('b', 10, 6)], doses: [] }); // waiting
      ctx.server.setHistory(p3!, { readings: [reading('c0', 120, 8), reading('c', 40, 5)], doses: [dose('c1', 110), dose('c2', 30)] }); // medicated 10 min after
      ctx.server.setHistory(p4!, { readings: [reading('d', 55, 3)], doses: [dose('d1', 300)] }); // comfortable
      return ctx;
    }

    it('orders by who needs attention, with status, badge and last medication on each card', async () => {
      ward().view();
      await screen.findByRole('list', { name: 'Patients' });
      expect(listedLabels()).toEqual(['Patient 1', 'Patient 2', 'Patient 3', 'Patient 4', 'Patient 5']);
      expect(card('Patient 1')).toHaveTextContent('7');
      expect(card('Patient 1')).toHaveTextContent('Bed 3');
      expect(card('Patient 1')).toHaveTextContent('Needs attention · Waiting 18 min · no medication');
      expect(card('Patient 1')).toHaveTextContent(/18 min ago · Morphine 2.5 mg at \d\d:\d\d/);
      expect(card('Patient 2')).toHaveTextContent('10 min ago · No medication');
      expect(card('Patient 3')).toHaveTextContent('Medicated · 10 min after pain 5');
      expect(card('Patient 4')).toHaveTextContent('Comfortable · Pain 3 or below');
      expect(card('Patient 5')).toHaveTextContent('No phone linked yet');
      expect(card('Patient 1').getAttribute('aria-label')).toBe('Patient 1, bed 3, latest pain 7, Needs attention · Waiting 18 min · no medication. Open pain history.');
    });

    it('shows how many need attention and today’s average response time', async () => {
      ward().view();
      // Patient 3's pain 8 was answered after 10 min; nothing else above 3 was answered within 60 min.
      expect(await screen.findByRole('status')).toHaveTextContent('2 patients need attention nowAverage response today: 10 min');
    });

    it('filters: all, needs attention, pain above 3, with counts', async () => {
      ward().view();
      await screen.findByRole('list', { name: 'Patients' });
      const filters = within(screen.getByRole('group', { name: 'Filter patients' }));
      expect(filters.getByRole('button', { name: 'All 5' })).toHaveAttribute('aria-pressed', 'true');
      await userEvent.click(filters.getByRole('button', { name: 'Needs attention 2' }));
      expect(listedLabels()).toEqual(['Patient 1', 'Patient 2']);
      await userEvent.click(filters.getByRole('button', { name: 'Pain > 3 3' }));
      expect(listedLabels()).toEqual(['Patient 1', 'Patient 2', 'Patient 3']);
      await userEvent.click(filters.getByRole('button', { name: 'All 5' }));
      expect(cards()).toHaveLength(5);
    });

    it('says when no patient matches a filter, and shows no banner when nobody needs attention', async () => {
      const { server, view } = setup({ signedInAs: 'right-key' });
      const [id] = server.seed('Patient 1');
      server.link(id!);
      server.setHistory(id!, { readings: [reading('a', 5, 2)], doses: [] });
      view();
      await screen.findByRole('list', { name: 'Patients' });
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Needs attention 0' }));
      expect(screen.getByText('No patients match this filter.')).toBeInTheDocument();
    });

    describe('updates by itself', () => {
      afterEach(() => vi.useRealTimers());

      it('reloads every 30 seconds and when the tab is shown again, keeping the list on a failed refresh', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        const { server, view } = setup({ signedInAs: 'right-key' });
        const [id] = server.seed('Patient 1');
        server.link(id!);
        view();
        expect(await findCard('Patient 1')).toHaveTextContent('No readings yet');

        server.setHistory(id!, { readings: [reading('a', 1, 8)], doses: [] });
        await vi.advanceTimersByTimeAsync(REFRESH_MS);
        await vi.waitFor(() => expect(card('Patient 1')).toHaveTextContent('Needs attention'));

        server.state.offline = true;
        await vi.advanceTimersByTimeAsync(REFRESH_MS);
        expect(card('Patient 1')).toHaveTextContent('Needs attention');
        expect(screen.queryByText('Could not load patients.')).not.toBeInTheDocument();

        server.state.offline = false;
        server.setHistory(id!, { readings: [reading('a', 1, 8), reading('b', 0, 2)], doses: [] });
        document.dispatchEvent(new Event('visibilitychange'));
        await vi.waitFor(() => expect(card('Patient 1')).toHaveTextContent('Comfortable'));
      });
    });
  });
});
