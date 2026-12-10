import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { LangProvider } from '../i18n/LangContext';
import { SessionProvider } from '../session/Session';
import { createFakeStaffServer } from '../test/fakeStaffServer';

function setup({ staffNumber }: { staffNumber?: string } = {}) {
  window.localStorage.setItem('painStaff.key', 'right-key');
  if (staffNumber) window.localStorage.setItem('painStaff.number', staffNumber);
  const server = createFakeStaffServer('right-key');
  const [id] = server.seed({ displayId: 'Patient 7', bed: '12', description: 'Hip replacement' });
  server.link(id!);
  render(
    <SessionProvider createApi={server.createApi}>
      <LangProvider><MemoryRouter initialEntries={[`/patients/${id}`]}><App /></MemoryRouter></LangProvider>
    </SessionProvider>,
  );
  return { server, id: id! };
}

const sheet = () => within(screen.getByRole('dialog', { name: 'Log visit' }));
const open = async () => userEvent.click(await screen.findByRole('button', { name: 'Log visit' }));
const save = () => userEvent.click(sheet().getByRole('button', { name: 'Save visit' }));

describe('logging a visit', () => {
  beforeEach(() => window.localStorage.clear());

  it('shows the patient as in the design: displayId · bed · description', async () => {
    setup();
    expect(await screen.findByText((_, el) => el?.tagName === 'SPAN' && el.textContent === 'Patient 7 · Bed 12 · Hip replacement')).toBeInTheDocument();
  });

  it('asks for the staff number the first time and explains what is missing', async () => {
    const { server } = setup();
    await open();
    await save();
    expect(sheet().getByRole('alert')).toHaveTextContent('Enter your staff number');
    expect(sheet().getByRole('alert')).toHaveTextContent('Choose whether medication was given.');
    await userEvent.click(sheet().getByRole('button', { name: 'Yes' }));
    await save();
    expect(sheet().getByRole('alert')).toHaveTextContent('Choose the medication.');
    expect(server.visits).toHaveLength(0);
  });

  it('medication with pain and a note: saved, shown as New in the timeline, staff number remembered', async () => {
    const { server } = setup();
    await open();
    await userEvent.type(sheet().getByLabelText('Your staff number'), '108');
    await userEvent.click(sheet().getByRole('button', { name: 'Yes' }));
    await userEvent.click(sheet().getByRole('button', { name: 'Morphine' }));
    // The usual dose is filled in.
    expect(sheet().getByLabelText('How much?')).toHaveValue('2.5');
    expect(sheet().getByRole('button', { name: 'mg' })).toHaveAttribute('aria-pressed', 'true');
    expect(sheet().getByRole('button', { name: 'IV' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(sheet().getByRole('button', { name: 'Pain 6' }));
    await userEvent.type(sheet().getByLabelText('Notes (optional)'), 'Resting');
    await save();

    expect(await screen.findByRole('status')).toHaveTextContent('Visit saved');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(server.visits).toEqual([{ id: expect.any(String), by: '108', medication: { drug: 'M', amount: 2.5, unit: 'mg', route: 'iv' }, pain: 6, note: 'Resting' }]);
    const timeline = within(screen.getByRole('region', { name: 'Timeline' }));
    expect(await timeline.findByText(/Morphine 2.5 mg · IV/)).toHaveTextContent('New');
    expect(timeline.getByText(/RN 108 · .* · Resting/)).toBeInTheDocument();
    expect(timeline.getByText(/Pain 6 · Moderate/)).toHaveTextContent('New');
    expect(timeline.getByText(/Reported at visit · RN 108/)).toBeInTheDocument();

    // Next time the sheet knows who you are.
    await open();
    expect(sheet().queryByLabelText('Your staff number')).not.toBeInTheDocument();
    expect(sheet().getByText(/RN 108 \(you\)/)).toBeInTheDocument();
    // Tapping it lets you change the number.
    await userEvent.click(sheet().getByRole('button', { name: 'RN 108 (you). Change' }));
    expect(sheet().getByLabelText('Your staff number')).toHaveValue('108');
  });

  it('a visit without medication appears in the timeline with its note', async () => {
    const { server } = setup({ staffNumber: '214' });
    await open();
    await userEvent.click(sheet().getByRole('button', { name: 'No' }));
    await userEvent.type(sheet().getByLabelText('Notes (optional)'), 'Repositioned patient');
    await save();
    expect(await screen.findByText('Visit · no medication')).toBeInTheDocument();
    expect(screen.getByText('RN 214 · Repositioned patient')).toBeInTheDocument();
    expect(server.visits[0]).toEqual({ id: expect.any(String), by: '214', note: 'Repositioned patient' });
  });

  it('other medication needs a name, an amount and a route', async () => {
    const { server } = setup({ staffNumber: '214' });
    await open();
    await userEvent.click(sheet().getByRole('button', { name: 'Yes' }));
    await userEvent.click(sheet().getByRole('button', { name: 'Other' }));
    await save();
    const alert = sheet().getByRole('alert');
    expect(alert).toHaveTextContent('Enter the medication name.');
    expect(alert).toHaveTextContent('Enter the amount given.');
    expect(alert).toHaveTextContent('Choose the route.');
    await userEvent.type(sheet().getByLabelText('Medication name'), 'Oxycodone');
    await userEvent.type(sheet().getByLabelText('How much?'), '5');
    await userEvent.click(sheet().getByRole('button', { name: 'oral' }));
    await save();
    expect(await screen.findByText(/Oxycodone 5 mg · oral/)).toBeInTheDocument();
    expect(server.visits[0]?.medication).toEqual({ drug: 'O', name: 'Oxycodone', amount: 5, unit: 'mg', route: 'oral' });
  });

  it('a failed save keeps the form; saving again sends the same visit (never stored twice)', async () => {
    const { server } = setup({ staffNumber: '214' });
    await open();
    await userEvent.click(sheet().getByRole('button', { name: 'No' }));
    server.state.offline = true;
    await save();
    expect(await sheet().findByRole('alert')).toHaveTextContent('Could not save the visit.');
    server.state.offline = false;
    await save();
    expect(await screen.findByRole('status')).toHaveTextContent('Visit saved');
    expect(server.visits).toHaveLength(1);
  });

  it('Escape closes the sheet without saving', async () => {
    const { server } = setup({ staffNumber: '214' });
    await open();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(server.visits).toHaveLength(0);
  });
});
