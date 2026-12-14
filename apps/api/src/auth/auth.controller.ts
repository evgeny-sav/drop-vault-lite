import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Player } from '@dropvault/shared';
import type { Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { AuthService } from './auth.service.js';
import {
  type AuthPlayer,
  type AuthenticatedRequest,
  SESSION_COOKIE,
  toPlayerDto,
} from './auth.types.js';
import { LoginRequestDto } from './dto/login-request.dto.js';
import { CurrentPlayer, SessionGuard } from './session.guard.js';

@Controller()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Post('auth/login')
  @HttpCode(200)
  async login(
    @Body() body: LoginRequestDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<Player> {
    const player = await this.auth.verifyCredentials(body.username, body.password);
    const { token, expiresAt } = await this.auth.createSession(player.id);
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.cookieSecure,
      path: '/',
      expires: expiresAt,
    });
    return toPlayerDto(player);
  }

  @Post('auth/logout')
  @HttpCode(204)
  @UseGuards(SessionGuard)
  async logout(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.deleteSession((req.cookies as Record<string, string>)[SESSION_COOKIE]);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@CurrentPlayer() player: AuthPlayer): Player {
    return toPlayerDto(player);
  }
}
