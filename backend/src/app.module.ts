import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';

import { AppConfig } from './config/app-config';
import { AppConfigModule } from './config/app-config.module';
import { SecurityModule } from './common/security.module';
import { StorageModule } from './storage/storage.module';
import { AuthModule } from './auth/auth.module';
import { MerchantsModule } from './merchants/merchants.module';
import { AdminModule } from './admin/admin.module';
import { RequestsModule } from './requests/requests.module';
import { OffersModule } from './offers/offers.module';
import { ChatsModule } from './chats/chats.module';
import { RealtimeModule } from './realtime/realtime.module';
import { CatalogModule } from './catalog/catalog.module';
import { GroupsModule } from './groups/groups.module';
import { FeedModule } from './feed/feed.module';
import { SavedModule } from './saved/saved.module';
import { FollowingModule } from './following/following.module';
import { NotificationsModule } from './notifications/notifications.module';
import { MarketModule } from './market/market.module';
import { LegalModule } from './legal/legal.module';
import { SupportModule } from './support/support.module';
import { PresenceModule } from './presence/presence.module';
import { DistributorModule } from './distributor/distributor.module';
import { ContactsModule } from './contacts/contacts.module';
import { DigestModule } from './digest/digest.module';
import { SeedModule } from './seed/seed.module';
import { HealthController } from './app.controller';
import { BoardEventsModule } from './realtime/board-events';
import { StatsEventsModule } from './realtime/stats-events';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env'] }),
    AppConfigModule,
    MongooseModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (config: AppConfig) => ({
        uri: config.mongoUri,
        serverSelectionTimeoutMS: 10000,
      }),
    }),
    SecurityModule,
    StorageModule,
    AuthModule,
    MerchantsModule,
    AdminModule,
    RequestsModule,
    OffersModule,
    ChatsModule,
    RealtimeModule,
    StatsEventsModule,
    BoardEventsModule,
    CatalogModule,
    GroupsModule,
    FeedModule,
    SavedModule,
    FollowingModule,
    NotificationsModule,
    MarketModule,
    LegalModule,
    SupportModule,
    PresenceModule,
    DistributorModule,
    ContactsModule,
    DigestModule,
    SeedModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
