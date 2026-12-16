import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

import { AppConfig } from '../../config/app-config';
import { ApiError, FieldIssue } from '../api-error';

interface ErrorBody {
  code: string;
  message: string;
  details?: FieldIssue[];
}

/**
 * One place that shapes every error, so the API keeps the documented envelope:
 *   { "error": { "code": "TRADER_NOT_APPROVED", "message": "..." } }
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Error');

  constructor(private readonly config: AppConfig) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    if (response.headersSent) return;

    const status = this.statusOf(exception);
    const body = this.bodyOf(exception, request);

    if (status >= 500) {
      this.logger.error(
        `${request.method} ${request.originalUrl} failed: ${(exception as Error)?.message}`,
        (exception as Error)?.stack,
      );
    }

    response.status(status).json({ error: body });
  }

  private statusOf(exception: unknown): number {
    if (exception instanceof ApiError) return exception.getStatus();
    if (exception instanceof HttpException) return exception.getStatus();
    const anyError = exception as any;
    const bodyParserType = anyError?.type ?? anyError?.cause?.type;
    if (bodyParserType === 'entity.too.large') return HttpStatus.PAYLOAD_TOO_LARGE;
    if (bodyParserType === 'entity.parse.failed') return HttpStatus.BAD_REQUEST;
    if (anyError?.name === 'MulterError') {
      return anyError.code === 'LIMIT_FILE_SIZE'
        ? HttpStatus.PAYLOAD_TOO_LARGE
        : HttpStatus.BAD_REQUEST;
    }
    if (anyError?.name === 'ValidationError' && anyError?.errors) return HttpStatus.BAD_REQUEST;
    if (anyError?.name === 'CastError') return HttpStatus.BAD_REQUEST;
    if (anyError?.code === 11000) return HttpStatus.CONFLICT;
    return HttpStatus.INTERNAL_SERVER_ERROR;
  }

  private bodyOf(exception: unknown, request: Request): ErrorBody {
    if (exception instanceof ApiError) {
      return this.withDetails(
        { code: exception.code, message: exception.message },
        exception.details,
      );
    }

    const anyError = exception as any;
    // Nest wraps body-parser failures in an HttpException, so look at the cause too.
    const bodyParserType = anyError?.type ?? anyError?.cause?.type ?? anyError?.response?.type;
    const looksLikeBodyParserJson =
      !bodyParserType &&
      anyError?.status === 400 &&
      typeof anyError?.message === 'string' &&
      /JSON|Unexpected token|Unexpected end/i.test(anyError.message);

    if (bodyParserType === 'entity.parse.failed' || looksLikeBodyParserJson) {
      return { code: 'INVALID_JSON', message: 'Request body is not valid JSON' };
    }
    if (bodyParserType === 'entity.too.large') {
      return { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is larger than 100kb' };
    }
    if (anyError?.name === 'MulterError') {
      if (anyError.code === 'LIMIT_FILE_SIZE') {
        const limitMb = Math.round((this.config.storage.maxUploadBytes / (1024 * 1024)) * 10) / 10;
        return {
          code: 'PAYLOAD_TOO_LARGE',
          message: `File is larger than ${limitMb} MB`,
        };
      }
      return { code: 'UPLOAD_ERROR', message: anyError.message ?? 'The upload failed' };
    }
    if (anyError?.name === 'ValidationError' && anyError?.errors) {
      return {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request input',
        details: Object.values(anyError.errors).map((item: any) => ({
          field: String(item.path ?? ''),
          message: String(item.message ?? ''),
        })),
      };
    }
    if (anyError?.name === 'CastError') {
      return { code: 'INVALID_ID', message: `"${anyError.value}" is not a valid id` };
    }
    if (anyError?.code === 11000) {
      const fields = Object.keys(anyError.keyPattern ?? anyError.keyValue ?? {});
      return this.withDetails(
        {
          code: 'DUPLICATE_KEY',
          message: fields.length ? `Duplicate value for: ${fields.join(', ')}` : 'Duplicate value',
        },
        fields.map((field) => ({ field, message: 'already taken' })),
      );
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      if (status === HttpStatus.NOT_FOUND) {
        return {
          code: 'ROUTE_NOT_FOUND',
          message: `No route for ${request.method} ${request.originalUrl}`,
        };
      }
      const message =
        typeof response === 'string'
          ? response
          : ((response as any)?.message ?? exception.message);
      return {
        code: (response as any)?.code ?? HttpStatus[status] ?? 'ERROR',
        message: Array.isArray(message) ? message.join(', ') : String(message),
      };
    }

    return {
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong on our side',
    };
  }

  private withDetails(body: ErrorBody, details?: FieldIssue[]): ErrorBody {
    return details && details.length ? { ...body, details } : body;
  }
}
