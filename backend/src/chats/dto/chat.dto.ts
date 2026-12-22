import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class SendMessageDto {
  @ApiPropertyOptional({
    example: 'Hi, can you deliver tomorrow morning?',
    maxLength: 2000,
    description: 'Optional when the message carries images.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  body?: string;

  @ApiPropertyOptional({
    type: [String],
    example: ['chat/6b2281616a0dea147d283a7e/m9x2k1ab.png'],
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

export class HistoryQueryDto {
  @ApiPropertyOptional({ default: 30, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 30;

  @ApiPropertyOptional({
    description: 'The id of the oldest message you already have. Omit for the latest page.',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9a-fA-F]{24}$/, { message: 'before must be a message id' })
  before?: string;
}

export class DeleteMessageDto {
  @ApiPropertyOptional({
    default: false,
    description:
      'false removes the message from my copy only; true clears it for both sides and leaves a marker in the thread.',
  })
  @IsOptional()
  @IsBoolean()
  forEveryone?: boolean;
}

export class ToggleDto {
  @ApiPropertyOptional({ default: true, description: 'true turns it on, false turns it off.' })
  @IsOptional()
  @IsBoolean()
  value?: boolean;
}
