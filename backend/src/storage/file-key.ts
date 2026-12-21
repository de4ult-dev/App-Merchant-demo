import { badRequest } from '../common/api-error';

export const STORAGE_PREFIXES = ['registry', 'identity', 'logo', 'shop', 'chat', 'cover'] as const;
export type StoragePrefix = (typeof STORAGE_PREFIXES)[number];

const KEY_PATTERN =
  /^(registry|identity|logo|shop|chat|cover)\/([a-f0-9]{24})\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp|webm|ogg|m4a|mp3|wav|aac)$/;

/** The same shape, for the storage layer to test a key without throwing. */
export const KEY_SHAPE = KEY_PATTERN;

export const EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'image/heif': '.heif',
  // A voice note keeps the container the phone recorded, so it plays back as recorded.
  'audio/webm': '.webm',
  'audio/ogg': '.ogg',
  'audio/mp4': '.m4a',
  'audio/mpeg': '.mp3',
  'audio/wav': '.wav',
  'audio/x-wav': '.wav',
  'audio/aac': '.aac',
};

export const MIME_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  webm: 'audio/webm',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  aac: 'audio/aac',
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
