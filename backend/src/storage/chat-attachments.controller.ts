import { Controller, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { Inject } from '@nestjs/common';

import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { badRequest } from '../common/api-error';
import { STORAGE_SERVICE, StorageService } from './storage.interface';
import { assertAcceptedImage, UploadedImage, toWebp } from './image';
import { assertAcceptedAudio, MAX_AUDIO_BYTES, UploadedAudio } from './audio';

const imageBody = {
  schema: {
    type: 'object',
    properties: { file: { type: 'string', format: 'binary' } },
    required: ['file'],
  },
};

/**
 * Upload an image before sending it in a message. The key is scoped to the uploader, and
 * sending a message with someone else's key is refused.
 */
@ApiTags('Chat images')
@ApiBearerAuth()
@Controller('chat')
export class ChatAttachmentsController {
  constructor(@Inject(STORAGE_SERVICE) private readonly storage: StorageService) {}

  @Post('attachments')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(imageBody)
  @ApiOperation({
    summary: 'Upload an image to attach to a chat message',
    description:
      'Returns the key to send with the message. JPEG, PNG, WebP, HEIC or HEIF, up to the upload limit, stored as WebP. ' +
      'The image becomes readable by the other side once the message that carries it is sent.',
  })
  async upload(@CurrentUser() user: AuthUser, @UploadedFile() file?: UploadedImage) {
    if (!file) {
      throw badRequest('FILE_REQUIRED', 'Attach the file in the "file" field', [
        { field: 'file', message: 'a file is required' },
      ]);
    }
    assertAcceptedImage(file.buffer, file.mimetype);

    const image = await toWebp(file.buffer, file.mimetype);
    const stored = await this.storage.put({
      buffer: image.buffer,
      mimeType: image.mimeType,
      prefix: 'chat',
      ownerId: user.id,
    });

    return {
      attachment: {
        key: stored.key,
        url: this.storage.url(stored.key),
        mimeType: stored.mimeType,
        size: stored.size,
      },
    };
  }

  /**
   * A voice note for a message, screens 04 and 07. Stored as recorded, under the
   * uploader's own key, with the same rule as images: the other side can read it once the
   * message that carries it is sent.
   */
  @Post('attachments/audio')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(imageBody)
  @ApiOperation({
    summary: 'Upload a voice note to attach to a message',
    description:
      'webm, ogg, mp4, mp3 or wav, up to 10 MB, stored as recorded. Returns the key to send ' +
      'with the message, the same way an image does.',
  })
  async uploadAudio(@CurrentUser() user: AuthUser, @UploadedFile() file?: UploadedAudio) {
    if (!file) {
      throw badRequest('FILE_REQUIRED', 'Attach the file in the "file" field', [
        { field: 'file', message: 'a file is required' },
      ]);
    }
    assertAcceptedAudio(file.buffer, file.mimetype);

    const stored = await this.storage.put({
      buffer: file.buffer,
      mimeType: file.mimetype,
      prefix: 'chat',
      ownerId: user.id,
    });

    return {
      attachment: {
        key: stored.key,
        url: this.storage.url(stored.key),
        mimeType: stored.mimeType,
        size: stored.size,
        kind: 'audio',
        maxBytes: MAX_AUDIO_BYTES,
      },
    };
  }
}
