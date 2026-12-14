import type { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { ProblemFilter } from './common/problem.filter.js';
import { createValidationPipe } from './common/validation.js';

/** Everything main.ts applies to the app, shared with the tests so they run the app exactly as production does. */
export function configureApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix('api/v1');
  app.use(cookieParser());
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
