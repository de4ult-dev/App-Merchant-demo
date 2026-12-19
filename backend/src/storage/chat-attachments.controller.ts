import { Body, Controller, Logger, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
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
import {
  assertAcceptedAudio,
  canonicalAudioMime,
  MAX_AUDIO_BYTES,
  sniffAudio,
  UploadedAudio,
} from './audio';
import { Base64UploadBody, decodeBase64Upload } from './base64-upload';
import { AppConfig } from '../config/app-config';

const imageBody = {
  schema: {
    type: 'object',
    properties: {
      file: { type: 'string', format: 'binary' },
      data: { type: 'string', description: 'The same file as base64, for clients that cannot send a multipart body' },
      mimeType: { type: 'string' },
      name: { type: 'string' },
    },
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
  private readonly logger = new Logger(ChatAttachmentsController.name);

  constructor(
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly config: AppConfig,
  ) {}

  @Post('attachments')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody(imageBody)
  @ApiOperation({
    summary: 'Upload an image to attach to a chat message',
    description:
      'Returns the key to send with the message. JPEG, PNG, WebP, HEIC or HEIF, up to the upload limit, stored as WebP. ' +
      'Send it as multipart field "file", or as JSON {"data": "<base64 or data: URL>", "mimeType", "name"} when the ' +
      'client cannot build a multipart body. The image becomes readable by the other side once the message that carries it is sent.',
  })
  async upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file?: UploadedImage,
    @Body() body?: Base64UploadBody,
  ) {
    const input = file ?? decodeBase64Upload(body, this.config.storage.maxUploadBytes);
    assertAcceptedImage(input.buffer, input.mimetype);

    const image = await toWebp(input.buffer, input.mimetype);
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
      'webm, ogg, mp4, mp3 or wav, up to 10 MB, stored as recorded. Send it as multipart field "file", or as ' +
      'JSON {"data": "<base64 or data: URL>"}. Returns the key to send with the message, the same way an image does.',
  })
  async uploadAudio(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file?: UploadedAudio,
    @Body() body?: Base64UploadBody,
  ) {
    const input = file ?? decodeBase64Upload(body, MAX_AUDIO_BYTES);
    try {
      assertAcceptedAudio(input.buffer, input.mimetype);
    } catch (error) {
      // A refusal has to be as legible as an acceptance: the name the phone used, how many bytes
      // actually arrived, and the head of the file in hex. That separates "old code" from "the
      // client sent an empty or truncated body" from "a container we do not know".
      this.logger.warn(
        `voice note REFUSED: declared ${input.mimetype || 'nothing'}, ${input.buffer.length} bytes, head ${input.buffer
          .subarray(0, 16)
          .toString('hex')}`,
      );
      throw error;
    }

    // Store the container the bytes really hold, so the key keeps a playable extension whatever the
    // phone called it (audio/m4a, audio/x-m4a, audio/mp4 all end up as .m4a).
    const mimeType = canonicalAudioMime(input.mimetype, sniffAudio(input.buffer));
    this.logger.log(`voice note: declared ${input.mimetype || 'nothing'} -> stored ${mimeType} (${input.buffer.length} bytes)`);

    const stored = await this.storage.put({
      buffer: input.buffer,
      mimeType,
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
