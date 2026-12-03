import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LoginPage } from './pages/LoginPage';

function renderLoginPage() {
  localStorage.removeItem('urban_sentinel_token');
  render(
    <ThemeProvider>
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    </ThemeProvider>
  );
}

describe('URBAN SENTINEL Frontend', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('defaults to the personnel login without demo credentials or synthetic-data messaging', () => {
    vi.stubEnv('VITE_DEMO_MODE', 'false');
    renderLoginPage();

    expect(screen.getByText('URBAN SENTINEL')).toBeTruthy();
    expect(screen.getByText('Authorized personnel only')).toBeTruthy();
    expect(screen.queryByText(/DEMO ENVIRONMENT/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Super Admin' })).toBeNull();
    expect((document.querySelector('input[type="email"]') as HTMLInputElement).value).toBe('');
    expect((document.querySelector('input[type="password"]') as HTMLInputElement).value).toBe('');
  });

  it('shows demo role shortcuts only when demo mode is explicitly enabled', () => {
    vi.stubEnv('VITE_DEMO_MODE', 'true');
    renderLoginPage();

    expect(screen.getByText(/DEMO ENVIRONMENT/i)).toBeTruthy();
    const superAdminBtn = screen.getByRole('button', { name: 'Super Admin' });
    fireEvent.click(superAdminBtn);
    const emailInput = document.querySelector('input[type="email"]') as HTMLInputElement;
    expect(emailInput.value).not.toBe('');
  });
});
