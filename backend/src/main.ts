import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { AppConfig } from './config/app-config';
import { configureApp } from './bootstrap';
import { EnsureSuperAdmin } from './seed/ensure-super-admin';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(AppConfig);
  configureApp(app, config);

  await app.get(EnsureSuperAdmin).run();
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
