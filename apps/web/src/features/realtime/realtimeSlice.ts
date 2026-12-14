import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { OrderStatus, ReservationStatus, StockLevels } from '@dropvault/shared';

/** Socket.IO events (docs/api/asyncapi.yaml). Hints only: REST stays the source of truth. */
const realtimeSlice = createSlice({
  name: 'realtime',
  initialState: { connected: false },
  reducers: {
    connected(state) {
      state.connected = true;
    },
    disconnected(state) {
      state.connected = false;
    },
    offerStock: (
      _s,
      _a: PayloadAction<{ offerId: string; stockLevels: StockLevels; at: string }>,
    ) => undefined,
    offerOpened: (_s, _a: PayloadAction<{ offerId: string; opensAt: string }>) => undefined,
    reservationUpdated: (
      _s,
      _a: PayloadAction<{
        reservationId: string;
        offerId: string;
        status: ReservationStatus;
        at: string;
      }>,
    ) => undefined,
    orderUpdated: (_s, _a: PayloadAction<{ orderId: string; status: OrderStatus; at: string }>) =>
      undefined,
  },
});

export const realtimeActions = realtimeSlice.actions;
export const realtimeReducer = realtimeSlice.reducer;
