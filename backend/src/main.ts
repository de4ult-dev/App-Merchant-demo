import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { json, urlencoded } from 'express';

import { AppModule } from './app.module';
import { AppConfig } from './config/app-config';
import { configureApp } from './bootstrap';
import { EnsureSuperAdmin } from './seed/ensure-super-admin';
import { EnsureMobileHashes } from './seed/ensure-mobile-hashes';

async function bootstrap() {
  // A photo can also arrive as base64 JSON (a phone that cannot build a multipart body), and base64
  // is a third larger than the file, so the JSON limit sits above the upload limit, not at 100kb.
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.use(json({ limit: '24mb' }));
  app.use(urlencoded({ extended: true, limit: '24mb' }));
  const config = app.get(AppConfig);
  configureApp(app, config);

  await app.get(EnsureSuperAdmin).run();
  await app.get(EnsureMobileHashes).run();
  await app.listen(config.port);

  const logger = new Logger('Server');
  logger.log(`listening on http://localhost:${config.port}`);
  logger.log(`REST base http://localhost:${config.port}/api`);
  logger.log(`Swagger      http://localhost:${config.port}/docs`);
  logger.log(`Socket.io    same port, access token in the handshake`);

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
