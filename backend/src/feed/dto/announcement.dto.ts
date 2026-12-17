import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsMongoId,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_STATUSES,
} from '../announcement.schema';

export class CreateAnnouncementDto {
  @ApiProperty({ example: 'تحديث أسعار السوق' })
  @IsString()
  @Length(3, 120)
  title: string;

  @ApiProperty({ example: 'الأسعار الجديدة سارية من بكرة الصبح.', maxLength: 5000 })
  @IsString()
  @Length(1, 5000)
  body: string;

  @ApiPropertyOptional({ enum: ANNOUNCEMENT_AUDIENCES, default: 'all' })
  @IsOptional()
  @IsIn(ANNOUNCEMENT_AUDIENCES)
  audience?: string;

  @ApiPropertyOptional({ enum: ANNOUNCEMENT_CATEGORIES, default: 'market' })
  @IsOptional()
  @IsIn(ANNOUNCEMENT_CATEGORIES)
  category?: string;

  @ApiPropertyOptional({ example: 'feed/cover-1.png', description: 'Storage key of the cover image' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  coverKey?: string;

  @ApiPropertyOptional({ type: [String], description: 'Phone models the article is about' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsMongoId({ each: true })
  models?: string[];
}

export class UpdateAnnouncementDto {
  @ApiPropertyOptional({ example: 'تحديث أسعار السوق' })
  @IsOptional()
  @IsString()
  @Length(3, 120)
  title?: string;

  @ApiPropertyOptional({ example: 'الأسعار الجديدة سارية من بكرة الصبح.' })
  @IsOptional()
  @IsString()
  @Length(1, 5000)
  body?: string;

  @ApiPropertyOptional({ enum: ANNOUNCEMENT_AUDIENCES })
  @IsOptional()
  @IsIn(ANNOUNCEMENT_AUDIENCES)
  audience?: string;

  @ApiPropertyOptional({ enum: ANNOUNCEMENT_CATEGORIES })
  @IsOptional()
  @IsIn(ANNOUNCEMENT_CATEGORIES)
  category?: string;

  @ApiPropertyOptional({ example: 'feed/cover-1.png' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  coverKey?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsMongoId({ each: true })
  models?: string[];
}

export class ListAnnouncementsQueryDto {
  @ApiPropertyOptional({ enum: [...ANNOUNCEMENT_STATUSES, 'all'], default: 'all' })
  @IsOptional()
  @IsIn([...ANNOUNCEMENT_STATUSES, 'all'])
  status?: string;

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

export class FeedQueryDto {
  @ApiPropertyOptional({ enum: [...ANNOUNCEMENT_CATEGORIES, 'all'], default: 'all' })
  @IsOptional()
  @IsIn([...ANNOUNCEMENT_CATEGORIES, 'all'])
  category?: string;

  @ApiPropertyOptional({ default: 20, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit: number = 20;

  @ApiPropertyOptional({ description: 'The id of the oldest announcement you already have.' })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9a-fA-F]{24}$/, { message: 'before must be an announcement id' })
  before?: string;
}
