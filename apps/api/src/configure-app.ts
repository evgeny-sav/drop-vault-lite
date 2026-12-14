import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { APP_CONFIG, type AppConfig } from './config/config.js';
import { RealtimeIoAdapter } from './realtime/realtime-io.adapter.js';
import { ProblemFilter } from './common/problem.filter.js';
import { createValidationPipe } from './common/validation.js';

/** Everything main.ts applies to the app, shared with the tests so they run the app exactly as production does. */
export function configureApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix('api/v1');
  app.use(cookieParser());
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new ProblemFilter());
  const config = app.get<AppConfig>(APP_CONFIG);
  app.useWebSocketAdapter(new RealtimeIoAdapter(app, config.realtimeAllowedOrigins));
  return app;
}
