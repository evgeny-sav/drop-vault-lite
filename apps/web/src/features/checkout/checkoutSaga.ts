import type { PayloadAction } from '@reduxjs/toolkit';
import type { Checkout, Reservation } from '@dropvault/shared';
import { all, call, put, takeEvery, takeLatest } from 'redux-saga/effects';
import { ApiError } from '../../services/http';
import { catalogActions } from '../catalog/catalogSlice';
import { realtimeActions } from '../realtime/realtimeSlice';
import { createOrder, createReservation, goToPayPage } from './checkoutApi';
import { checkoutActions } from './checkoutSlice';

const friendly: Partial<Record<string, string>> = {
  UNAUTHENTICATED: 'Log in to reserve.',
  NOT_OPEN: 'This drop is not open yet.',
  SOLD_OUT: 'Not enough units left for that quantity.',
  ACTIVE_RESERVATION_EXISTS:
    'You already hold units of this drop. Finish or let that hold expire first.',
  RESERVATION_NOT_ACTIVE: 'Your hold has expired. The units went back to stock.',
  ALREADY_CHECKED_OUT: 'This hold is already checked out.',
};

export const errorMessage = (err: unknown) =>
  err instanceof ApiError
    ? (friendly[err.code] ?? err.message)
    : 'Something went wrong. Please try again.';

export function* reserveFlow(
  action: PayloadAction<{ offerId: string; quantity: number; idempotencyKey: string }>,
) {
  const { offerId, quantity, idempotencyKey } = action.payload;
  try {
    const reservation: Reservation = yield call(
      createReservation,
      offerId,
      quantity,
      idempotencyKey,
    );
    yield put(checkoutActions.reserved(reservation));
  } catch (err) {
    yield put(checkoutActions.reserveFailed(errorMessage(err)));
  }
  yield put(catalogActions.offerRequested(offerId)); // fresh stock from REST
}

export function* checkoutFlow(
  action: PayloadAction<{ reservationId: string; idempotencyKey: string }>,
) {
  try {
    const result: Checkout = yield call(
      createOrder,
      action.payload.reservationId,
      action.payload.idempotencyKey,
    );
    // Paid only when the PSP's webhook lands (invariant 5); the order page shows what the api says.
    yield call(goToPayPage, result.payUrl);
  } catch (err) {
    yield put(checkoutActions.checkoutFailed(errorMessage(err)));
  }
}

export function* checkoutSaga() {
  yield all([
    takeLatest(checkoutActions.reserveRequested.type, reserveFlow),
    takeLatest(checkoutActions.checkoutRequested.type, checkoutFlow),
    takeEvery(
      realtimeActions.reservationUpdated.type,
      function* (a: ReturnType<typeof realtimeActions.reservationUpdated>) {
        yield put(checkoutActions.reservationStatusChanged(a.payload));
      },
    ),
  ]);
}
