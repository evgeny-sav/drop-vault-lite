import { expectSaga } from 'redux-saga-test-plan';
import * as matchers from 'redux-saga-test-plan/matchers';
import { throwError } from 'redux-saga-test-plan/providers';
import { ApiError } from '../../services/http';
import { fetchMe, login, logout } from './authApi';
import { checkSession, loginFlow, logoutFlow } from './authSaga';
import { authActions } from './authSlice';

const alice = { id: '1', username: 'alice', displayName: 'Alice' };
const credentials = { username: 'alice', password: 'alice123' };

describe('authSaga', () => {
  it('start-up check: a valid session resolves to the player', () =>
    expectSaga(checkSession)
      .provide([[matchers.call.fn(fetchMe), alice]])
      .put(authActions.sessionResolved(alice))
      .run());

  it('start-up check: no session, or the server is down, resolves to anonymous', async () => {
    await expectSaga(checkSession)
      .provide([[matchers.call.fn(fetchMe), null]])
      .put(authActions.sessionResolved(null))
      .run();
    await expectSaga(checkSession)
      .provide([[matchers.call.fn(fetchMe), throwError(new ApiError(0, 'NETWORK_ERROR', 'down'))]])
      .put(authActions.sessionResolved(null))
      .run();
  });

  it('login: success stores the player', () =>
    expectSaga(loginFlow, authActions.loginRequested(credentials))
      .provide([[matchers.call(login, credentials), alice]])
      .put(authActions.loginSucceeded(alice))
      .run());

  it('login: 401 shows a wrong-credentials message', () =>
    expectSaga(loginFlow, authActions.loginRequested(credentials))
      .provide([
        [matchers.call.fn(login), throwError(new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid'))],
      ])
      .put(authActions.loginFailed('Wrong username or password.'))
      .run());

  it('login: any other failure shows a retry message', () =>
    expectSaga(loginFlow, authActions.loginRequested(credentials))
      .provide([[matchers.call.fn(login), throwError(new ApiError(500, 'UNKNOWN', 'boom'))]])
      .put(authActions.loginFailed('Login failed. Please try again.'))
      .run());

  it('logout: ends the local session even if the server call fails', async () => {
    await expectSaga(logoutFlow)
      .provide([[matchers.call.fn(logout), undefined]])
      .put(authActions.loggedOut())
      .run();
    await expectSaga(logoutFlow)
      .provide([[matchers.call.fn(logout), throwError(new ApiError(401, 'UNAUTHENTICATED', 'x'))]])
      .put(authActions.loggedOut())
      .run();
  });
});
