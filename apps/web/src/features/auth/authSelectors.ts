import type { RootState } from '../../store';

export const selectAuth = (state: RootState) => state.auth;
export const selectAuthStatus = (state: RootState) => state.auth.status;
export const selectPlayer = (state: RootState) => state.auth.player;
