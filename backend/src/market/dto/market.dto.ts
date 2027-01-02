import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { CONDITIONS } from '../../common/constants';
import { BUYER_KINDS, POST_OUTCOMES, POST_TYPES } from '../../schemas/market-post.schema';

export class CreatePostDto {
  @ApiProperty({ enum: POST_TYPES, example: 'sale' })
  @IsIn(POST_TYPES)
  type: string;

  @ApiPropertyOptional({ example: '65f0c1a2b3c4d5e6f7081920', description: 'Pick a model from the price list' })
  @IsOptional()
  @IsMongoId()
  phoneModelId?: string;

  /** Ignored: the brand and model are read from the catalog model the post names. */
  @ApiPropertyOptional({ example: 'Samsung', description: 'Ignored - taken from the catalog model' })
  @IsOptional()
  @IsString()
  @Length(2, 60)
  brand?: string;

  @ApiPropertyOptional({ example: 'Galaxy A55', description: 'Ignored - taken from the catalog model' })
  @IsOptional()
  @IsString()
  @Length(1, 80)
  model?: string;

  @ApiPropertyOptional({ example: '8/256' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  storage?: string;

  @ApiPropertyOptional({ example: 'كحلي' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  colour?: string;

  @ApiPropertyOptional({ enum: CONDITIONS, example: 'new' })
  @IsOptional()
  @IsIn(CONDITIONS)
  condition?: string;

  @ApiPropertyOptional({ example: 10, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  quantity?: number;

  @ApiPropertyOptional({ example: 24600, nullable: true, description: 'Left out when the price is to be agreed' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price?: number | null;

  @ApiPropertyOptional({ example: 'مدينة نصر' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  area?: string;

  @ApiPropertyOptional({ example: 'فاتورة من الشركة' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class UpdatePostDto {
  @ApiPropertyOptional({ example: 24000, nullable: true, description: 'null takes the price off' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  price?: number | null;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  quantity?: number;

  @ApiPropertyOptional({ enum: CONDITIONS })
  @IsOptional()
  @IsIn(CONDITIONS)
  condition?: string;

  @ApiPropertyOptional({ example: 'كحلي' })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  colour?: string;

  @ApiPropertyOptional({ example: 'مدينة نصر' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  area?: string;

  @ApiPropertyOptional({ example: 'فاتورة من الشركة' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

export class PostsQueryDto {
  @ApiPropertyOptional({ enum: [...POST_TYPES, 'all'], default: 'all' })
  @IsOptional()
  @IsIn([...POST_TYPES, 'all'])
  type?: string;

  @ApiPropertyOptional({ example: 'Samsung' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  brand?: string;

  @ApiPropertyOptional({ enum: ['open', 'closed', 'all'], default: 'open', description: 'Which posts to return. The feed is open posts only unless a caller asks for closed ones too.' })
  @IsOptional()
  @IsIn(['open', 'closed', 'all'])
  status?: string;

  @ApiPropertyOptional({ example: 'A55', description: 'Matches brand and model' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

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

export class ClosePostDto {
  @ApiProperty({ enum: POST_OUTCOMES, example: 'sold' })
  @IsIn(POST_OUTCOMES)
  result: string;

  @ApiPropertyOptional({ example: 2, description: 'How many units it covered' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000)
  units?: number;

  @ApiPropertyOptional({ enum: BUYER_KINDS, example: 'app_merchant' })
  @IsOptional()
  @IsIn(BUYER_KINDS)
  buyerKind?: string;

  @ApiPropertyOptional({ example: '65f0c1a2b3c4d5e6f7081920', description: 'When buyerKind is merchant' })
  @IsOptional()
  @IsMongoId()
  buyerMerchantId?: string;
}
