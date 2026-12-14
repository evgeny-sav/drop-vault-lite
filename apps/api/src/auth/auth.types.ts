import type { Player } from '@dropvault/shared';
import type { Request } from 'express';

export const SESSION_COOKIE = 'dv_session';

/** The logged-in player, resolved from the session cookie by SessionGuard. */
export interface AuthPlayer {
  id: string;
  username: string;
  displayName: string;
}

export interface AuthenticatedRequest extends Request {
  player?: AuthPlayer;
}

export function toPlayerDto(player: AuthPlayer): Player {
  return { id: player.id, username: player.username, displayName: player.displayName };
}
