import type { PayloadAction } from '@reduxjs/toolkit';
import type { LoginRequest, Player } from '@dropvault/shared';
import { all, call, put, takeLatest } from 'redux-saga/effects';
import { ApiError } from '../../services/http';
import { fetchMe, login, logout } from './authApi';
import { authActions } from './authSlice';

export function* checkSession() {
  try {
    const player: Player | null = yield call(fetchMe);
    yield put(authActions.sessionResolved(player));
  } catch {
    // Server unreachable: treat as logged out; protected pages send the player to the login page.
    yield put(authActions.sessionResolved(null));
  }
}

export function* loginFlow(action: PayloadAction<LoginRequest>) {
  try {
    const player: Player = yield call(login, action.payload);
    yield put(authActions.loginSucceeded(player));
  } catch (err) {
    const message =
      err instanceof ApiError && err.status === 401
        ? 'Wrong username or password.'
        : err instanceof ApiError && err.code === 'NETWORK_ERROR'
          ? err.message
          : 'Login failed. Please try again.';
    yield put(authActions.loginFailed(message));
  }
}

export function* logoutFlow() {
  try {
    yield call(logout);
  } catch {
    // Already logged out on the server (401) or unreachable: the local session ends either way.
  }
  yield put(authActions.loggedOut());
}

export function* authSaga() {
  yield all([
    takeLatest(authActions.sessionCheckRequested.type, checkSession),
    takeLatest(authActions.loginRequested.type, loginFlow),
    takeLatest(authActions.logoutRequested.type, logoutFlow),
  ]);
}
