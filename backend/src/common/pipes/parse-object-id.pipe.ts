import { Injectable, PipeTransform } from '@nestjs/common';
import { badRequest } from '../api-error';

const OBJECT_ID = /^[0-9a-fA-F]{24}$/;

/** A malformed id is a validation failure (400 VALIDATION_ERROR), like the Express slice. */
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<string, string> {
  constructor(private readonly field = 'id') {}

  transform(value: string): string {
    if (typeof value !== 'string' || !OBJECT_ID.test(value)) {
      throw badRequest('VALIDATION_ERROR', 'Invalid request input', [
        { field: this.field, message: `${this.field} is not a valid id` },
      ]);
    }
    return value;
  }
}
