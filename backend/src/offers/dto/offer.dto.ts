import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { CONDITIONS } from '../../common/constants';
import { emptyToNull, trimUpper } from '../../common/utils/transforms';

export class CreateOfferDto {
  @ApiProperty({ example: 31500, description: 'Required. The only required field.' })
  @Type(() => Number)
  @IsNumber()
  @Min(0, { message: 'price cannot be negative' })
  @Max(10000000)
  price: number;

  @ApiPropertyOptional({ example: 'EGP', description: "Defaults to the request's currency." })
  @IsOptional()
  @Transform(emptyToNull)
  @Transform(trimUpper)
  @IsString()
  @Length(3, 3, { message: 'currency must be a 3-letter code' })
  currency?: string | null;

  @ApiPropertyOptional({ enum: CONDITIONS, description: "Defaults to the request's condition." })
  @IsOptional()
  @IsIn(CONDITIONS)
  condition?: string;

  @ApiPropertyOptional({ example: '3 months shop warranty' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(60)
  warranty?: string | null;

  @ApiPropertyOptional({ example: 5, minimum: 0, maximum: 365 })
  @IsOptional()
  @Transform(emptyToNull)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  deliveryTimeDays?: number | null;

  @ApiPropertyOptional({ example: '90% battery, box included' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}

export class UpdateOfferDto {
  @ApiPropertyOptional({ example: 19500 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(10000000)
  price?: number;

  @ApiPropertyOptional({ example: 'EGP' })
  @IsOptional()
  @Transform(emptyToNull)
  @Transform(trimUpper)
  @IsString()
  @Length(3, 3)
  currency?: string | null;

  @ApiPropertyOptional({ enum: CONDITIONS })
  @IsOptional()
  @IsIn(CONDITIONS)
  condition?: string;

  @ApiPropertyOptional({ example: '6 months shop warranty' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(60)
  warranty?: string | null;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @Transform(emptyToNull)
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  deliveryTimeDays?: number | null;

  @ApiPropertyOptional({ example: 'second thoughts on the price' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}
