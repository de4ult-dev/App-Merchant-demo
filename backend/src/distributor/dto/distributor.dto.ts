import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

import { emptyToNull, trimUpper } from '../../common/utils/transforms';

export class SetSellingPriceDto {
  @ApiProperty({
    example: 52500,
    description: 'The price the distributor sells at. Not a wholesale price.',
  })
  @Type(() => Number)
  @IsNumber()
  @Min(0, { message: 'sellingPrice cannot be negative' })
  @Max(100000000)
  sellingPrice: number;

  @ApiPropertyOptional({ example: 'EGP', default: 'EGP' })
  @IsOptional()
  @Transform(emptyToNull)
  @Transform(trimUpper)
  @IsString()
  @Length(3, 3, { message: 'currency must be a 3-letter code' })
  currency?: string | null;

  @ApiPropertyOptional({ example: 'سعر البيع للمستخدم النهائي' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(300)
  note?: string | null;

  @ApiPropertyOptional({ example: 'كحلي', description: 'The variant colour; omit for a model-level price' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(30)
  colour?: string | null;

  @ApiPropertyOptional({ example: 256, description: 'The variant storage in GB; omit for a model-level price' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4096)
  storageGb?: number | null;
}

export class SellingPriceVariantQueryDto {
  @ApiPropertyOptional({ example: 'كحلي' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  colour?: string;

  @ApiPropertyOptional({ example: 256 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4096)
  storageGb?: number;
}

export class CreateDistributorDto {
  @ApiProperty({ example: '+201000000050', description: 'The mobile the distributor signs in with.' })
  @IsString()
  @MaxLength(20)
  mobile: string;

  @ApiProperty({ example: 'الموزع الرئيسي للهواتف' })
  @IsString()
  @Length(2, 120)
  companyName: string;
}

export class AdminSellingPriceQueryDto {
  @ApiPropertyOptional({ description: 'Only selling prices from this distributor id.' })
  @IsOptional()
  @IsString()
  @MaxLength(24)
  distributorId?: string;

  @ApiPropertyOptional({ description: 'Only selling prices for this phone model id.' })
  @IsOptional()
  @IsString()
  @MaxLength(24)
  phoneModelId?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 50, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 50;
}

export class MarketQueryDto {
  @ApiPropertyOptional({ example: 'ايفون' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional({ example: 'Apple' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  brand?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 20, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;
}

export class ChangesQueryDto {
  @ApiPropertyOptional({ enum: ['all', 'up', 'down'], default: 'all' })
  @IsOptional()
  @IsIn(['all', 'up', 'down'])
  direction?: string;

  @ApiPropertyOptional({ example: '2026-12-17', description: 'Day to report, defaults to today' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

export class HistoryQueryDto {
  @ApiPropertyOptional({ default: 30, maximum: 365 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  days?: number;
}

export class AdminPriceBoardQueryDto {
  @ApiPropertyOptional({ example: 'galaxy', description: 'Matches brand, model and aliases.' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  @ApiPropertyOptional({ example: 'Samsung' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  brand?: string;

  @ApiPropertyOptional({ description: 'Only models with no platform price yet.' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  unpriced?: boolean;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @ApiPropertyOptional({ default: 20, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;
}
