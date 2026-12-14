import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { Clock } from '../../src/common/clock.js';
import { configureApp } from '../../src/configure-app.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { seed } from '../../prisma/seed.js';
import { FakeClock } from './fake-clock.js';

export interface TestApp {
  app: INestApplication;
  prisma: PrismaService;
  clock: FakeClock;
  close: () => Promise<void>;
}

/** Boots the real app (same configureApp as main.ts) against DATABASE_URL, with a FakeClock. Re-seeds the DB. */
export async function createTestApp(): Promise<TestApp> {
  const clock = new FakeClock();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Clock)
    .useValue(clock)
    .compile();
  const app = configureApp(moduleRef.createNestApplication());
  await app.init();
  const prisma = app.get(PrismaService);
  await seed(prisma, clock.now());
  return { app, prisma, clock, close: () => app.close() };
}
