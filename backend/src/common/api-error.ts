import { HttpException } from '@nestjs/common';

export interface FieldIssue {
  field: string;
  message: string;
}

/**
 * The one error type the API throws on purpose. The exception filter turns it into
 * the documented envelope: { "error": { "code", "message", "details"? } }
 */
export class ApiError extends HttpException {
  constructor(
    readonly code: string,
    message: string,
    status: number,
    readonly details?: FieldIssue[],
  ) {
    super({ code, message, details }, status);
  }
}

export const badRequest = (code: string, message: string, details?: FieldIssue[]) =>
  new ApiError(code, message, 400, details);
export const unauthorized = (code: string, message: string) => new ApiError(code, message, 401);
export const forbidden = (code: string, message: string) => new ApiError(code, message, 403);
export const notFound = (code: string, message: string) => new ApiError(code, message, 404);
export const conflict = (code: string, message: string, details?: FieldIssue[]) =>
  new ApiError(code, message, 409, details);
export const tooManyRequests = (code: string, message: string) => new ApiError(code, message, 429);
export const unprocessable = (code: string, message: string, details?: FieldIssue[]) =>
  new ApiError(code, message, 422, details);
