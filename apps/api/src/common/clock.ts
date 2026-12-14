import { Global, Injectable, Module } from '@nestjs/common';

/** Every time-dependent decision reads the time from here (CLAUDE.md invariant 8). Tests swap in a fake. */
export abstract class Clock {
  abstract now(): Date;
}

@Injectable()
export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}

@Global()
@Module({
  providers: [{ provide: Clock, useClass: SystemClock }],
  exports: [Clock],
})
export class ClockModule {}
