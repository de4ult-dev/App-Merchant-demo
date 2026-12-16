import { StorageService, StoredFile, StoredFileContent, PutFileInput } from './storage.interface';

/**
 * Cloudflare R2 adapter. Deferred past the demo on purpose.
 *
 * To finish it: put the S3 client here, keep the same three methods, return the same
 * keys, and switch STORAGE_DRIVER to "r2". Nothing outside this file changes.
 */
export class R2Storage implements StorageService {
  async put(_input: PutFileInput): Promise<StoredFile> {
    throw new Error('STORAGE_DRIVER=r2 is not implemented yet. Use STORAGE_DRIVER=local.');
  }

  async read(_key: string): Promise<StoredFileContent> {
    throw new Error('STORAGE_DRIVER=r2 is not implemented yet. Use STORAGE_DRIVER=local.');
  }

  async stat(_key: string): Promise<{ size: number; mimeType: string } | null> {
    throw new Error('STORAGE_DRIVER=r2 is not implemented yet. Use STORAGE_DRIVER=local.');
  }

  async remove(_key: string): Promise<void> {
    throw new Error('STORAGE_DRIVER=r2 is not implemented yet. Use STORAGE_DRIVER=local.');
  }

  url(key: string): string {
    return key;
  }
}
