import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { json, urlencoded } from 'express';

import { AppModule } from './app.module';
import { AppConfig } from './config/app-config';
import { configureApp } from './bootstrap';
import { EnsureSuperAdmin } from './seed/ensure-super-admin';
import { EnsureMobileHashes } from './seed/ensure-mobile-hashes';
import { DemoSeedOnce } from './seed/demo/demo-seed-once';

/** Routes that accept a file as base64 JSON. */
const BASE64_UPLOAD_ROUTES = [
  '/api/merchants/me/registry-photo',
  '/api/merchants/me/national-id',
  '/api/merchants/me/logo',
  '/api/merchants/me/photos',
  '/api/chat/attachments',
  '/api/admin/announcements/cover',
];

async function bootstrap() {
  // Upload routes also take a photo as base64 JSON, a third larger than the file, so they get a
  // large body limit. Every other route keeps a small one.
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.use(BASE64_UPLOAD_ROUTES, json({ limit: '24mb' }));
  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ extended: true, limit: '1mb' }));
  const config = app.get(AppConfig);
  configureApp(app, config);

  await app.get(EnsureSuperAdmin).run();
  await app.get(EnsureMobileHashes).run();
  await app.listen(config.port);

  const logger = new Logger('Server');
  logger.log(`listening on http://localhost:${config.port}`);
  logger.log(`REST base http://localhost:${config.port}/api`);
  if (config.apiDocs) logger.log(`Swagger      http://localhost:${config.port}/docs`);
  logger.log(`Socket.io    same port, access token in the handshake`);

  // After listen, so a slow first seed does not fail the host's health check.
  if (config.demoSeed) {
    app.get(DemoSeedOnce)
      .run()
      .catch((error) => logger.error(`demo seed failed: ${error?.message ?? error}`));
  }

  const shutdown = async (signal: string) => {
    logger.log(`${signal} received, shutting down`);
    await app.close();
    process.exit(0);
  };
  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((error) => {
  console.error('[server] failed to start:', error?.message ?? error);
  process.exit(1);
});
