// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LangToggle } from '../components/LangToggle';
import { LangProvider, useLangState } from './LangContext';

function CurrentLang() {
  return <output>{useLangState().lang}</output>;
}

function setup(onChange?: (l: string) => void) {
  render(<LangProvider onChange={onChange}><LangToggle /><CurrentLang /></LangProvider>);
  return { current: () => screen.getByRole('status').textContent };
}

describe('LangProvider + LangToggle', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(cleanup);

  it('starts in English and labels the switch', () => {
    const { current } = setup();
    expect(current()).toBe('en');
    expect(screen.getByRole('group', { name: 'Language' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'EN' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('switching remembers the choice, sets <html lang> and tells the app', () => {
    const onChange = vi.fn();
    const { current } = setup(onChange);
    fireEvent.click(screen.getByRole('button', { name: 'PL' }));
    expect(current()).toBe('pl');
    expect(window.localStorage.getItem('painApp.lang')).toBe('pl');
    expect(document.documentElement.lang).toBe('pl');
    expect(onChange).toHaveBeenCalledWith('pl');
    expect(screen.getByRole('group', { name: 'Język' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'PL' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('starts in the saved language', () => {
    window.localStorage.setItem('painApp.lang', 'pl');
    expect(setup().current()).toBe('pl');
  });

  it('follows a change made in another tab, without calling onChange', () => {
    const onChange = vi.fn();
    const { current } = setup(onChange);
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'painApp.lang', newValue: 'pl' }));
    });
    expect(current()).toBe('pl');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('ignores unknown stored values', () => {
    window.localStorage.setItem('painApp.lang', 'de');
    expect(setup().current()).toBe('en');
  });
});
