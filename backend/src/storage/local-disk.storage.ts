import { Injectable, Logger } from '@nestjs/common';
import { promises as fs, createReadStream } from 'node:fs';
import { randomUUID } from 'node:crypto';
import * as path from 'node:path';

import { AppConfig } from '../config/app-config';
import { notFound } from '../common/api-error';
import { assertValidKey, EXTENSIONS, KEY_SHAPE, mimeForKey } from './file-key';
import {
  PutFileInput,
  StorageService,
  StoredFile,
  StoredFileContent,
} from './storage.interface';

/** The demo driver: files on the server's disk, keys in the database. */
@Injectable()
export class LocalDiskStorage implements StorageService {
  private readonly logger = new Logger('Storage');

  constructor(private readonly config: AppConfig) {}

  private root(): string {
    return path.resolve(this.config.storage.localDir);
  }

  private fullPath(key: string): string {
    return path.join(this.root(), key);
  }

  async put({ buffer, mimeType, prefix, ownerId }: PutFileInput): Promise<StoredFile> {
    const extension = EXTENSIONS[mimeType];
    const key = `${prefix}/${ownerId}/${Date.now().toString(36)}-${randomUUID().slice(0, 8)}${extension}`;
    const target = this.fullPath(key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, buffer);
    this.logger.log(`stored ${key} (${buffer.length} bytes)`);
    return { key, size: buffer.length, mimeType };
  }

  async read(key: string): Promise<StoredFileContent> {
    assertValidKey(key);
    const target = this.fullPath(key);
    let size: number;
    try {
      const stat = await fs.stat(target);
      size = stat.size;
    } catch {
      throw notFound('FILE_NOT_FOUND', 'No file with this key');
    }
    return { stream: createReadStream(target), size, mimeType: mimeForKey(key) };
  }

  async stat(key: string): Promise<{ size: number; mimeType: string } | null> {
    if (!KEY_SHAPE.test(key)) return null;
    try {
      const stats = await fs.stat(this.fullPath(key));
      if (!stats.isFile()) return null;
      return { size: stats.size, mimeType: mimeForKey(key) };
    } catch {
      return null;
    }
  }

  async remove(key: string): Promise<void> {
    assertValidKey(key);
    await fs.unlink(this.fullPath(key)).catch(() => undefined);
  }

  url(key: string): string {
    return `${this.config.storage.publicBaseUrl.replace(/\/$/, '')}/api/files/${key}`;
  }
}
