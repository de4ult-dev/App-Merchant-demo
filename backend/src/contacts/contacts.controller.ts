import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { ContactsService } from './contacts.service';
import { MatchContactsDto } from './dto/contacts.dto';
import { ChatsService } from '../chats/chats.service';
import { MerchantApprovedGuard } from '../common/guards/merchant-approved.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe';

@ApiTags('Contacts')
@ApiBearerAuth()
@Controller('contacts')
@UseGuards(MerchantApprovedGuard)
export class ContactsController {
  constructor(
    private readonly contacts: ContactsService,
    private readonly chats: ChatsService,
  ) {}

  @Post('match')
  @ApiOperation({
    summary: 'Who among my phone contacts is on the app',
    description:
      'The phone sends a hash per contact number, never the number. The server answers with the accounts that are ' +
      'approved merchants, and forgets the list. Names are not returned: the phone already knows what it saved ' +
      'each number as. Twelve syncs an hour per account.',
  })
  match(@CurrentUser() user: AuthUser, @Body() dto: MatchContactsDto) {
    return this.contacts.match(user.id, dto.hashes);
  }

  @Post(':userId/chat')
  @ApiOperation({
    summary: 'Open the private chat with a contact, creating it once',
    description: 'One thread per pair: if these two already talk, the same chat comes back with created: false.',
  })
  async chat(@CurrentUser() user: AuthUser, @Param('userId', new ParseObjectIdPipe('userId')) otherId: string) {
    await this.contacts.requireMerchant(otherId);
    return this.chats.openWith(user.id, otherId);
  }
}
