import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { LoginRequest, Player } from '@dropvault/shared';

/** `unknown` until the start-up GET /me answers; routes wait for it before deciding to redirect. */
export type AuthStatus = 'unknown' | 'anonymous' | 'authenticated';

export interface AuthState {
  status: AuthStatus;
  player: Player | null;
  loginPending: boolean;
  loginError: string | null;
}

export const initialAuthState: AuthState = {
  status: 'unknown',
  player: null,
  loginPending: false,
  loginError: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState: initialAuthState,
  reducers: {
    sessionCheckRequested: () => undefined,
    sessionResolved(state, action: PayloadAction<Player | null>) {
      state.player = action.payload;
      state.status = action.payload ? 'authenticated' : 'anonymous';
    },
    loginRequested(state, _action: PayloadAction<LoginRequest>) {
      state.loginPending = true;
      state.loginError = null;
    },
    loginSucceeded(state, action: PayloadAction<Player>) {
      state.loginPending = false;
      state.player = action.payload;
      state.status = 'authenticated';
    },
    loginFailed(state, action: PayloadAction<string>) {
      state.loginPending = false;
      state.loginError = action.payload;
    },
    logoutRequested: () => undefined,
    /** Logged out, or the server answered 401: the session is gone either way. */
    loggedOut(state) {
      state.player = null;
      state.status = 'anonymous';
    },
  },
});

export const authActions = authSlice.actions;
export const authReducer = authSlice.reducer;
