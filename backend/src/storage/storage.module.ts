import { Global, Module } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';

import { AppConfig } from '../config/app-config';
import { LocalDiskStorage } from './local-disk.storage';
import { MongoStorage } from './mongo.storage';
import { R2Storage } from './r2.storage';
import { STORAGE_SERVICE, StorageService } from './storage.interface';
import { FilesController } from './files.controller';
import { ChatAttachmentsController } from './chat-attachments.controller';
import { FileAccessService } from './file-access.service';
import { MongooseModule } from '@nestjs/mongoose';
import { Chat, ChatSchema } from '../schemas/chat.schema';
import { Message, MessageSchema } from '../schemas/message.schema';
import { MerchantProfile, MerchantProfileSchema } from '../schemas/merchant-profile.schema';
import { GroupMessage, GroupMessageSchema } from '../groups/group-message.schema';
import { SupportMessage, SupportMessageSchema } from '../schemas/support-message.schema';

@Global()
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Chat.name, schema: ChatSchema },
      { name: Message.name, schema: MessageSchema },
      { name: MerchantProfile.name, schema: MerchantProfileSchema },
      { name: GroupMessage.name, schema: GroupMessageSchema },
      { name: SupportMessage.name, schema: SupportMessageSchema },
    ]),
    MulterModule.registerAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        storage: memoryStorage(),
        limits: { fileSize: config.storage.maxUploadBytes, files: 1 },
      }),
    }),
  ],
  controllers: [FilesController, ChatAttachmentsController],
  providers: [
    FileAccessService,
    LocalDiskStorage,
    MongoStorage,
    R2Storage,
    {
      provide: STORAGE_SERVICE,
      inject: [AppConfig, LocalDiskStorage, MongoStorage, R2Storage],
      useFactory: (config: AppConfig, local: LocalDiskStorage, mongo: MongoStorage, r2: R2Storage): StorageService =>
        ({ local, mongo, r2 })[config.storage.driver],
    },
  ],
  exports: [STORAGE_SERVICE, FileAccessService],
})
export class StorageModule {}
