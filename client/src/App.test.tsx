import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Layout } from './components/Layout';

describe('URBAN SENTINEL Frontend', () => {
  it('renders workspace directly without login gate', () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <ThemeProvider>
          <AuthProvider>
            <MemoryRouter>
              <Layout
                selectedDistrict="Hyderabad"
                setSelectedDistrict={() => {}}
                dateWindow={30}
                setDateWindow={() => {}}
              />
            </MemoryRouter>
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    );

    expect(screen.getByText('URBAN SENTINEL')).toBeTruthy();
    expect(screen.getByText(/Telangana Grid/i)).toBeTruthy();
    expect(screen.queryByText(/SYNTHETIC DEMONSTRATION DATA/i)).toBeNull();
    expect(screen.queryByText(/Sign Out/i)).toBeNull();
  });
});
