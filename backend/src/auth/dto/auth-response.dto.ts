import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UserDto {
  @ApiProperty() id: string;
  @ApiPropertyOptional({ nullable: true }) name: string | null;
  @ApiProperty() mobile: string;
  @ApiPropertyOptional({ nullable: true }) email: string | null;
  @ApiProperty({ enum: ['user', 'merchant', 'admin', 'super_admin'] }) role: string;
  @ApiPropertyOptional({ nullable: true, enum: ['under_review', 'approved', 'rejected', 'suspended'] })
  merchantStatus: string | null;
  @ApiProperty({ type: [String] }) permissions: string[];
  @ApiProperty() createdAt: Date;
}

export class PermissionsDto {
  @ApiProperty() canTrade: boolean;
  @ApiProperty() canPostRequests: boolean;
  @ApiProperty() canReviewMerchants: boolean;
  @ApiProperty() canManagePrices: boolean;
  @ApiProperty() canManageAnnouncements: boolean;
  @ApiProperty() canManageAdmins: boolean;
  @ApiProperty({ type: [String] }) adminPermissions: string[];
}

export class AuthTokensDto {
  @ApiProperty() accessToken: string;
  @ApiProperty() refreshToken: string;
  @ApiProperty({ example: 'Bearer' }) tokenType: string;
  @ApiProperty({ example: '15m', description: 'Access token lifetime.' }) expiresIn: string;
  @ApiProperty({ example: '30d', description: 'Refresh token lifetime.' }) refreshExpiresIn: string;
  @ApiProperty({ type: UserDto }) user: UserDto;
}

export class MeResponseDto {
  @ApiProperty({ type: UserDto }) user: UserDto;
  @ApiProperty({ type: PermissionsDto }) permissions: PermissionsDto;
}

export class DeviceDtoResponse {
  @ApiProperty() deviceId: string;
  @ApiPropertyOptional({ nullable: true }) label: string | null;
  @ApiProperty() platform: string;
  @ApiProperty() hasPushToken: boolean;
  @ApiPropertyOptional({ nullable: true }) lastActiveAt: Date | null;
  @ApiPropertyOptional({ nullable: true }) revokedAt: Date | null;
  @ApiProperty() current: boolean;
}
