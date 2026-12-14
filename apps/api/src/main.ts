import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { APP_CONFIG, type AppConfig } from './config/config.js';
import { configureApp } from './configure-app.js';
import { setupSwagger } from './docs/swagger.js';

async function bootstrap(): Promise<void> {
  // rawBody: the webhook signature is checked over the exact bytes the PSP signed.
  const app = configureApp(await NestFactory.create(AppModule, { rawBody: true }));
  app.enableShutdownHooks();
  setupSwagger(app); // Swagger UI at /docs (outside the /api/v1 prefix)
  const config = app.get<AppConfig>(APP_CONFIG);
  await app.listen(config.port);
}

void bootstrap();
