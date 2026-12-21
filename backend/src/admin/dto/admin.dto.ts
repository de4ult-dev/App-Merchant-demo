import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { ADMIN_PERMISSIONS, MERCHANT_STATUSES } from '../../common/constants';

export class ListMerchantsQueryDto {
  @ApiPropertyOptional({
    enum: [...MERCHANT_STATUSES, 'all'],
    default: 'under_review',
  })
  @IsOptional()
  @IsIn([...MERCHANT_STATUSES, 'all'])
  status?: string;

  @ApiPropertyOptional({
    example: 'كريم',
    description: 'Matches the shop or contact name, area, governorate, registry number, or the mobile (3+ digits).',
  })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;
}

export class ReasonDto {
  @ApiProperty({
    example: 'No shop address on the profile',
    description: 'Shown to the merchant. Required, so the merchant knows what to fix.',
  })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(2, 500)
  reason: string;
}

export class CreateAdminDto {
  @ApiProperty({ example: '+201000000010', description: 'The mobile number the admin signs in with.' })
  @IsString()
  @MaxLength(20)
  mobile: string;

  @ApiPropertyOptional({ example: 'Mona Adel' })
  @IsOptional()
  @IsString()
  @Length(2, 80)
  name?: string;

  @ApiProperty({ enum: ADMIN_PERMISSIONS, isArray: true, example: ['merchant_reviews'] })
  @IsArray()
  @IsIn(ADMIN_PERMISSIONS, { each: true })
  permissions: string[];
}

export class UpdateAdminPermissionsDto {
  @ApiProperty({ enum: ADMIN_PERMISSIONS, isArray: true, example: ['prices', 'announcements'] })
  @IsArray()
  @IsIn(ADMIN_PERMISSIONS, { each: true })
  permissions: string[];
}
