import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { CONDITIONS, REQUEST_STATUSES } from '../../common/constants';
import { emptyToNull, trimUpper } from '../../common/utils/transforms';

export class CreateRequestDto {
  @ApiPropertyOptional({ example: 'Apple', description: 'Empty means any brand.' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(60)
  brand?: string | null;

  @ApiPropertyOptional({ example: 'iPhone 14 Pro' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(60)
  model?: string | null;

  @ApiPropertyOptional({ example: '128GB' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(20)
  storage?: string | null;

  @ApiPropertyOptional({ enum: CONDITIONS, description: 'Empty means either condition.' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsIn(CONDITIONS)
  condition?: string | null;

  @ApiPropertyOptional({ example: 1, minimum: 1, maximum: 1000, default: 1 })
  @IsOptional()
  @Transform(emptyToNull)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  quantity?: number | null;

  @ApiPropertyOptional({ example: 30000, description: 'Guidance for merchants, not a hard budget.' })
  @IsOptional()
  @Transform(emptyToNull)
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10000000)
  priceHint?: number | null;

  @ApiPropertyOptional({ example: 'EGP', default: 'EGP' })
  @IsOptional()
  @Transform(emptyToNull)
  @Transform(trimUpper)
  @IsString()
  @Length(3, 3, { message: 'currency must be a 3-letter code' })
  currency?: string | null;

  @ApiPropertyOptional({ example: 'Any colour, Cairo delivery' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}

export class ListRequestsQueryDto {
  @ApiPropertyOptional({ enum: [...REQUEST_STATUSES, 'all'] })
  @IsOptional()
  @IsIn([...REQUEST_STATUSES, 'all'])
  status?: string;

  @ApiPropertyOptional({ example: 'apple' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  brand?: string;

  @ApiPropertyOptional({ example: 'iphone' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  model?: string;

  @ApiPropertyOptional({ enum: CONDITIONS })
  @IsOptional()
  @IsIn(CONDITIONS)
  condition?: string;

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

export class PickOfferDto {
  @ApiPropertyOptional({ example: '6b2279e0af890c0c1ffce8e2' })
  @IsString()
  @Matches(/^[0-9a-fA-F]{24}$/, { message: 'offerId is not a valid id' })
  offerId: string;
}
