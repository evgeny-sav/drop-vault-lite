import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../../../test-utils/renderWithProviders';
import { initialAuthState } from '../../authSlice';
import { LoginForm } from './LoginForm';

const anonymous = { auth: { ...initialAuthState, status: 'anonymous' as const } };

describe('LoginForm', () => {
  afterEach(() => vi.restoreAllMocks());

  it('keeps the button disabled until both fields are filled', async () => {
    renderWithProviders(<LoginForm />, { preloadedState: anonymous });
    const button = screen.getByRole('button', { name: 'Log in' });
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/username/i), 'alice');
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/password/i), 'alice123');
    expect(button).toBeEnabled();
  });

  it('logs in through the saga and stores the player', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ id: '1', username: 'alice', displayName: 'Alice' }), {
        status: 200,
      }),
    );
    const { store } = renderWithProviders(<LoginForm />, { preloadedState: anonymous });
    await userEvent.type(screen.getByLabelText(/username/i), ' alice ');
    await userEvent.type(screen.getByLabelText(/password/i), 'alice123');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    await vi.waitFor(() => expect(store.getState().auth.status).toBe('authenticated'));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/v1/auth/login');
    expect(JSON.parse(init!.body as string)).toEqual({ username: 'alice', password: 'alice123' });
  });

  it('shows the error from a failed login', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({ status: 401, code: 'INVALID_CREDENTIALS', title: 'Unauthorized' }),
        {
          status: 401,
        },
      ),
    );
    renderWithProviders(<LoginForm />, { preloadedState: anonymous });
    await userEvent.type(screen.getByLabelText(/username/i), 'alice');
    await userEvent.type(screen.getByLabelText(/password/i), 'nope');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Wrong username or password.')).toBeInTheDocument();
  });
});
