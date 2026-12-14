import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  createParamDecorator,
} from '@nestjs/common';
import { ProblemException } from '../common/problem.js';
import { AuthService } from './auth.service.js';
import { type AuthPlayer, type AuthenticatedRequest, SESSION_COOKIE } from './auth.types.js';

/** Requires a valid session cookie; attaches the player to the request. Every private endpoint uses it. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
    const player = await this.auth.resolveSession(token);
    if (!player) throw new ProblemException(401, 'UNAUTHENTICATED', 'Not logged in');
    req.player = player;
    return true;
  }
}

/** The player resolved by SessionGuard. Never take a player id from the client. */
export const CurrentPlayer = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthPlayer => {
    const player = ctx.switchToHttp().getRequest<AuthenticatedRequest>().player;
    if (!player) throw new ProblemException(401, 'UNAUTHENTICATED', 'Not logged in');
    return player;
  },
);
