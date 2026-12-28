import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { randomUUID } from 'node:crypto';
import { finished } from 'node:stream/promises';
import { Connection, mongo } from 'mongoose';

import { notFound } from '../common/api-error';
import { AppConfig } from '../config/app-config';
import { assertValidKey, EXTENSIONS, KEY_SHAPE, mimeForKey } from './file-key';
import { PutFileInput, StorageService, StoredFile, StoredFileContent } from './storage.interface';

/** Files in MongoDB (GridFS), for hosts whose disk is wiped on every restart. */
@Injectable()
export class MongoStorage implements StorageService {
  private bucket?: mongo.GridFSBucket;

  constructor(
    private readonly config: AppConfig,
    @InjectConnection() private readonly connection: Connection,
  ) {}

  async put({ buffer, mimeType, prefix, ownerId }: PutFileInput): Promise<StoredFile> {
    const key = `${prefix}/${ownerId}/${Date.now().toString(36)}-${randomUUID().slice(0, 8)}${EXTENSIONS[mimeType]}`;
    const upload = this.files().openUploadStream(key);
    upload.end(buffer);
    await finished(upload);
    return { key, size: buffer.length, mimeType };
  }

  async read(key: string): Promise<StoredFileContent> {
    assertValidKey(key);
    const file = await this.find(key);
    if (!file) throw notFound('FILE_NOT_FOUND', 'No file with this key');
    return { stream: this.files().openDownloadStream(file._id), size: file.length, mimeType: mimeForKey(key) };
  }

  async stat(key: string): Promise<{ size: number; mimeType: string } | null> {
    if (!KEY_SHAPE.test(key)) return null;
    const file = await this.find(key);
    return file ? { size: file.length, mimeType: mimeForKey(key) } : null;
  }

  async remove(key: string): Promise<void> {
    assertValidKey(key);
    const file = await this.find(key);
    if (file) await this.files().delete(file._id);
  }

  url(key: string): string {
    return `${this.config.storage.publicBaseUrl.replace(/\/$/, '')}/api/files/${key}`;
  }

  private files(): mongo.GridFSBucket {
    if (!this.connection.db) throw new Error('MongoDB is not connected');
    this.bucket ??= new mongo.GridFSBucket(this.connection.db, { bucketName: 'uploads' });
    return this.bucket;
  }

  private find(key: string): Promise<mongo.GridFSFile | null> {
    return this.files().find({ filename: key }).limit(1).next();
  }
}
