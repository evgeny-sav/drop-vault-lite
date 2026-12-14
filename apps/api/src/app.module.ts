import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { CatalogModule } from './catalog/catalog.module.js';
import { ClockModule } from './common/clock.js';
import { ConfigModule } from './config/config.module.js';
import { EventsModule } from './events/domain-events.js';
import { HealthController } from './health/health.controller.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { ReservationsModule } from './reservations/reservations.module.js';
import { SchedulerModule } from './scheduler/scheduler.module.js';
import { StockModule } from './stock/stock.module.js';

@Module({
  imports: [
    ConfigModule,
    ClockModule,
    PrismaModule,
    EventsModule,
    StockModule,
    AuthModule,
    CatalogModule,
    ReservationsModule,
    SchedulerModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
