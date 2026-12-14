import type { INestApplicationContext } from '@nestjs/common';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { IncomingMessage } from 'node:http';
import type { Server, ServerOptions } from 'socket.io';

/**
 * Socket.IO server with an Origin check. Browsers don't apply CORS to WebSockets, so without it any site could
 * open a socket that carries the player's cookie (cross-site WebSocket hijacking). A request with no Origin header
 * is a same-origin polling request or a non-browser client, which can't borrow a browser's cookie: allowed.
 */
export class RealtimeIoAdapter extends IoAdapter {
  constructor(
    app: INestApplicationContext,
    private readonly allowedOrigins: string[],
  ) {
    super(app);
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    return super.createIOServer(port, {
      ...options,
      cors: { origin: this.allowedOrigins, credentials: true },
      allowRequest: (req: IncomingMessage, callback) => {
        const origin = req.headers.origin;
        callback(null, origin === undefined || this.allowedOrigins.includes(origin));
      },
    } as ServerOptions) as Server;
  }
}
