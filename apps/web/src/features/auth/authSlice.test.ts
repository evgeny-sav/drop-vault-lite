import { authActions, authReducer, initialAuthState } from './authSlice';

const alice = { id: '1', username: 'alice', displayName: 'Alice' };

describe('authSlice', () => {
  it('starts unknown until the session check answers', () => {
    expect(authReducer(undefined, { type: '@@init' })).toEqual(initialAuthState);
    expect(initialAuthState.status).toBe('unknown');
  });

  it('resolves the session to authenticated or anonymous', () => {
    expect(authReducer(initialAuthState, authActions.sessionResolved(alice))).toMatchObject({
      status: 'authenticated',
      player: alice,
    });
    expect(authReducer(initialAuthState, authActions.sessionResolved(null)).status).toBe(
      'anonymous',
    );
  });

  it('tracks a login attempt: pending, then success or an error', () => {
    const pending = authReducer(
      { ...initialAuthState, status: 'anonymous', loginError: 'old' },
      authActions.loginRequested({ username: 'alice', password: 'x' }),
    );
    expect(pending).toMatchObject({ loginPending: true, loginError: null });
    expect(authReducer(pending, authActions.loginSucceeded(alice))).toMatchObject({
      status: 'authenticated',
      loginPending: false,
      player: alice,
    });
    expect(authReducer(pending, authActions.loginFailed('Wrong'))).toMatchObject({
      status: 'anonymous',
      loginPending: false,
      loginError: 'Wrong',
    });
  });

  it('forgets the player on logout', () => {
    const state = authReducer(initialAuthState, authActions.sessionResolved(alice));
    expect(authReducer(state, authActions.loggedOut())).toMatchObject({
      status: 'anonymous',
      player: null,
    });
  });
});
