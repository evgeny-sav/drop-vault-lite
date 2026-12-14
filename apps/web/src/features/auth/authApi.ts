import type { LoginRequest, Player } from '@dropvault/shared';
import { ApiError, apiRequest } from '../../services/http';

/** The logged-in player, or null when there is no valid session. */
export async function fetchMe(): Promise<Player | null> {
  try {
    return await apiRequest<Player>('/me');
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return null;
    throw err;
  }
}

export const login = (credentials: LoginRequest) =>
  apiRequest<Player>('/auth/login', { method: 'POST', body: credentials });

export const logout = () => apiRequest<void>('/auth/logout', { method: 'POST' });
