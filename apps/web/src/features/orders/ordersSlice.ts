import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { Order, Purchase, PurchasePage } from '@dropvault/shared';

export interface OrdersState {
  order: Order | null;
  orderError: string | null;
  purchases: Purchase[];
  nextCursor: string | null;
  purchasesStatus: 'idle' | 'loading' | 'loaded' | 'failed';
  error: string | null;
}

export const initialOrdersState: OrdersState = {
  order: null,
  orderError: null,
  purchases: [],
  nextCursor: null,
  purchasesStatus: 'idle',
  error: null,
};

const ordersSlice = createSlice({
  name: 'orders',
  initialState: initialOrdersState,
  reducers: {
    orderWatchStarted(state, _a: PayloadAction<string>) {
      state.order = null;
      state.orderError = null;
    },
    orderWatchStopped: () => undefined,
    orderLoaded(state, action: PayloadAction<Order>) {
      state.order = action.payload;
    },
    orderFailed(state, action: PayloadAction<string>) {
      state.orderError = action.payload;
    },
    purchasesRequested(state) {
      state.purchasesStatus = 'loading';
      state.error = null;
    },
    purchasesLoaded(state, action: PayloadAction<{ page: PurchasePage; append: boolean }>) {
      const { page, append } = action.payload;
      state.purchases = append ? [...state.purchases, ...page.items] : page.items;
      state.nextCursor = page.nextCursor;
      state.purchasesStatus = 'loaded';
    },
    purchasesFailed(state, action: PayloadAction<string>) {
      state.purchasesStatus = 'failed';
      state.error = action.payload;
    },
    morePurchasesRequested: () => undefined,
  },
});

export const ordersActions = ordersSlice.actions;
export const ordersReducer = ordersSlice.reducer;
