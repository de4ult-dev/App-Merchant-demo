import { Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { PhoneModel, PhoneModelDocument } from '../../catalog/phone-model.schema';
import { mobileHashOf } from '../../common/mobile-hash';
import { DistributorPrice, DistributorPriceDocument } from '../../distributor/distributor-price.schema';
import { DistributorService } from '../../distributor/distributor.service';
import { PriceSnapshot, PriceSnapshotDocument } from '../../distributor/price-snapshot.schema';
import { Announcement, AnnouncementDocument } from '../../feed/announcement.schema';
import { GroupMessage, GroupMessageDocument } from '../../groups/group-message.schema';
import { MERCHANT_GROUP } from '../../groups/groups.service';
import { Chat, ChatDocument } from '../../schemas/chat.schema';
import { ChatRead, ChatReadDocument } from '../../schemas/chat-read.schema';
import { ModelFollow, ModelFollowDocument } from '../../schemas/follow.schema';
import { MarketPost, MarketPostDocument } from '../../schemas/market-post.schema';
import { MerchantProfile, MerchantProfileDocument } from '../../schemas/merchant-profile.schema';
import { Message, MessageDocument } from '../../schemas/message.schema';
import { Notification, NotificationDocument } from '../../schemas/notification.schema';
import { User, UserDocument } from '../../schemas/user.schema';
import { toWebp } from '../../storage/image';
import { STORAGE_SERVICE, StorageService } from '../../storage/storage.interface';
import { phonesPicture } from './demo-art';
import { DEMO_ADMINS, DEMO_ANNOUNCEMENTS, DEMO_CATALOG, DEMO_MERCHANTS } from './demo-data';
import {
  CHAT_BUYERS, CHAT_SCRIPTS, FIRST_NEW, MARKET_ALERTS, MARKET_CATALOG, MARKET_MERCHANTS, MARKET_MOVES, MARKET_NEWS, MARKET_OFFERS, ROOM_TALK,
} from './demo-market-data';
import { COLOUR_STEP, idFor, STORAGE_STEP } from './demo-seed.service';

const MINUTE = 60_000;
const DAY = 24 * 60;
/** Minutes between two lines of a private chat. */
const CHAT_PACE = 4;
/** Chats this fresh end on a line the merchant has not read. */
const UNREAD_WITHIN = 150;

interface NewRow {
  /** The row's own unique key, and what to write if it is not there yet. */
  where: Record<string, unknown>;
  fields: Record<string, unknown>;
}

/** The busy market on top of the first demo data. It only adds rows; what testers changed stays. */
@Injectable()
export class DemoMarketService {
  private now = Date.now();

  constructor(
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectModel(MerchantProfile.name) private readonly profiles: Model<MerchantProfileDocument>,
    @InjectModel(PhoneModel.name) private readonly phones: Model<PhoneModelDocument>,
    @InjectModel(DistributorPrice.name) private readonly prices: Model<DistributorPriceDocument>,
    @InjectModel(PriceSnapshot.name) private readonly snapshots: Model<PriceSnapshotDocument>,
    @InjectModel(MarketPost.name) private readonly posts: Model<MarketPostDocument>,
    @InjectModel(Chat.name) private readonly chats: Model<ChatDocument>,
    @InjectModel(Message.name) private readonly messages: Model<MessageDocument>,
    @InjectModel(ChatRead.name) private readonly reads: Model<ChatReadDocument>,
    @InjectModel(GroupMessage.name) private readonly room: Model<GroupMessageDocument>,
    @InjectModel(Announcement.name) private readonly news: Model<AnnouncementDocument>,
    @InjectModel(Notification.name) private readonly notifications: Model<NotificationDocument>,
    @InjectModel(ModelFollow.name) private readonly follows: Model<ModelFollowDocument>,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  async run(): Promise<void> {
    this.now = Date.now();
    const admin = await this.userId(DEMO_ADMINS[0].mobile);
    const platform = await this.userId(DistributorService.PLATFORM_SOURCE_MOBILE);
    const merchants = await this.merchants();
    const phones = await this.catalog(admin);
    await this.priceList(phones, platform, admin);
    await this.offers(merchants, phones);
    await this.roomTalk(merchants);
    await this.privateChats(merchants);
    await this.seedNews(admin, phones);
    await this.redrawCovers(admin);
    await this.alerts(merchants, phones);
  }

  private ago(minutes: number): Date {
    return new Date(this.now - minutes * MINUTE);
  }

  private async userId(mobile: string): Promise<Types.ObjectId> {
    const user = await this.users.findOne({ mobile }).select('_id').lean();
    if (!user) throw new Error('the first demo data has to be there before the market');
    return user._id as Types.ObjectId;
  }

  /** Adds the rows that are missing, in one trip to the database. */
  private async add(model: Model<any>, rows: NewRow[]): Promise<void> {
    if (!rows.length) return;
    await model.collection.bulkWrite(
      rows.map(({ where, fields }) => ({ updateOne: { filter: where, update: { $setOnInsert: fields }, upsert: true } })),
      { ordered: false },
    );
  }

  /** The first demo merchants from 0, and the new ones from FIRST_NEW. */
  private async merchants(): Promise<Map<number, Types.ObjectId>> {
    const since = this.ago(45 * DAY);
    await this.add(this.users, MARKET_MERCHANTS.map((m) => ({
      where: { mobile: m.mobile },
      fields: { _id: idFor(`user:${m.mobile}`), mobileHash: mobileHashOf(m.mobile), name: m.name, role: 'merchant', permissions: [], companyName: null, createdAt: since, updatedAt: since },
    })));
    const numbers = [
      ...DEMO_MERCHANTS.map((m, i) => [i, m.mobile] as const),
      ...MARKET_MERCHANTS.map((m, i) => [FIRST_NEW + i, m.mobile] as const),
    ];
    const found = await this.users.find({ mobile: { $in: numbers.map(([, mobile]) => mobile) } }).select('_id mobile').lean();
    const byMobile = new Map(found.map((user) => [user.mobile, user._id as Types.ObjectId]));
    const ids = new Map(numbers.map(([index, mobile]) => [index, byMobile.get(mobile)!]));

    await this.add(this.profiles, MARKET_MERCHANTS.map((m, i) => ({
      where: { user: ids.get(FIRST_NEW + i) },
      fields: {
        _id: idFor(`profile:${m.mobile}`), contactName: m.contactName, shopNameAr: m.shopNameAr, shopNameEn: null,
        commercialRegistryNumber: m.commercialRegistryNumber, taxCardNumber: null, governorate: m.governorate, area: m.area, address: m.address,
        status: 'approved', statusReason: null, identityDocument: 'commercial_registry', reviewedAt: this.ago(40 * DAY), createdAt: since, updatedAt: since,
      },
    })));
    return ids;
  }

  private async catalog(admin: Types.ObjectId): Promise<Map<string, Types.ObjectId>> {
    const at = this.ago(30 * DAY);
    await this.add(this.phones, MARKET_CATALOG.flatMap(({ brand, models }) => models.map((m) => ({
      where: { brand, modelName: m.modelName },
      fields: {
        _id: idFor(`model:${brand}|${m.modelName}`), aliases: m.aliases, releaseYear: m.releaseYear, colours: m.colours,
        specs: {
          screen: m.screen, chipset: m.chipset, ramGb: m.ramGb, storageOptionsGb: m.storages,
          batteryMah: m.batteryMah, mainCamera: m.mainCamera, os: m.os, network: m.network,
        },
        createdBy: admin, createdAt: at, updatedAt: at,
      },
    }))));
    const wanted = [...DEMO_CATALOG, ...MARKET_CATALOG].flatMap(({ brand, models }) => models.map((m) => ({ brand, modelName: m.modelName })));
    const found = await this.phones.find({ $or: wanted }).select('_id brand modelName').lean();
    return new Map(found.map((phone) => [`${phone.brand}|${phone.modelName}`, phone._id as Types.ObjectId]));
  }

  /** The platform's price for every colour and storage, and how the moving ones got there. */
  private async priceList(phones: Map<string, Types.ObjectId>, platform: Types.ObjectId, admin: Types.ObjectId) {
    const prices: NewRow[] = [];
    const snapshots: NewRow[] = [];
    for (const { brand, models } of MARKET_CATALOG) {
      for (const model of models) {
        const key = `${brand}|${model.modelName}`;
        const phoneModel = phones.get(key)!;
        const moved = MARKET_MOVES.find((one) => one.phone === key);
        model.colours.forEach((colour, c) => model.storages.forEach((storageGb, s) => {
          const price = Math.round((model.base * (1 + s * STORAGE_STEP) + c * COLOUR_STEP) / 50) * 50;
          const variant = { distributor: platform, phoneModel, colour, storageGb };
          prices.push({
            where: variant,
            fields: { sellingPrice: price, currency: 'EGP', note: 'سعر سوق موبايل', updatedBy: admin, createdAt: this.ago(30 * DAY), updatedAt: this.ago((moved?.hoursAgo ?? 30) * 60) },
          });
          if (!moved) return;
          // Newest first: today's move, then three older ones that lead to it.
          const before = price - moved.move;
          const path: [price: number, previousPrice: number, minutesAgo: number][] = [
            [price, before, moved.hoursAgo * 60],
            [before, before + 400, 6 * DAY],
            [before + 400, before + 1000, 12 * DAY],
            [before + 1000, before + 700, 21 * DAY],
          ];
          path.forEach(([now, previousPrice, minutesAgo], step) => {
            const at = this.ago(minutesAgo);
            snapshots.push({
              where: { _id: idFor(`market-snapshot:${key}:${colour}:${storageGb}:${step}`) },
              fields: { ...variant, price: now, previousPrice, currency: 'EGP', recordedAt: at, changedBy: admin, createdAt: at, updatedAt: at },
            });
          });
        }));
      }
    }
    await this.add(this.prices, prices);
    await this.add(this.snapshots, snapshots);
  }

  private async offers(merchants: Map<number, Types.ObjectId>, phones: Map<string, Types.ObjectId>) {
    await this.add(this.posts, MARKET_OFFERS.map((offer) => {
      const [brand, model] = offer.phone.split('|');
      const at = this.ago(offer.minutesAgo);
      const closedAt = offer.sold ? this.ago(offer.minutesAgo / 2) : null;
      return {
        where: { _id: idFor(`post:${offer.key}`) },
        fields: {
          merchant: merchants.get(offer.merchant), type: offer.type, phoneModel: phones.get(offer.phone) ?? null, brand, model,
          storage: offer.storage, colour: offer.colour, condition: offer.condition, quantity: offer.quantity, price: offer.price, currency: 'EGP',
          area: MARKET_MERCHANTS[offer.merchant - FIRST_NEW].area, notes: offer.notes, views: offer.views,
          status: offer.sold ? 'closed' : 'open', outcome: offer.sold ? 'sold' : null, outcomeUnits: offer.sold ? offer.quantity : null,
          buyerKind: offer.sold ? 'outside' : null, buyerMerchant: null, closedAt, createdAt: at, updatedAt: closedAt ?? at,
        },
      };
    }));
  }

  private async roomTalk(merchants: Map<number, Types.ObjectId>) {
    await this.add(this.room, ROOM_TALK.map(([merchant, body, minutesAgo, answers], index) => ({
      where: { _id: idFor(`market-room:${index}`) },
      fields: {
        group: MERCHANT_GROUP, sender: merchants.get(merchant), body, attachments: [],
        replyTo: answers === undefined ? null : idFor(`market-room:${answers}`),
        deletedForEveryone: false, deletedAt: null, deletedFor: [], createdAt: this.ago(minutesAgo),
      },
    })));
  }

  private async privateChats(merchants: Map<number, Types.ObjectId>) {
    const chats: NewRow[] = [];
    const messages: NewRow[] = [];
    const reads: NewRow[] = [];
    for (const { merchant, scripts } of CHAT_BUYERS) {
      const buyer = merchants.get(merchant)!;
      for (const [script, minutesAgo] of scripts) {
        const { offer, talk } = CHAT_SCRIPTS[script];
        const post = MARKET_OFFERS[offer];
        const seller = merchants.get(post.merchant)!;
        const chat = idFor(`market-chat:${merchant}:${script}`);
        const last = talk.length - 1;
        talk.forEach(([from, body], line) => {
          const at = minutesAgo + (last - line) * CHAT_PACE;
          const unread = line === last && from === 's' && minutesAgo < UNREAD_WITHIN;
          messages.push({
            where: { _id: idFor(`market-chat:${merchant}:${script}:${line}`) },
            fields: {
              chat, sender: from === 'b' ? buyer : seller, body, attachments: [], replyTo: null,
              deletedFor: [], deletedForEveryone: false, deletedAt: null,
              deliveredAt: unread ? null : this.ago(at - 1), readAt: unread ? null : this.ago(at - 1), createdAt: this.ago(at),
            },
          });
        });
        // The badge counts what came after this mark, so each side gets one.
        const waiting = talk[last][0] === 's' && minutesAgo < UNREAD_WITHIN;
        for (const user of [buyer, seller]) {
          const lastReadAt = this.ago(user === buyer && waiting ? minutesAgo + 1 : minutesAgo);
          reads.push({ where: { chat, user }, fields: { lastReadAt, createdAt: lastReadAt, updatedAt: lastReadAt } });
        }
        // No `request` field: its unique index is sparse, and a null would take a place in it.
        chats.push({
          where: { _id: chat },
          fields: {
            participants: [buyer, seller], post: idFor(`post:${post.key}`), kind: null, hiddenFor: [], pinnedBy: [], mutedBy: [],
            lastMessageAt: this.ago(minutesAgo), lastMessagePreview: talk[last][1],
            createdAt: this.ago(minutesAgo + talk.length * CHAT_PACE), updatedAt: this.ago(minutesAgo),
          },
        });
      }
    }
    await this.add(this.messages, messages);
    await this.add(this.reads, reads);
    await this.add(this.chats, chats);
  }

  private async cover(ground: string, owner: Types.ObjectId, count: number): Promise<string> {
    const image = await toWebp(await phonesPicture(ground, 1200, 675, count), 'image/png');
    const stored = await this.storage.put({ buffer: image.buffer, mimeType: image.mimeType, prefix: 'shop', ownerId: String(owner) });
    return stored.key;
  }

  private async seedNews(admin: Types.ObjectId, phones: Map<string, Types.ObjectId>) {
    const byName = new Map([...phones].map(([key, id]) => [key.split('|')[1], id]));
    for (const [index, item] of MARKET_NEWS.entries()) {
      const _id = idFor(`announcement:${item.key}`);
      if (await this.news.exists({ _id })) continue;
      const at = this.ago(item.hoursAgo * 60);
      await this.add(this.news, [{
        where: { _id },
        fields: {
          title: item.title, body: item.body, category: item.category, coverKey: await this.cover(item.cover, admin, 3 - (index % 3)),
          models: item.models.map((name) => byName.get(name)).filter(Boolean), audience: 'merchants', status: 'published',
          publishedAt: at, createdBy: admin, updatedBy: admin, createdAt: at, updatedAt: at,
        },
      }]);
    }
  }

  /** The first news had plain colours for covers. One that was edited since keeps its own. */
  private async redrawCovers(admin: Types.ObjectId) {
    for (const [index, item] of DEMO_ANNOUNCEMENTS.entries()) {
      const _id = idFor(`announcement:${item.key}`);
      const found = (await this.news.findById(_id).lean()) as any;
      if (!found || Math.abs(found.updatedAt - found.createdAt - 2 * 60 * MINUTE) > MINUTE) continue;
      const coverKey = await this.cover(`rgb(${item.cover.join(',')})`, admin, 3 - (index % 3));
      await this.news.collection.updateOne({ _id }, { $set: { coverKey } });
    }
  }

  private async alerts(merchants: Map<number, Types.ObjectId>, phones: Map<string, Types.ObjectId>) {
    const category = { market_post: 'offers', mention: 'mentions', price_change: 'prices', news: 'news' } as const;
    await this.add(this.notifications, MARKET_ALERTS.flatMap((alert, index) => alert.merchants.map((merchant) => {
      const at = this.ago(alert.minutesAgo);
      return {
        where: { _id: idFor(`market-alert:${index}:${merchant}`) },
        fields: {
          recipient: merchants.get(merchant), type: alert.type, category: category[alert.type], followed: alert.type !== 'news',
          title: alert.title, body: alert.body,
          data: {
            ...(alert.offer === undefined ? {} : { postId: String(idFor(`post:${MARKET_OFFERS[alert.offer].key}`)) }),
            ...(alert.phone ? { phoneModelId: String(phones.get(alert.phone)) } : {}),
            ...(alert.news ? { announcementId: String(idFor(`announcement:${alert.news}`)) } : {}),
          },
          readAt: null, createdAt: at, updatedAt: at,
        },
      };
    })));
    // Whoever is told about a price follows the phone.
    await this.add(this.follows, MARKET_ALERTS.filter((alert) => alert.phone).flatMap((alert) => alert.merchants.map((merchant) => ({
      where: { merchant: merchants.get(merchant), phoneModel: phones.get(alert.phone!) },
      fields: { alertThreshold: null, notify: true, paused: false, createdAt: this.ago(10 * DAY), updatedAt: this.ago(10 * DAY) },
    }))));
  }
}
