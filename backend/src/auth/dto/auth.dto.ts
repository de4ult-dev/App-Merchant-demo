import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

import { DEVICE_PLATFORMS, DevicePlatform } from '../../common/constants';

export class DeviceDto {
  @ApiPropertyOptional({
    example: 'pixel-7-ahmed',
    description: 'A stable id the app keeps for this phone. Reused on every login.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceId?: string;

  @ApiPropertyOptional({ example: 'Pixel 7' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string;

  @ApiPropertyOptional({ enum: DEVICE_PLATFORMS, example: 'android' })
  @IsOptional()
  @IsIn(DEVICE_PLATFORMS)
  platform?: DevicePlatform;

  @ApiPropertyOptional({ description: 'FCM registration token, for push notifications.' })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  pushToken?: string;
}

export class RequestOtpDto {
  @ApiProperty({ example: '+201000000001', description: 'The login mobile number.' })
  @IsString()
  @MaxLength(20)
  mobile: string;
}

export class VerifyOtpDto {
  @ApiProperty({ example: '+201000000001' })
  @IsString()
  @MaxLength(20)
  mobile: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Matches(/^\d{4,8}$/, { message: 'code must be 4 to 8 digits' })
  code: string;

  @ApiPropertyOptional({
    example: 'Ahmed Essam',
    description: 'Used only when this mobile signs in for the first time.',
  })
  @IsOptional()
  @IsString()
  @Length(2, 80)
  name?: string;

  @ApiPropertyOptional({ type: DeviceDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DeviceDto)
  device?: DeviceDto;
}

export class RefreshDto {
  @ApiProperty({ description: 'The refresh token from the last login or refresh.' })
  @IsString()
  @MinLength(10)
  refreshToken: string;
}

export class UpdateMeDto {
  @ApiPropertyOptional({ example: 'Ahmed Essam' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? null : value))
  @IsString()
  @Length(2, 80)
  name?: string | null;

  @ApiPropertyOptional({ example: 'ahmed@example.com' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? null : value))
  @IsEmail({}, { message: 'email is not valid' })
  @MaxLength(160)
  email?: string | null;
}

export class UpdateDeviceDto {
  @ApiPropertyOptional({ description: 'New FCM token for this device.' })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  pushToken?: string;

  @ApiPropertyOptional({ example: 'Pixel 7 Pro' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  label?: string;
}

export class AdminPermissionsDto {
  @ApiProperty({ enum: ['prices', 'announcements', 'merchant_reviews'], isArray: true })
  @IsArray()
  @IsIn(['prices', 'announcements', 'merchant_reviews'], { each: true })
  permissions: string[];
}
