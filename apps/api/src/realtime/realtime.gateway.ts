import { Logger, type OnModuleDestroy } from '@nestjs/common';
import {
  type OnGatewayConnection,
  type OnGatewayInit,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { AuthService } from '../auth/auth.service.js';
import { SESSION_COOKIE } from '../auth/auth.types.js';
import { Clock } from '../common/clock.js';
import { type DomainEvent, DomainEvents } from '../events/domain-events.js';

interface SocketSession {
  playerId: string;
  sessionId: string;
  expiresAt: Date;
}

export const playerRoom = (playerId: string) => `player:${playerId}`;

function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of header?.split(';') ?? []) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) {
      try {
        return decodeURIComponent(part.slice(eq + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/**
 * Pushes domain events to browsers (docs/api/asyncapi.yaml, ADR-0012). Events are hints sent after commit;
 * REST stays the source of truth. The server handles no incoming messages: every write goes through REST.
 */
@WebSocketGateway({ path: '/socket.io', serveClient: false })
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnModuleDestroy {
  @WebSocketServer() private server!: Server;
  private readonly logger = new Logger(RealtimeGateway.name);
  private readonly unsubscribe: (() => void)[] = [];

  constructor(
    private readonly events: DomainEvents,
    private readonly auth: AuthService,
    private readonly clock: Clock,
  ) {}

  afterInit(server: Server): void {
    // Runs before the connection is accepted, so the client's `connect` fires only once its room is known.
    server.use((socket, next) => {
      const token = readCookie(socket.handshake.headers.cookie, SESSION_COOKIE);
      this.auth
        .resolveSessionDetails(token)
        .then((session) => {
          if (session) {
            const data: SocketSession = {
              playerId: session.player.id,
              sessionId: session.sessionId,
              expiresAt: session.expiresAt,
            };
            socket.data = data;
          }
          next();
        })
        .catch((err: unknown) => {
          this.logger.error(`socket auth failed: ${String(err)}`);
          next(new Error('auth lookup failed'));
        });
    });
    this.unsubscribe.push(
      this.events.subscribe((event) => this.forward(event)),
      this.auth.onSessionEnded((sessionId) => this.closeSession(sessionId)),
    );
  }

  handleConnection(socket: Socket): void {
    const session = socket.data as SocketSession | undefined;
    if (session?.playerId) void socket.join(playerRoom(session.playerId)); // the room comes from the session only
  }

  onModuleDestroy(): void {
    for (const off of this.unsubscribe) off();
  }

  private forward(event: DomainEvent): void {
    switch (event.type) {
      case 'offer.stock':
        this.server.emit(event.type, {
          offerId: event.offerId,
          stockLevels: event.stockLevels,
          at: event.at.toISOString(),
        });
        return;
      case 'offer.opened':
        this.server.emit(event.type, {
          offerId: event.offerId,
          opensAt: event.opensAt.toISOString(),
        });
        return;
      case 'reservation.updated':
        this.toPlayer(event.playerId, event.type, {
          reservationId: event.reservationId,
          offerId: event.offerId,
          status: event.status,
          at: event.at.toISOString(),
        });
        return;
      case 'order.updated':
        this.toPlayer(event.playerId, event.type, {
          orderId: event.orderId,
          status: event.status,
          at: event.at.toISOString(),
        });
        return;
    }
  }

  /** Sends to the player's live sockets, dropping any whose session has expired since it connected. */
  private toPlayer(playerId: string, name: string, payload: object): void {
    const now = this.clock.now();
    for (const socket of this.socketsIn(playerRoom(playerId))) {
      const session = socket.data as SocketSession;
      if (session.expiresAt <= now) socket.disconnect(true);
      else socket.emit(name, payload);
    }
  }

  private closeSession(sessionId: string): void {
    for (const socket of this.server.sockets.sockets.values()) {
      if ((socket.data as SocketSession | undefined)?.sessionId === sessionId)
        socket.disconnect(true);
    }
  }

  private socketsIn(room: string): Socket[] {
    const ids = this.server.sockets.adapter.rooms.get(room) ?? new Set<string>();
    return [...ids].flatMap((id) => this.server.sockets.sockets.get(id) ?? []);
  }
}
