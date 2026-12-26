import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Request } from 'express';

import { AuthService } from './auth.service';
import { Public } from '../common/decorators/public.decorator';
import { StrictLimit } from '../common/decorators/strict-limit.decorator';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import {
  DeviceDto,
  RefreshDto,
  RequestOtpDto,
  UpdateDeviceDto,
  UpdateMeDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import { AuthTokensDto, MeResponseDto } from './dto/auth-response.dto';
import { normalizeMobile } from './otp/otp.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @StrictLimit()
  @Post('otp/request')
  @ApiOperation({
    summary: 'Ask for a one-time login code',
    description:
      'Sends a code to the mobile number. In the demo the code is written to the server log ' +
      'and never returned in the response. A new request is refused for a cooldown period.',
  })
  @ApiResponse({ status: 201, schema: { example: { sent: true, mobile: '+201000000001', expiresInSeconds: 300, resendAfterSeconds: 60 } } })
  requestOtp(@Body() dto: RequestOtpDto) {
    return this.auth.requestOtp(dto.mobile);
  }

  @Public()
  @StrictLimit()
  @Post('otp/verify')
  @ApiOperation({
    summary: 'Sign in with the code',
    description:
      'Creates the account on first use, opens a device session, and returns an access ' +
      'token plus a refresh token.',
  })
  @ApiResponse({ status: 201, type: AuthTokensDto })
  verify(@Body() dto: VerifyOtpDto, @Req() request: Request) {
    return this.auth.verifyOtp(dto, request.ip ?? null);
  }

  @Public()
  @Post('refresh')
  @ApiOperation({ summary: 'Exchange a refresh token for a new pair (rotates the refresh token)' })
  @ApiResponse({ status: 201, type: AuthTokensDto })
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @ApiBearerAuth()
  @Post('logout')
  @ApiOperation({ summary: 'Sign out this device, or every device' })
  logout(@CurrentUser() user: AuthUser, @Body() dto: Partial<RefreshDto>) {
    return this.auth.logout(user.id, dto?.refreshToken);
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({
    summary: 'The current account and what it may do',
    description: 'The cheapest call for a client to decide which screens to show.',
  })
  @ApiResponse({ status: 200, type: MeResponseDto })
  me(@CurrentUser() user: AuthUser) {
    return this.auth.me(user.id);
  }

  @ApiBearerAuth()
  @Patch('me')
  @ApiOperation({ summary: 'Update the account name or email' })
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateMeDto) {
    return this.auth.updateMe(user.id, dto);
  }

  @ApiBearerAuth()
  @Get('devices')
  @ApiOperation({ summary: 'Phones signed in to this account' })
  devices(@CurrentUser() user: AuthUser) {
    return this.auth.listDevices(user.id);
  }

  @ApiBearerAuth()
  @Delete('devices/:deviceId')
  @ApiOperation({ summary: 'Sign a device out' })
  revokeDevice(@CurrentUser() user: AuthUser, @Param('deviceId') deviceId: string) {
    return this.auth.revokeDevice(user.id, deviceId);
  }

  @ApiBearerAuth()
  @Patch('devices/:deviceId')
  @ApiOperation({ summary: 'Register or clear the push token of a device' })
  updateDevice(
    @CurrentUser() user: AuthUser,
    @Param('deviceId') deviceId: string,
    @Body() dto: UpdateDeviceDto,
  ) {
    return this.auth.registerPushToken(user.id, deviceId, dto.pushToken ?? null);
  }

  @Public()
  @Get('mobile/normalize')
  @ApiOperation({ summary: 'Preview how a mobile number is stored', deprecated: true })
  normalize(@Req() request: Request) {
    return { mobile: normalizeMobile(String(request.query.mobile ?? '')) };
  }
}

export { DeviceDto };
