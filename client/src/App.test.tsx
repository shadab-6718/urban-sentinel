import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LoginPage } from './pages/LoginPage';

describe('URBAN SENTINEL Frontend', () => {
  it('renders login page with Telangana demo disclaimer and quick role switcher', () => {
    render(
      <ThemeProvider>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </ThemeProvider>
    );

    expect(screen.getByText('URBAN SENTINEL')).toBeTruthy();
    expect(screen.getByText(/DEMO ENVIRONMENT/i)).toBeTruthy();
    const superAdminBtn = screen.getByRole('button', { name: 'Super Admin' });
    fireEvent.click(superAdminBtn);
    const emailInput = document.querySelector('input[type="email"]') as HTMLInputElement;
    expect(emailInput.value).toBe('admin@urbansentinel.ts.demo');
  });
});
