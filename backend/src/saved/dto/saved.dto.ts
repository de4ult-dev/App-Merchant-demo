import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

import { SAVED_KINDS } from '../../schemas/saved-item.schema';

export class SavedQueryDto {
  @ApiPropertyOptional({ enum: [...SAVED_KINDS, 'all'], default: 'all' })
  @IsOptional()
  @IsIn([...SAVED_KINDS, 'all'])
  kind?: string;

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
