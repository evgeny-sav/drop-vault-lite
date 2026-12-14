import { combineReducers } from '@reduxjs/toolkit';
import { authReducer } from '../features/auth/authSlice';

/** Only combines the features' reducers; each feature owns its slice (ADR-0016). */
export const rootReducer = combineReducers({
  auth: authReducer,
});
