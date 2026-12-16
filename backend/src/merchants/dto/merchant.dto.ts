import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import { emptyToNull } from '../../common/utils/transforms';
import { LANGUAGES } from '../../common/constants';

export class MapLocationDto {
  @ApiProperty({ example: 30.0444 })
  @IsLatitude({ message: 'lat must be a latitude between -90 and 90' })
  lat: number;

  @ApiProperty({ example: 31.2357 })
  @IsLongitude({ message: 'lng must be a longitude between -180 and 180' })
  lng: number;
}

export class QuietHoursDto {
  @ApiProperty({ example: '22:00' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'from must be HH:mm' })
  from: string;

  @ApiProperty({ example: '08:00' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'to must be HH:mm' })
  to: string;
}

export class NotificationSettingsDto {
  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  newOffers?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  newMessages?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  announcements?: boolean;

  @ApiPropertyOptional({ type: QuietHoursDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => QuietHoursDto)
  quietHours?: QuietHoursDto | null;
}

export class UpdateSettingsDto {
  @ApiPropertyOptional({ type: NotificationSettingsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationSettingsDto)
  notifications?: NotificationSettingsDto;

  @ApiPropertyOptional({ enum: LANGUAGES, example: 'ar' })
  @IsOptional()
  @IsIn(LANGUAGES)
  language?: string;
}

const text = (max: number) => ({ maxLength: max });

export class ApplyMerchantDto {
  @ApiProperty({ example: 'كريم حسن', description: 'The person the shop answers to. Required.' })
  @IsString()
  @Length(2, 80)
  contactName: string;

  @ApiPropertyOptional({ example: 'موبايلات كريم' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(text(80).maxLength)
  shopNameAr?: string | null;

  @ApiPropertyOptional({ example: 'Karim Mobiles' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(80)
  shopNameEn?: string | null;

  @ApiPropertyOptional({ example: '12345', description: 'Optional in the demo; never blocks approval.' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(40)
  commercialRegistryNumber?: string | null;

  @ApiPropertyOptional({ example: '987-654-321' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(40)
  taxCardNumber?: string | null;

  @ApiPropertyOptional({ example: 'القاهرة' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(40)
  governorate?: string | null;

  @ApiPropertyOptional({ example: 'مدينة نصر' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(80)
  area?: string | null;

  @ApiPropertyOptional({ example: 'شارع عباس العقاد، برج 14، الدور الثالث' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(300)
  address?: string | null;

  @ApiPropertyOptional({ type: MapLocationDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => MapLocationDto)
  mapLocation?: MapLocationDto | null;
}

export class UpdateMerchantDto extends ApplyMerchantDto {
  @ApiPropertyOptional({ example: 'كريم حسن' })
  @IsOptional()
  @IsString()
  @Length(2, 80)
  declare contactName: string;
}
