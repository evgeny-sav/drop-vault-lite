import { screen } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { initialAuthState, type AuthStatus } from '../features/auth/authSlice';
import { renderWithProviders } from '../test-utils/renderWithProviders';
import { ProtectedRoute } from './ProtectedRoute';

function LoginProbe() {
  const location = useLocation();
  return <div>login page {location.search}</div>;
}

function renderAt(status: AuthStatus) {
  return renderWithProviders(
    <Routes>
      <Route path="/login" element={<LoginProbe />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/purchases" element={<div>secret purchases</div>} />
      </Route>
    </Routes>,
    {
      route: '/purchases?page=2',
      preloadedState: {
        auth: {
          ...initialAuthState,
          status,
          player: status === 'authenticated' ? { id: '1', username: 'a', displayName: 'A' } : null,
        },
      },
    },
  );
}

describe('ProtectedRoute', () => {
  it('waits while the session check is pending', () => {
    renderAt('unknown');
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(screen.queryByText('secret purchases')).not.toBeInTheDocument();
  });

  it('sends an anonymous visitor to login, remembering where they were going', () => {
    renderAt('anonymous');
    expect(
      screen.getByText(`login page ?next=${encodeURIComponent('/purchases?page=2')}`),
    ).toBeInTheDocument();
    expect(screen.queryByText('secret purchases')).not.toBeInTheDocument();
  });

  it('shows the page to a logged-in player', () => {
    renderAt('authenticated');
    expect(screen.getByText('secret purchases')).toBeInTheDocument();
  });
});
