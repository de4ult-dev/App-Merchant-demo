import { TransformFnParams } from 'class-transformer';

/** An empty or blank string means "not given", exactly like the Express slice. */
export const emptyToNull = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' && value.trim() === '' ? null : value;

export const trimUpper = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;
