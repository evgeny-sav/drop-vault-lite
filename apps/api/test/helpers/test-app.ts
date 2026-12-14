import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { Clock } from '../../src/common/clock.js';
import { configureApp } from '../../src/configure-app.js';
import { PrismaService } from '../../src/prisma/prisma.service.js';
import { PspClient } from '../../src/psp/psp.client.js';
import { seed } from '../../prisma/seed.js';
import { FakeClock } from './fake-clock.js';
import { FakePsp } from './fake-psp.js';

export interface TestApp {
  app: INestApplication;
  prisma: PrismaService;
  clock: FakeClock;
  psp: FakePsp;
  close: () => Promise<void>;
}

/** Boots the real app (same configureApp as main.ts) against DATABASE_URL, with a FakeClock. Re-seeds the DB. */
export async function createTestApp(): Promise<TestApp> {
  process.env.SCHEDULER_ENABLED = 'false'; // tests drive the sweeper via SchedulerService.runOnce()
  const clock = new FakeClock();
  const psp = new FakePsp();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Clock)
    .useValue(clock)
    .overrideProvider(PspClient)
    .useValue(psp)
    .compile();
  const app = configureApp(moduleRef.createNestApplication({ rawBody: true }));
  await app.listen(0); // a real listening server: proof test 1 fires 200 parallel HTTP requests
  const prisma = app.get(PrismaService);
  await seed(prisma, clock.now());
  return { app, prisma, clock, psp, close: () => app.close() };
}
