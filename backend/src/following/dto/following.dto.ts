import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsNumber, IsOptional, Max, Min } from 'class-validator';

export class FollowModelDto {
  @ApiPropertyOptional({ example: 500, description: 'Tell me when it drops at least this much' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(1000000)
  alertThreshold?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  notify?: boolean;

  @ApiPropertyOptional({ default: false, description: 'Paused follows stay in the list but say nothing' })
  @IsOptional()
  @IsBoolean()
  paused?: boolean;
}

export class FollowBrandDto {
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  notify?: boolean;
}
