import { Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { LegalService } from './legal.service';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Legal')
@ApiBearerAuth()
@Controller('legal')
export class LegalController {
  constructor(private readonly legal: LegalService) {}

  @Get('market-rules')
  @ApiOperation({
    summary: 'The market rules version and whether I accepted it',
    description: 'Screen 29, and the consent line on the login screen.',
  })
  marketRules(@CurrentUser() user: AuthUser) {
    return this.legal.marketRules(user);
  }

  @Post('market-rules/accept')
  @ApiOperation({ summary: 'Record that I accepted the current market rules; safe to call twice' })
  accept(@CurrentUser() user: AuthUser) {
    return this.legal.acceptMarketRules(user);
  }
}
