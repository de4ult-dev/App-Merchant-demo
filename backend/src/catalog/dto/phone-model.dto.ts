import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { emptyToNull } from '../../common/utils/transforms';

export class PhoneSpecsDto {
  @ApiPropertyOptional({ example: '6.1 inch LTPO OLED, 120Hz' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(120)
  screen?: string | null;

  @ApiPropertyOptional({ example: 'Apple A17 Pro' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(120)
  chipset?: string | null;

  @ApiPropertyOptional({ example: 8 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(256)
  ramGb?: number | null;

  @ApiPropertyOptional({ example: [128, 256, 512], type: [Number] })
  @IsOptional()
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(8192, { each: true })
  storageOptionsGb?: number[];

  @ApiPropertyOptional({ example: 3274 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(30000)
  batteryMah?: number | null;

  @ApiPropertyOptional({ example: '48MP + 12MP + 12MP' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(120)
  mainCamera?: string | null;

  @ApiPropertyOptional({ example: 'iOS 17' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(60)
  os?: string | null;

  @ApiPropertyOptional({ example: '5G' })
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(60)
  network?: string | null;
}

export class CreatePhoneModelDto {
  @ApiProperty({ example: 'Apple' })
  @IsString()
  @Length(2, 60)
  brand: string;

  @ApiProperty({ example: 'iPhone 15 Pro' })
  @IsString()
  @Length(1, 80)
  model: string;

  @ApiPropertyOptional({ example: ['ايفون 15 برو'], type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  aliases?: string[];

  @ApiPropertyOptional({ example: 2023 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1990)
  @Max(2100)
  releaseYear?: number | null;

  @ApiPropertyOptional({ type: PhoneSpecsDto })
  @IsOptional()
  @Type(() => PhoneSpecsDto)
  specs?: PhoneSpecsDto;

  @ApiPropertyOptional({ type: [String], example: ['كحلي', 'أبيض'], description: 'The colours the model comes in' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(30, { each: true })
  colours?: string[];
}

export class UpdatePhoneModelDto extends PartialType(CreatePhoneModelDto) {}

export class SearchPhoneModelsQueryDto {
  @ApiPropertyOptional({ example: 'ايفون', description: 'Matches brand, model and aliases.' })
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

export class CompareQueryDto {
  @ApiProperty({ example: 'id1,id2', description: 'Two or three phone model ids.' })
  @IsString()
  ids: string;
}

export class ListPhoneModelsQueryDto extends SearchPhoneModelsQueryDto {}
