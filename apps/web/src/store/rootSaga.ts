import { all, fork } from 'redux-saga/effects';
import { authSaga } from '../features/auth/authSaga';

/** Only starts the features' sagas; each feature owns its side effects (ADR-0016). */
export function* rootSaga() {
  yield all([fork(authSaga)]);
}
