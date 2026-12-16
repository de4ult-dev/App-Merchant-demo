import { badRequest } from '../common/api-error';

export const STORAGE_PREFIXES = ['registry', 'logo', 'shop', 'chat'] as const;
export type StoragePrefix = (typeof STORAGE_PREFIXES)[number];

const KEY_PATTERN = /^(registry|logo|shop|chat)\/([a-f0-9]{24})\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/;

/** The same shape, for the storage layer to test a key without throwing. */
export const KEY_SHAPE = KEY_PATTERN;

export const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'image/heif': '.heif',
};

export const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export function isStoragePrefix(value: string): value is StoragePrefix {
  return (STORAGE_PREFIXES as readonly string[]).includes(value);
}

/** A key is only ever built by the storage layer, so anything else is a bad request. */
export function assertValidKey(key: string): string {
  if (!KEY_PATTERN.test(key)) {
    throw badRequest('VALIDATION_ERROR', 'Invalid request input', [
      { field: 'key', message: 'key is not a stored file' },
    ]);
  }
  return key;
}

export function mimeForKey(key: string): string {
  const extension = key.split('.').pop() ?? '';
  return MIME_BY_EXTENSION[extension.toLowerCase()] ?? 'application/octet-stream';
}

export function ownerOfKey(key: string): string {
  return key.split('/')[1] ?? '';
}

export function prefixOfKey(key: string): string {
  return key.split('/')[0] ?? '';
}
