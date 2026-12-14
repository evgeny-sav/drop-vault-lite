import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { authActions } from '../features/auth/authSlice';
import { makeStore } from '../store';
import { App } from './App';

const store = makeStore();
store.dispatch(authActions.sessionCheckRequested()); // who is logged in? (GET /me)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App store={store} />
  </StrictMode>,
);
