import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeProvider, useTheme } from './ThemeContext';

function ThemeProbe() {
  const { theme, setTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <button type="button" onClick={() => setTheme('light')}>Use light theme</button>
    </div>
  );
}

describe('ThemeProvider browser storage', () => {
  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('loads and persists the selected theme when browser storage is available', () => {
    window.localStorage.setItem('urban_sentinel_theme', 'system');
    render(<ThemeProvider><ThemeProbe /></ThemeProvider>);

    expect(screen.getByTestId('theme').textContent).toBe('system');
    fireEvent.click(screen.getByRole('button', { name: 'Use light theme' }));

    expect(screen.getByTestId('theme').textContent).toBe('light');
    expect(window.localStorage.getItem('urban_sentinel_theme')).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });

  it('keeps the theme usable when browser storage is blocked', () => {
    const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Storage is blocked for this origin.', 'SecurityError');
      },
    });

    try {
      render(<ThemeProvider><ThemeProbe /></ThemeProvider>);
      expect(screen.getByTestId('theme').textContent).toBe('dark');
      fireEvent.click(screen.getByRole('button', { name: 'Use light theme' }));
      expect(screen.getByTestId('theme').textContent).toBe('light');
    } finally {
      if (descriptor) Object.defineProperty(window, 'localStorage', descriptor);
      else Reflect.deleteProperty(window, 'localStorage');
    }
  });
});
