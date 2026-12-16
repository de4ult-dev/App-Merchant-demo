import { Readable } from 'node:stream';

export interface PutFileInput {
  buffer: Buffer;
  mimeType: string;
  /** "registry", "logo" or "shop". */
  prefix: string;
  /** The account that owns the file; it becomes part of the key. */
  ownerId: string;
}

export interface StoredFile {
  key: string;
  size: number;
  mimeType: string;
}

export interface StoredFileContent {
  stream: Readable;
  size: number;
  mimeType: string;
}

/**
 * Where uploaded files live. The demo writes to local disk; Cloudflare R2 plugs in
 * behind this interface without touching merchants, the controllers or the database,
 * because the database only ever stores the key.
 */
export interface StorageService {
  put(input: PutFileInput): Promise<StoredFile>;
  read(key: string): Promise<StoredFileContent>;
  remove(key: string): Promise<void>;
  /**
   * The size and type of a stored file, or null when nothing is there, so a message cannot
   * point at bytes that do not exist.
   */
  stat(key: string): Promise<{ size: number; mimeType: string } | null>;
  /** A URL a client can fetch the file from. */
  url(key: string): string;
}

export const STORAGE_SERVICE = 'STORAGE_SERVICE';
