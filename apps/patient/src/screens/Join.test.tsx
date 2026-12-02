import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { LangProvider } from '../i18n/LangContext';

vi.mock('../push/subscription', () => ({ syncPushLanguage: vi.fn(async () => {}) }));

const ID = '11111111-1111-4111-8111-111111111111';

function setup(path: string, join: (code: string) => Promise<string | null> = async () => ID) {
  const onLinked = vi.fn();
  const joinSpy = vi.fn(join);
  render(<LangProvider><MemoryRouter initialEntries={[path]}><App linked={false} join={joinSpy} onLinked={onLinked} /></MemoryRouter></LangProvider>);
  return { onLinked, join: joinSpy };
}
const connect = () => userEvent.click(screen.getByRole('button', { name: 'Connect' }));

describe('joining with an invite code', () => {
  beforeEach(() => window.localStorage.clear());

  it('an unlinked phone sees the join screen on any path', () => {
    setup('/history');
    expect(screen.getByRole('heading', { name: 'Connect your phone' })).toBeInTheDocument();
  });

  it('a QR link fills in the code; one tap links the phone', async () => {
    const { join, onLinked } = setup('/join#ABCDEFGHJK');
    expect(screen.getByLabelText('Code')).toHaveValue('ABCDE-FGHJK');
    expect(join).not.toHaveBeenCalled(); // nothing is used up without the tap
    await connect();
    expect(join).toHaveBeenCalledWith('ABCDEFGHJK');
    expect(onLinked).toHaveBeenCalledWith(ID);
  });

  it('accepts a typed code in any case, with or without the dash', async () => {
    const { join } = setup('/');
    await userEvent.type(screen.getByLabelText('Code'), 'abcde fghjk');
    await connect();
    expect(join).toHaveBeenCalledWith('ABCDEFGHJK');
  });

  it('checks the code before sending it', async () => {
    const { join } = setup('/');
    await userEvent.type(screen.getByLabelText('Code'), 'ABC');
    await connect();
    expect(screen.getByRole('alert')).toHaveTextContent('Enter the 10-character code');
    expect(join).not.toHaveBeenCalled();
  });

  it('explains a used or expired code, and a connection problem', async () => {
    const { onLinked } = setup('/join#ABCDEFGHJK', async () => null);
    await connect();
    expect(await screen.findByRole('alert')).toHaveTextContent('That code did not work');
    expect(onLinked).not.toHaveBeenCalled();
  });

  it('explains a connection problem', async () => {
    setup('/join#ABCDEFGHJK', async () => { throw new TypeError('Failed to fetch'); });
    await connect();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not connect');
  });
});
