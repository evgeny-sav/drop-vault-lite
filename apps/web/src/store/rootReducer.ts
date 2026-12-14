import { combineReducers } from '@reduxjs/toolkit';
import { authReducer } from '../features/auth/authSlice';
import { catalogReducer } from '../features/catalog/catalogSlice';
import { checkoutReducer } from '../features/checkout/checkoutSlice';
import { ordersReducer } from '../features/orders/ordersSlice';
import { realtimeReducer } from '../features/realtime/realtimeSlice';

/** Only combines the features' reducers; each feature owns its slice (ADR-0016). */
export const rootReducer = combineReducers({
  auth: authReducer,
  catalog: catalogReducer,
  checkout: checkoutReducer,
  orders: ordersReducer,
  realtime: realtimeReducer,
});
