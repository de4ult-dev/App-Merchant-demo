import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { ValidationError } from 'class-validator';

import { AppConfig } from './config/app-config';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { badRequest, FieldIssue } from './common/api-error';
import { ConfiguredIoAdapter } from './realtime/configured-io.adapter';

function flattenValidationErrors(errors: ValidationError[], parent = ''): FieldIssue[] {
  const issues: FieldIssue[] = [];
  for (const error of errors) {
    const path = parent ? `${parent}.${error.property}` : error.property;
    if (error.constraints) {
      for (const message of Object.values(error.constraints)) {
        issues.push({ field: path || '(body)', message });
      }
    }
    if (error.children?.length) {
      issues.push(...flattenValidationErrors(error.children, path));
    }
  }
  if (!issues.length) issues.push({ field: '(body)', message: 'Invalid request input' });
  return issues;
}

/**
 * The same wiring for the real server and for the tests: one global prefix, one
 * validation pipe, one error shape, one CORS policy for REST and sockets, and the
 * Swagger document at /docs.
 */
export function configureApp(app: INestApplication, config: AppConfig): void {
  app.setGlobalPrefix('api', { exclude: ['health'] });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      exceptionFactory: (errors) =>
        badRequest('VALIDATION_ERROR', 'Invalid request input', flattenValidationErrors(errors)),
    }),
  );

  app.useGlobalFilters(new AllExceptionsFilter(config));
  app.useWebSocketAdapter(new ConfiguredIoAdapter(app, config.corsOrigins));
  app.enableCors({ origin: config.corsOrigins, credentials: true });

  const express = app.getHttpAdapter().getInstance();
  express.set('trust proxy', true);
  express.disable('x-powered-by');

  const document = new DocumentBuilder()
    .setTitle('phones-chat-backend')
    .setDescription(
      [
        'Marketplace backend for phone merchants and buyers.',
        '',
        'Buyers post a request, approved merchants compete with anonymous offers, the buyer',
        'picks one, and the two talk in a private chat over Socket.io.',
        '',
        'Sign in with a mobile number and a one-time code: POST /api/auth/otp/request then',
        'POST /api/auth/otp/verify. In the demo the code is written to the server log.',
        '',
        'Errors always look like { "error": { "code", "message", "details"? } }.',
      ].join('\n'),
    )
    .setVersion('0.2.0')
    .addBearerAuth()
    .addTag('Auth')
    .addTag('Merchant profile')
    .addTag('Admin · merchant review')
    .addTag('Admin · admins')
    .addTag('Requests')
    .addTag('Offers')
    .addTag('Chats')
    .addTag('Files')
    .addTag('Health')
    .build();

  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, document), {
    swaggerOptions: { persistAuthorization: true },
  });
}
