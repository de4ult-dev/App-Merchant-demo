import { Controller, Get, Param, Res, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Inject } from '@nestjs/common';

import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { forbidden } from '../common/api-error';
import { hasPermission } from '../common/constants';
import { assertValidKey, ownerOfKey, prefixOfKey } from './file-key';
import { FileAccessService } from './file-access.service';
import { STORAGE_SERVICE, StorageService } from './storage.interface';

@ApiTags('Files')
@ApiBearerAuth()
@Controller('files')
export class FilesController {
  constructor(
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly access: FileAccessService,
  ) {}

  @Get(':prefix/:ownerId/:name')
  @ApiOperation({
    summary: 'Fetch an uploaded file',
    description:
      'Shop logos and photos are readable by any signed-in account. A commercial registry ' +
      'photo, and the national ID photo of a merchant who trades without a shop, are ' +
      'readable only by their owner and by admins who can review merchants.',
  })
  async get(
    @Param('prefix') prefix: string,
    @Param('ownerId') ownerId: string,
    @Param('name') name: string,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const key = assertValidKey(`${prefix}/${ownerId}/${name}`);

    if (prefixOfKey(key) === 'chat') {
      const allowed = await this.access.canReadChatFile(key, user);
      if (!allowed) {
        throw forbidden(
          'FILE_FORBIDDEN',
          'This image belongs to a chat you are not part of',
        );
      }
    }

    if (prefixOfKey(key) === 'registry' || prefixOfKey(key) === 'identity') {
      const isOwner = ownerOfKey(key) === user.id;
      const isReviewer = hasPermission(user, 'merchant_reviews');
      if (!isOwner && !isReviewer) {
        throw forbidden(
          'FILE_FORBIDDEN',
          'Only the account owner and merchant reviewers can read this document',
        );
      }
    }

    const file = await this.storage.read(key);
    response.setHeader('Content-Type', file.mimeType);
    response.setHeader('Content-Length', String(file.size));
    response.setHeader('Cache-Control', 'private, max-age=3600');
    return new StreamableFile(file.stream);
  }
}
