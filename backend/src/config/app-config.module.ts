import { Global, Module } from '@nestjs/common';
import { AppConfig } from './app-config';
import { IndexSyncService } from './index-sync.service';

@Global()
@Module({
  providers: [AppConfig, IndexSyncService],
  exports: [AppConfig, IndexSyncService],
})
export class AppConfigModule {}
