import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { AppConfig } from '../config/app-config';
import { Base64UploadBody, decodeBase64Upload } from '../storage/base64-upload';
import { memoryStorage } from 'multer';

import { MerchantsService } from './merchants.service';
import { UploadedImage } from '../storage/image';
import { ApplyMerchantDto, UpdateMerchantDto, UpdateSettingsDto } from './dto/merchant.dto';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { MerchantApprovedGuard } from '../common/guards/merchant-approved.guard';

const imageBody = {
  schema: {
    type: 'object',
    properties: { file: { type: 'string', format: 'binary' } },
    required: ['file'],
  },
};

@ApiTags('Merchant profile')
@ApiBearerAuth()
@Controller('merchants')
export class MerchantsController {
  constructor(
    private readonly merchants: MerchantsService,
    private readonly config: AppConfig,
  ) {}

  /**
   * A photo arrives as multipart field "file", or as JSON {"data": "<base64 or data: URL>",
   * "mimeType", "name"}: phones fail multipart uploads for some picker files, the same reason the
   * chat routes take base64.
   */
  private photoFrom(file?: UploadedImage, body?: Base64UploadBody): UploadedImage {
    if (file) return file;
    const decoded = decodeBase64Upload(body, this.config.storage.maxUploadBytes);
    return { buffer: decoded.buffer, mimetype: decoded.mimetype, size: decoded.buffer.length, originalname: decoded.originalname };
  }

  @Post('apply')
  @ApiOperation({
    summary: 'Open a shop profile and apply to sell',
    description:
      'Only the contact name is required here; the mobile number is the signed-in account. ' +
      'The account becomes a merchant and lands under review.',
  })
  apply(@CurrentUser() user: AuthUser, @Body() dto: ApplyMerchantDto) {
    return this.merchants.apply(user.id, dto);
  }

  @Get('me/counters')
  @Roles('merchant')
  @ApiOperation({
    summary: 'The counters on the account screen',
    description:
      'cards: chats, following, activePosts. rows: posts open and closed, followed models ' +
      'and brands, saved offers and articles, unread notifications. Screen 10.',
  })
  counters(@CurrentUser() user: AuthUser) {
    return this.merchants.counters(user.id);
  }

  @Get('me')
  @Roles('merchant')
  @ApiOperation({ summary: 'My shop profile, status and reason' })
  getMine(@CurrentUser() user: AuthUser) {
    return this.merchants.getMine(user.id);
  }

  @Patch('me')
  @Roles('merchant')
  @ApiOperation({ summary: 'Update my shop details' })
  updateMine(@CurrentUser() user: AuthUser, @Body() dto: UpdateMerchantDto) {
    return this.merchants.updateMine(user.id, dto);
  }

  @Patch('me/settings')
  @Roles('merchant')
  @ApiOperation({ summary: 'Notification preferences, quiet hours and app language' })
  updateSettings(@CurrentUser() user: AuthUser, @Body() dto: UpdateSettingsDto) {
    return this.merchants.updateSettings(user.id, dto);
  }

  @Post('me/registry-photo')
  @Roles('merchant')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  @ApiConsumes('multipart/form-data')
  @ApiBody(imageBody)
  @ApiOperation({
    summary: 'Upload the commercial registry photo',
    description:
      'The document a merchant with a shop is reviewed on. Multipart "file" or JSON {data (base64), mimeType, name}. Readable by its owner and by ' +
      'merchant reviewers, never by another merchant.',
  })
  registryPhoto(@CurrentUser() user: AuthUser, @UploadedFile() file?: UploadedImage, @Body() body?: Base64UploadBody) {
    return this.merchants.setRegistryPhoto(user.id, this.photoFrom(file, body));
  }

  @Post('me/national-id')
  @Roles('merchant')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  @ApiConsumes('multipart/form-data')
  @ApiBody(imageBody)
  @ApiOperation({
    summary: 'Upload the national ID photo',
    description:
      'For a merchant who trades without a shop, this document stands in for the commercial ' +
      'registry at review. Readable by its owner and by merchant reviewers, never by another ' +
      'merchant. Replacing it on an approved account sends the account back to review.',
  })
  nationalId(@CurrentUser() user: AuthUser, @UploadedFile() file?: UploadedImage, @Body() body?: Base64UploadBody) {
    return this.merchants.setNationalIdPhoto(user.id, this.photoFrom(file, body));
  }

  @Post('me/logo')
  @Roles('merchant')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  @ApiConsumes('multipart/form-data')
  @ApiBody(imageBody)
  @ApiOperation({ summary: 'Upload the shop logo' })
  logo(@CurrentUser() user: AuthUser, @UploadedFile() file?: UploadedImage, @Body() body?: Base64UploadBody) {
    return this.merchants.setLogo(user.id, this.photoFrom(file, body));
  }

  @Post('me/photos')
  @Roles('merchant')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage() }))
  @ApiConsumes('multipart/form-data')
  @ApiBody(imageBody)
  @ApiOperation({ summary: 'Add a shop photo (up to 5)' })
  photo(@CurrentUser() user: AuthUser, @UploadedFile() file?: UploadedImage, @Body() body?: Base64UploadBody) {
    return this.merchants.addShopPhoto(user.id, this.photoFrom(file, body));
  }

  @Delete('me/photos')
  @Roles('merchant')
  @ApiOperation({ summary: 'Remove a shop photo by its key' })
  removePhoto(@CurrentUser() user: AuthUser, @Query('key') key: string) {
    return this.merchants.removeShopPhoto(user.id, key);
  }

  @Get('me/trading-check')
  @UseGuards(MerchantApprovedGuard)
  @ApiOperation({
    summary: 'Confirms the guard that protects trading: 403 until an admin approves the shop',
  })
  tradingCheck(@CurrentUser() user: AuthUser) {
    return { canTrade: true, merchantId: user.id };
  }
}
