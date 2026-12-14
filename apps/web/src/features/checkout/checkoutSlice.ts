import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Reservation, ReservationStatus } from '@dropvault/shared';

export interface CheckoutState {
  reservation: Reservation | null;
  reservePending: boolean;
  checkoutPending: boolean;
  error: string | null;
}

export const initialCheckoutState: CheckoutState = {
  reservation: null,
  reservePending: false,
  checkoutPending: false,
  error: null,
};

const checkoutSlice = createSlice({
  name: 'checkout',
  initialState: initialCheckoutState,
  reducers: {
    reset: () => initialCheckoutState,
    reserveRequested(
      state,
      _a: PayloadAction<{ offerId: string; quantity: number; idempotencyKey: string }>,
    ) {
      state.reservePending = true;
      state.error = null;
    },
    reserved(state, action: PayloadAction<Reservation>) {
      state.reservePending = false;
      state.reservation = action.payload;
    },
    reserveFailed(state, action: PayloadAction<string>) {
      state.reservePending = false;
      state.error = action.payload;
    },
    reservationStatusChanged(
      state,
      action: PayloadAction<{ reservationId: string; status: ReservationStatus }>,
    ) {
      if (state.reservation?.id === action.payload.reservationId)
        state.reservation.status = action.payload.status;
    },
    checkoutRequested(state, _a: PayloadAction<{ reservationId: string; idempotencyKey: string }>) {
      state.checkoutPending = true;
      state.error = null;
    },
    checkoutFailed(state, action: PayloadAction<string>) {
      state.checkoutPending = false;
      state.error = action.payload;
    },
  },
});

export const checkoutActions = checkoutSlice.actions;
export const checkoutReducer = checkoutSlice.reducer;
