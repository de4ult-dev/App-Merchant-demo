import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsString, Matches } from 'class-validator';

export class MatchContactsDto {
  @ApiProperty({
    type: [String],
    description:
      'SHA-256 of each contact number, normalised and peppered exactly as the app does it. The numbers themselves never leave the phone.',
    example: ['3f7c1c0e9d1e5d9c2b3f4a5e6d7c8b9a0f1e2d3c4b5a69788796a5b4c3d2e1f0'],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(5000)
  @IsString({ each: true })
  @Matches(/^[a-f0-9]{64}$/i, { each: true, message: 'each hash must be a SHA-256 hex digest' })
  hashes: string[];
}
