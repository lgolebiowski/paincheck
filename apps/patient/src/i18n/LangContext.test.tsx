import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LangToggle } from '@paincheck/shared/components/LangToggle';
import { syncPushLanguage } from '../push/subscription';
import { LangProvider, useLang } from './LangContext';

vi.mock('../push/subscription', () => ({ syncPushLanguage: vi.fn(async () => {}) }));

function Title() {
  const { t } = useLang();
  return <h1>{t.pick.title} · {t.labels[0]}</h1>;
}

describe('patient LangProvider', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.mocked(syncPushLanguage).mockClear();
  });

  it('gives the app its own strings plus the shared core, in the chosen language', async () => {
    render(<LangProvider><LangToggle /><Title /></LangProvider>);
    expect(screen.getByRole('heading')).toHaveTextContent('How much pain are you in right now? · No pain');
    await userEvent.click(screen.getByRole('button', { name: 'PL' }));
    expect(screen.getByRole('heading')).toHaveTextContent('Jak bardzo Cię teraz boli? · Brak bólu');
  });

  it('updates the reminder language on the server when the patient switches language', async () => {
    render(<LangProvider><LangToggle /></LangProvider>);
    expect(syncPushLanguage).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'PL' }));
    expect(syncPushLanguage).toHaveBeenCalledWith('pl');
  });
});
