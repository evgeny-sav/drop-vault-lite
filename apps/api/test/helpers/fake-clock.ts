import { Clock } from '../../src/common/clock.js';

/** Controlled clock for tests: time only moves when the test says so (no real waiting). */
export class FakeClock extends Clock {
  private current: Date;

  constructor(start = new Date('2026-12-14T12:00:00.000Z')) {
    super();
    this.current = new Date(start);
  }

  now(): Date {
    return new Date(this.current);
  }

  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }

  set(date: Date): void {
    this.current = new Date(date);
  }
}
