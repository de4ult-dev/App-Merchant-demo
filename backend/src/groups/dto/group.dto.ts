import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsISO8601, IsInt, IsMongoId, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class SendGroupMessageDto {
  @ApiPropertyOptional({
    example: 'حد عنده iPhone 15 Pro جديد؟',
    maxLength: 2000,
    description: 'Optional when the message carries images.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  body?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Keys from POST /api/chat/attachments. At most 4.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsString({ each: true })
  @MaxLength(300, { each: true })
  attachments?: string[];

  @ApiPropertyOptional({
    description: 'The id of the message this one answers (swipe to reply).',
  })
  @IsOptional()
  @IsMongoId()
  replyTo?: string;
}

export class GroupHistoryQueryDto {
  @ApiPropertyOptional({ default: 30, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 30;

  @ApiPropertyOptional({ description: 'The id of the oldest message you already have.' })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9a-fA-F]{24}$/, { message: 'before must be a message id' })
  before?: string;
}

export class GroupOverviewQueryDto {
  @ApiPropertyOptional({ description: 'Count unread from this time (ISO 8601) instead of the account\'s own read mark.' })
  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'since must be an ISO date' })
  since?: string;
}
