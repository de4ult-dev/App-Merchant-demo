import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { promises as fs } from 'node:fs';
import * as path from 'node:path';

import { AppModule } from '../app.module';
import { AppConfig } from '../config/app-config';
import { Message, MessageDocument } from '../schemas/message.schema';
import { GroupMessage, GroupMessageDocument } from '../groups/group-message.schema';

/**
 * Files that nothing points at any more.
 *
 * A chat picture or voice note is stored under `chat/<owner>/<name>`, and deleting a message
 * now removes its files with it - but files written before that change, or a send that failed
 * after the upload, leave bytes on disk that no message mentions. This lists them. It removes
 * nothing unless it is run with --apply, and it only ever looks at the `chat/` prefix: shop
 * logos, registry photos and identity photos belong to a profile, not to a message, and are
 * not this script's business.
 */
async function main() {
  const apply = process.argv.includes('--apply');
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const config = app.get(AppConfig);
  const messages = app.get<Model<MessageDocument>>(getModelToken(Message.name));
  const roomMessages = app.get<Model<GroupMessageDocument>>(getModelToken(GroupMessage.name));

  const root = path.resolve(config.storage.localDir);
  const chatDir = path.join(root, 'chat');

  // Every key a message still points at, from both kinds of thread.
  const referenced = new Set<string>();
  for (const row of await messages.find({ 'attachments.0': { $exists: true } }).select('attachments').lean()) {
    for (const attachment of (row as any).attachments ?? []) referenced.add(attachment.key);
  }
  for (const row of await roomMessages.find({ 'attachments.0': { $exists: true } }).select('attachments').lean()) {
    for (const attachment of (row as any).attachments ?? []) referenced.add(attachment.key);
  }

  // Every file actually on disk under chat/.
  const onDisk: { key: string; bytes: number }[] = [];
  async function walk(dir: string) {
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else {
        const stat = await fs.stat(full).catch(() => null);
        if (stat) onDisk.push({ key: path.relative(root, full).split(path.sep).join('/'), bytes: stat.size });
      }
    }
  }
  await walk(chatDir);

  const orphans = onDisk.filter((file) => !referenced.has(file.key));
  const bytes = orphans.reduce((total, file) => total + file.bytes, 0);
  console.log(`chat files on disk: ${onDisk.length}, still referenced by a message: ${referenced.size}`);
  console.log(`orphans: ${orphans.length} (${(bytes / 1048576).toFixed(1)} MB)`);
  for (const orphan of orphans.slice(0, 50)) {
    console.log(`  ${orphan.key}  ${(orphan.bytes / 1024).toFixed(0)} KB`);
  }
  if (orphans.length > 50) console.log(`  ... and ${orphans.length - 50} more`);

  if (!apply) {
    console.log('\ndry run - nothing was removed. Add --apply to delete these files.');
    await app.close();
    return;
  }
  let removed = 0;
  for (const orphan of orphans) {
    await fs.unlink(path.join(root, orphan.key)).catch(() => undefined);
    removed += 1;
  }
  console.log(`\nremoved ${removed} files`);
  await app.close();
}

main().catch((error) => {
  console.error('[storage-sweep] failed:', error?.message ?? error);
  process.exit(1);
});
