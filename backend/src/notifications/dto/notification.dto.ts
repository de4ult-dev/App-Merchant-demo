import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

import { NOTIFICATION_CATEGORIES } from '../../schemas/notification.schema';

export class NotificationsQueryDto {
  @ApiPropertyOptional({ enum: [...NOTIFICATION_CATEGORIES, 'all'], default: 'all' })
  @IsOptional()
  @IsIn([...NOTIFICATION_CATEGORIES, 'all'])
  category?: string;

  @ApiPropertyOptional({ default: false, description: 'Only the ones I have not read' })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  unreadOnly?: boolean;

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

export class ReadAllDto {
  @ApiPropertyOptional({ enum: NOTIFICATION_CATEGORIES, description: 'Mark only this category' })
  @IsOptional()
  @IsIn(NOTIFICATION_CATEGORIES)
  category?: string;
}
