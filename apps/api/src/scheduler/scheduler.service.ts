import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Clock } from '../common/clock.js';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { type DomainEvent, DomainEvents } from '../events/domain-events.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { StockService } from '../stock/stock.service.js';

const BATCH = 200;

/**
 * Sweeper + drop opener (ADR-0004, SDD 5.3). One tick: release expired ACTIVE holds, then announce drops that opened
 * since the last tick. Tests call runOnce() directly with a FakeClock (SCHEDULER_ENABLED=false).
 */
@Injectable()
export class SchedulerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(SchedulerService.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  private lastTick: Date;

  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockService,
    private readonly clock: Clock,
    private readonly events: DomainEvents,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {
    this.lastTick = clock.now();
  }

  onApplicationBootstrap(): void {
    this.lastTick = this.clock.now();
    if (!this.config.schedulerEnabled) return;
    this.timer = setInterval(() => void this.tick(), this.config.sweepIntervalMs);
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async tick(): Promise<void> {
    if (this.running) return; // never overlap ticks
    this.running = true;
    try {
      await this.runOnce();
    } catch (error) {
      this.logger.error(error instanceof Error ? error.stack : String(error));
    } finally {
      this.running = false;
    }
  }

  async runOnce(): Promise<{ expired: number; opened: number }> {
    const now = this.clock.now();
    let expired = 0;

    const due = await this.prisma.reservation.findMany({
      where: { status: 'ACTIVE', expiresAt: { lte: now } },
      select: { id: true },
      orderBy: { expiresAt: 'asc' },
      take: BATCH,
    });
    for (const { id } of due) {
      const events = await this.prisma.$transaction((tx) =>
        this.stock.release(tx, id, 'EXPIRED', now, true),
      );
      if (events.length > 0) expired += 1; // 0 events: the lazy path or the webhook got there first
      this.events.publish(events);
    }

    const opened = await this.prisma.offer.findMany({
      where: { opensAt: { gt: this.lastTick, lte: now } },
      select: { id: true, opensAt: true },
    });
    this.events.publish(
      opened.map((o): DomainEvent => ({ type: 'offer.opened', offerId: o.id, opensAt: o.opensAt })),
    );
    this.lastTick = now;
    return { expired, opened: opened.length };
  }
}
