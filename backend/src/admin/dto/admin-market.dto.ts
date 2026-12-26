import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsMongoId, IsOptional } from 'class-validator';

import { PostsQueryDto } from '../../market/dto/market.dto';

export class AdminPostsQueryDto extends PostsQueryDto {
  @ApiPropertyOptional({ example: '65f0c1a2b3c4d5e6f7081920', description: "One merchant's offers (merchant page id)" })
  @IsOptional()
  @IsMongoId({ message: 'merchant must be a merchant id' })
  merchant?: string;
}
