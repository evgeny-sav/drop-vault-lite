import type { PayloadAction } from '@reduxjs/toolkit';
import type { Order, PurchasePage } from '@dropvault/shared';
import { all, call, delay, put, race, select, take, takeLatest } from 'redux-saga/effects';
import { ApiError } from '../../services/http';
import type { RootState } from '../../store';
import { realtimeActions } from '../realtime/realtimeSlice';
import { fetchOrder, fetchPurchases } from './ordersApi';
import { ordersActions } from './ordersSlice';

const POLL_MS = 3_000;

/**
 * Order page: read the status from the api, then re-read on every order.updated hint for this order,
 * with a slow poll as a fallback while it is PENDING (a hint can be missed). Never trusts the redirect (invariant 5).
 */
export function* watchOrder(action: PayloadAction<string>) {
  const orderId = action.payload;
  while (true) {
    try {
      const order: Order = yield call(fetchOrder, orderId);
      yield put(ordersActions.orderLoaded(order));
      if (order.status !== 'PENDING' && order.status !== 'REFUND_PENDING') return;
    } catch (err) {
      const msg =
        err instanceof ApiError && err.status === 404
          ? 'Order not found.'
          : 'Could not load the order.';
      yield put(ordersActions.orderFailed(msg));
      return;
    }
    const { stop } = yield race({
      hint: take(
        (a: { type: string; payload?: { orderId?: string } }) =>
          a.type === realtimeActions.orderUpdated.type && a.payload?.orderId === orderId,
      ),
      poll: delay(POLL_MS),
      stop: take(ordersActions.orderWatchStopped.type),
    });
    if (stop) return;
  }
}

function* loadPurchases(append: boolean) {
  const cursor: string | null = append ? yield select((s: RootState) => s.orders.nextCursor) : null;
  if (append && !cursor) return;
  try {
    const page: PurchasePage = yield call(fetchPurchases, cursor);
    yield put(ordersActions.purchasesLoaded({ page, append }));
  } catch (err) {
    yield put(
      ordersActions.purchasesFailed(
        err instanceof Error ? err.message : 'Could not load purchases.',
      ),
    );
  }
}

export function* ordersSaga() {
  yield all([
    takeLatest(ordersActions.orderWatchStarted.type, watchOrder),
    takeLatest(ordersActions.purchasesRequested.type, function* () {
      yield call(loadPurchases, false);
    }),
    takeLatest(ordersActions.morePurchasesRequested.type, function* () {
      yield call(loadPurchases, true);
    }),
    // A purchase changed status while the list is open: refresh it.
    takeLatest(realtimeActions.orderUpdated.type, function* () {
      const status: string = yield select((s: RootState) => s.orders.purchasesStatus);
      if (status === 'loaded') yield call(loadPurchases, false);
    }),
  ]);
}
