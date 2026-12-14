import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { INestApplication } from '@nestjs/common';
import { SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { parse } from 'yaml';

// Design-first (ADR-0008): Swagger UI shows the hand-written contract docs/api/openapi.yaml, not a generated spec.
// Same relative path from src/docs (tsx) and dist/docs (compiled) up to the repo root; the Docker image copies docs/api.
const DEFAULT_SPEC_PATH = fileURLToPath(
  new URL('../../../../docs/api/openapi.yaml', import.meta.url),
);

export function setupSwagger(
  app: INestApplication,
  specPath = process.env.OPENAPI_PATH ?? DEFAULT_SPEC_PATH,
): void {
  const document = parse(readFileSync(specPath, 'utf8')) as OpenAPIObject;
  SwaggerModule.setup('docs', app, document, {
    jsonDocumentUrl: 'docs/openapi.json',
    yamlDocumentUrl: 'docs/openapi.yaml',
    swaggerOptions: { withCredentials: true },
    customSiteTitle: 'DropVault Lite API',
  });
}
