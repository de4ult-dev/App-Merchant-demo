import { Global, Module } from '@nestjs/common';

import { PresenceService } from './presence.service';

/** Global so the socket gateway writes it and the group screen reads it, with no cycle. */
@Global()
@Module({
  providers: [PresenceService],
  exports: [PresenceService],
})
export class PresenceModule {}
