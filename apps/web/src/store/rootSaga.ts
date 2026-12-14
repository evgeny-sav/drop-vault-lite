import { all, fork } from 'redux-saga/effects';
import { authSaga } from '../features/auth/authSaga';
import { catalogSaga } from '../features/catalog/catalogSaga';
import { checkoutSaga } from '../features/checkout/checkoutSaga';
import { ordersSaga } from '../features/orders/ordersSaga';
import { realtimeSaga } from '../features/realtime/realtimeSaga';

/** Only starts the features' sagas; each feature owns its side effects (ADR-0016). */
export function* rootSaga(options: { realtime?: boolean } = {}) {
  yield all([
    fork(authSaga),
    fork(catalogSaga),
    fork(checkoutSaga),
    fork(ordersSaga),
    ...(options.realtime === false ? [] : [fork(realtimeSaga)]),
  ]);
}
