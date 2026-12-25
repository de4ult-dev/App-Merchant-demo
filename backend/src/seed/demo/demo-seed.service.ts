import { Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash } from 'crypto';
import { Model, Types } from 'mongoose';
import sharp from 'sharp';

import { User, UserDocument } from '../../schemas/user.schema';
import { MerchantProfile, MerchantProfileDocument } from '../../schemas/merchant-profile.schema';
import { PhoneModel, PhoneModelDocument } from '../../catalog/phone-model.schema';
import { DistributorPrice, DistributorPriceDocument } from '../../distributor/distributor-price.schema';
import { DistributorService } from '../../distributor/distributor.service';
import { PriceSnapshot, PriceSnapshotDocument } from '../../distributor/price-snapshot.schema';
import { PhoneRequest, PhoneRequestDocument } from '../../schemas/phone-request.schema';
import { Offer, OfferDocument } from '../../schemas/offer.schema';
import { Chat, ChatDocument } from '../../schemas/chat.schema';
import { Message, MessageDocument } from '../../schemas/message.schema';
import { MarketPost, MarketPostDocument } from '../../schemas/market-post.schema';
import { Announcement, AnnouncementDocument } from '../../feed/announcement.schema';
import { SavedItem, SavedItemDocument } from '../../schemas/saved-item.schema';
import { BrandFollow, BrandFollowDocument, ModelFollow, ModelFollowDocument } from '../../schemas/follow.schema';
import { Notification, NotificationDocument } from '../../schemas/notification.schema';
import { SupportMessage, SupportMessageDocument } from '../../schemas/support-message.schema';
import { LegalAcceptance, LegalAcceptanceDocument } from '../../schemas/legal-acceptance.schema';
import { GroupMessage, GroupMessageDocument } from '../../groups/group-message.schema';
import { MERCHANT_GROUP } from '../../groups/groups.service';
import { STORAGE_SERVICE, StorageService } from '../../storage/storage.interface';
import { toWebp } from '../../storage/image';
import { EnsureSuperAdmin } from '../ensure-super-admin';
import {
  DEMO_ADMINS,
  DEMO_ANNOUNCEMENTS,
  DEMO_BUYERS,
  DEMO_CATALOG,
  DEMO_DISTRIBUTORS,
  DEMO_MERCHANTS,
} from './demo-data';

const HOUR = 60 * 60 * 1000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR);

/** A stable id per demo row, so running the seed twice lands on the same documents. */
function idFor(key: string): Types.ObjectId {
  return new Types.ObjectId(createHash('md5').update(`souq-demo:${key}`).digest('hex').slice(0, 24));
}

/** A two-second voice note that really plays: an 8 kHz mono WAV, which the sniffer accepts. */
function voiceNoteWav(seconds = 2, frequency = 220): Buffer {
  const rate = 8000;
  const samples = Math.floor(seconds * rate);
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i += 1) {
    const fade = 1 - i / samples;
    buffer.writeInt16LE(Math.round(7000 * fade * Math.sin((2 * Math.PI * frequency * i) / rate)), 44 + i * 2);
  }
  return buffer;
}

/** A plain coloured picture, standing in for a photo a merchant took. */
async function picture(rgb: [number, number, number], width = 900, height = 1200): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } },
  })
    .png()
    .toBuffer();
}

interface SeedRequest {
  key: string;
  buyer: number;
  brand: string;
  model: string;
  storage: string;
  condition: 'new' | 'used';
  quantity: number;
  priceHint: number;
  notes: string;
  status: 'open' | 'closed' | 'cancelled';
  offers: {
    merchant: number;
    price: number;
    condition: 'new' | 'used';
    warranty: string;
    deliveryTimeDays: number;
    notes: string;
    won?: boolean;
  }[];
  /** The conversation that followed a pick, oldest first. */
  chat?: { from: 'buyer' | 'merchant'; body: string; image?: [number, number, number]; voice?: boolean }[];
}

const REQUESTS: SeedRequest[] = [
  {
    key: 'iphone15-used',
    buyer: 0,
    brand: 'Apple',
    model: 'iPhone 15',
    storage: '256GB',
    condition: 'used',
    quantity: 1,
    priceHint: 40000,
    notes: 'مستعمل حالة زي الجديد، البطارية فوق 90%، ومحتاج الضمان لو موجود.',
    status: 'open',
    offers: [
      { merchant: 0, price: 39500, condition: 'used', warranty: 'ضمان المحل 3 شهور', deliveryTimeDays: 2, notes: 'جهاز نضيف جدًا، العلبة والكابل موجودين.' },
      { merchant: 1, price: 38900, condition: 'used', warranty: 'ضمان المحل 6 شهور', deliveryTimeDays: 1, notes: 'بطارية 93%، فحص كامل قبل التسليم.' },
      { merchant: 2, price: 41500, condition: 'new', warranty: 'ضمان الوكيل سنة', deliveryTimeDays: 3, notes: 'جديد سيلد، سعر المصنع.' },
    ],
  },
  {
    key: 's24-ultra-new',
    buyer: 1,
    brand: 'Samsung',
    model: 'Galaxy S24 Ultra',
    storage: '512GB',
    condition: 'new',
    quantity: 1,
    priceHint: 54000,
    notes: 'سيلد، نسخة مصرية، ومعايا فاتورة لو محتاج.',
    status: 'open',
    offers: [
      { merchant: 0, price: 53500, condition: 'new', warranty: 'ضمان الوكيل سنة', deliveryTimeDays: 2, notes: 'فاتورة ضريبية مع الجهاز.' },
      { merchant: 3, price: 52900, condition: 'new', warranty: 'ضمان الوكيل سنة', deliveryTimeDays: 1, notes: 'أرخص سعر في السوق النهارده.' },
      { merchant: 4, price: 54200, condition: 'new', warranty: 'ضمان الوكيل سنة', deliveryTimeDays: 1, notes: 'توصيل نفس اليوم داخل القاهرة.' },
    ],
  },
  {
    key: 'redmi-bulk',
    buyer: 2,
    brand: 'Xiaomi',
    model: 'Redmi Note 13',
    storage: '128GB',
    condition: 'new',
    quantity: 3,
    priceHint: 8000,
    notes: 'محتاجة 3 أجهزة لمكتب، أي لون متاح.',
    status: 'open',
    offers: [
      { merchant: 1, price: 7900, condition: 'new', warranty: 'ضمان الوكيل سنة', deliveryTimeDays: 2, notes: 'سعر الجملة لـ3 أجهزة.' },
      { merchant: 5, price: 8100, condition: 'new', warranty: 'ضمان المحل سنة', deliveryTimeDays: 1, notes: 'الثلاثة أسود، متوفرين حالًا.' },
    ],
  },
  {
    key: 'a55-two',
    buyer: 3,
    brand: 'Samsung',
    model: 'Galaxy A55',
    storage: '256GB',
    condition: 'new',
    quantity: 2,
    priceHint: 12000,
    notes: 'واحد لي وواحد لمراتي، ياريت نفس اللون.',
    status: 'open',
    offers: [
      { merchant: 0, price: 11900, condition: 'new', warranty: 'ضمان الوكيل سنة', deliveryTimeDays: 2, notes: 'الاتنين أزرق، سيلد.' },
      { merchant: 2, price: 12100, condition: 'new', warranty: 'ضمان الوكيل سنة', deliveryTimeDays: 1, notes: 'متوفر أزرق وأسود.' },
      { merchant: 4, price: 11850, condition: 'new', warranty: 'ضمان المحل سنة', deliveryTimeDays: 3, notes: 'أرخص سعر لاتنين مع بعض.' },
    ],
  },
  {
    key: 'iphone13-used',
    buyer: 4,
    brand: 'Apple',
    model: 'iPhone 13',
    storage: '128GB',
    condition: 'used',
    quantity: 1,
    priceHint: 28000,
    notes: 'أي لون، المهم البطارية تكون كويسة.',
    status: 'open',
    offers: [
      { merchant: 3, price: 27500, condition: 'used', warranty: 'ضمان المحل 3 شهور', deliveryTimeDays: 2, notes: 'بطارية 88%، خدش صغير في الضهر.' },
      { merchant: 5, price: 28200, condition: 'used', warranty: 'ضمان المحل 6 شهور', deliveryTimeDays: 1, notes: 'حالة 95%، بدون خدوش.' },
    ],
  },
  {
    key: 's24-picked',
    buyer: 0,
    brand: 'Samsung',
    model: 'Galaxy S24',
    storage: '256GB',
    condition: 'new',
    quantity: 1,
    priceHint: 37000,
    notes: 'محتاجه النهارده لو ممكن.',
    status: 'closed',
    offers: [
      { merchant: 1, price: 36500, condition: 'new', warranty: 'ضمان الوكيل سنة', deliveryTimeDays: 1, notes: 'متوفر أسود، أقدر أسلّمه بكرة الصبح.', won: true },
      { merchant: 4, price: 37200, condition: 'new', warranty: 'ضمان الوكيل سنة', deliveryTimeDays: 2, notes: 'متوفر بكل الألوان.' },
    ],
    chat: [
      { from: 'buyer', body: 'تمام، أنا موافق على 36,500. إمتى تقدر تسلّمه؟' },
      { from: 'merchant', body: 'بكرة الصبح قبل 12، لو تحب أبعتهالك مع مندوب.', image: [40, 60, 120] },
      { from: 'merchant', body: '', voice: true },
      { from: 'buyer', body: 'سمعت الرسالة، تمام. العنوان: مدينة نصر، عباس العقاد، برج 14.' },
    ],
  },
  {
    key: 'a05-picked',
    buyer: 1,
    brand: 'Samsung',
    model: 'Galaxy A05',
    storage: '64GB',
    condition: 'new',
    quantity: 2,
    priceHint: 4600,
    notes: 'جهازين للأولاد، مش مشكلة أي لون.',
    status: 'closed',
    offers: [
      { merchant: 5, price: 4300, condition: 'new', warranty: 'ضمان المحل سنة', deliveryTimeDays: 2, notes: 'الاتنين أسود، سعر خاص.' },
      { merchant: 2, price: 4450, condition: 'new', warranty: 'ضمان الوكيل سنة', deliveryTimeDays: 1, notes: 'متوفر أخضر.' },
    ],
    chat: [
      { from: 'buyer', body: 'اتفقنا على 4,300 للجهاز. تحب أحوّل الفلوس إزاي؟' },
      { from: 'merchant', body: 'كاش عند التسليم أحسن، وأنا هبعتلك بكرة.' },
    ],
  },
  {
    key: 'vivo-cancelled',
    buyer: 2,
    brand: 'Vivo',
    model: 'Y28',
    storage: '128GB',
    condition: 'new',
    quantity: 1,
    priceHint: 7200,
    notes: 'كنت بستشير حد، مش محتاجة دلوقتي.',
    status: 'cancelled',
    offers: [],
  },
];

interface SeedPost {
  key: string;
  merchant: number;
  type: 'sale' | 'wanted';
  brand: string;
  model: string;
  storage: string;
  colour?: string;
  condition?: 'new' | 'used';
  quantity: number;
  price: number;
  notes: string;
  views: number;
  status: 'open' | 'closed';
  outcome?: 'sold' | 'not_sold';
  outcomeUnits?: number;
  buyerKind?: 'merchant' | 'app_merchant' | 'outside';
  buyerMerchant?: number;
  hoursAgo: number;
}

const POSTS: SeedPost[] = [
  { key: 'post-iphone15pro', merchant: 0, type: 'sale', brand: 'Apple', model: 'iPhone 15 Pro', storage: '256GB', colour: 'تيتانيوم', condition: 'new', quantity: 2, price: 57500, notes: 'سيلد، ضمان الوكيل، فاتورة مع الجهاز.', views: 42, status: 'open', hoursAgo: 6 },
  { key: 'post-a55', merchant: 1, type: 'sale', brand: 'Samsung', model: 'Galaxy A55', storage: '128GB', colour: 'أزرق', condition: 'new', quantity: 4, price: 11900, notes: 'أرخص من السوق، الكمية محدودة.', views: 18, status: 'open', hoursAgo: 12 },
  { key: 'post-redmi', merchant: 5, type: 'sale', brand: 'Xiaomi', model: 'Redmi Note 13', storage: '128GB', colour: 'أسود', condition: 'new', quantity: 5, price: 8000, notes: 'سعر جملة لـ5 أجهزة أو أكتر.', views: 31, status: 'open', hoursAgo: 20 },
  { key: 'post-iphone13', merchant: 3, type: 'sale', brand: 'Apple', model: 'iPhone 13', storage: '128GB', colour: 'أزرق', condition: 'used', quantity: 1, price: 27000, notes: 'بطارية 88%، خدش بسيط، السعر قابل للنقاش.', views: 9, status: 'open', hoursAgo: 30 },
  { key: 'post-s24u-wanted', merchant: 2, type: 'wanted', brand: 'Samsung', model: 'Galaxy S24 Ultra', storage: '256GB', condition: 'new', quantity: 1, price: 50000, notes: 'محتاجه سيلد، ياريت لو حد عنده كمية.', views: 22, status: 'open', hoursAgo: 8 },
  { key: 'post-honor-wanted', merchant: 4, type: 'wanted', brand: 'Honor', model: 'X8b', storage: '256GB', condition: 'new', quantity: 2, price: 9500, notes: 'مطلوب جهازين للأحد.', views: 7, status: 'open', hoursAgo: 26 },
  { key: 'post-hot40i-sold', merchant: 1, type: 'sale', brand: 'Infinix', model: 'Hot 40i', storage: '128GB', colour: 'ذهبي', condition: 'new', quantity: 3, price: 5500, notes: 'اتبيعوا كلهم، شكرًا لكل اللي سأل.', views: 55, status: 'closed', outcome: 'sold', outcomeUnits: 3, buyerKind: 'app_merchant', buyerMerchant: 2, hoursAgo: 50 },
  { key: 'post-spark-sold', merchant: 5, type: 'sale', brand: 'Tecno', model: 'Spark 20', storage: '128GB', colour: 'أزرق', condition: 'new', quantity: 2, price: 5600, notes: 'اتبيعوا بره التطبيق لعميل من المحل.', views: 38, status: 'closed', outcome: 'sold', outcomeUnits: 2, buyerKind: 'outside', hoursAgo: 72 },
  { key: 'post-oppo-unsold', merchant: 4, type: 'sale', brand: 'Oppo', model: 'A78', storage: '128GB', colour: 'أسود', condition: 'new', quantity: 1, price: 8700, notes: 'مفيش نصيب المرة دي، هرجع أنزله تاني.', views: 12, status: 'closed', outcome: 'not_sold', hoursAgo: 90 },
  { key: 'post-iphone16-wanted', merchant: 0, type: 'wanted', brand: 'Apple', model: 'iPhone 16', storage: '128GB', condition: 'new', quantity: 3, price: 48000, notes: 'مطلوب كمية للعرض في المحل.', views: 15, status: 'closed', outcome: 'not_sold', hoursAgo: 100 },
];

const GROUP_MESSAGES: { merchant: number; body: string; image?: [number, number, number]; voice?: boolean; hoursAgo: number }[] = [
  { merchant: 0, body: 'السلام عليكم، حد عنده S24 الترا 256 النهارده؟', hoursAgo: 26 },
  { merchant: 2, body: 'أيوة عندي واحد تيتانيوم، السعر 51,500.', hoursAgo: 25 },
  { merchant: 0, body: 'تمام، هبعتلك رسالة خاصة.', hoursAgo: 25 },
  { merchant: 4, body: 'شباب، الأسعار نزلت شوية في ريدمي نوت 13، خدوا بالكم.', hoursAgo: 20, image: [60, 70, 90] },
  { merchant: 1, body: '', hoursAgo: 18, voice: true },
  { merchant: 5, body: 'الملخص الصبح النهارده قالّي على حركة حلوة في A55، شكرًا للتطبيق.', hoursAgo: 9 },
];

const SUPPORT_THREADS: { merchant: number; messages: { from: 'merchant' | 'support'; body: string; hoursAgo: number }[] }[] = [
  {
    merchant: 0,
    messages: [
      { from: 'merchant', body: 'عندي سؤال، ليه سعر الموديل في صفحة الأسعار مختلف عن آخر سعر نزلته؟', hoursAgo: 52 },
      { from: 'support', body: 'أهلًا كريم، صفحة الأسعار بتعرض سعر سوق موبايل اللي فريقنا بيحدّثه كل يوم، مش أسعار التجار. سعرك إنت بيظهر في عرضك في الروم.', hoursAgo: 50 },
      { from: 'merchant', body: 'تمام، فهمت. شكرًا على السرعة.', hoursAgo: 49 },
    ],
  },
  {
    merchant: 1,
    messages: [
      { from: 'merchant', body: 'رفعت صورة السجل التجاري من تاني، الحساب امتى هيرجع مفعّل؟', hoursAgo: 30 },
      { from: 'support', body: 'المراجعة بتاخد لحد يوم عمل. هتلاقي إشعار أول ما الحساب يتفعّل.', hoursAgo: 28 },
    ],
  },
  {
    merchant: 3,
    messages: [
      { from: 'merchant', body: 'في تاجر بيعرض موبايل مستعمل على إنه جديد، عايز أبلّغ عنه.', hoursAgo: 74 },
      { from: 'support', body: 'شكرًا هالة، ابعتلنا رقم الإعلان وهنراجعه وناخد إجراء.', hoursAgo: 72 },
    ],
  },
  {
    merchant: 5,
    messages: [{ from: 'merchant', body: 'ممكن أزوّد عدد الموديلات اللي بتابعها؟ عندي حد أقصى؟', hoursAgo: 14 }],
  },
];

export interface DemoSeedSummary {
  created: Record<string, number>;
  accounts: { role: string; mobile: string; name: string; shop?: string | null; status?: string }[];
  loginCode: string;
}

/**
 * The rich demo data: a whole market worth of rows so every screen has something real to
 * show. It writes only rows it can name again (a stable id per row, or the mobile for an
 * account), so running it twice refreshes the demo instead of doubling it.
 */
@Injectable()
export class DemoSeedService {
  private readonly ids = new Map<string, Types.ObjectId[]>();

  constructor(
    private readonly ensureSuperAdmin: EnsureSuperAdmin,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectModel(MerchantProfile.name) private readonly profiles: Model<MerchantProfileDocument>,
    @InjectModel(PhoneModel.name) private readonly models: Model<PhoneModelDocument>,
    @InjectModel(DistributorPrice.name) private readonly prices: Model<DistributorPriceDocument>,
    @InjectModel(PriceSnapshot.name) private readonly snapshots: Model<PriceSnapshotDocument>,
    @InjectModel(PhoneRequest.name) private readonly requests: Model<PhoneRequestDocument>,
    @InjectModel(Offer.name) private readonly offers: Model<OfferDocument>,
    @InjectModel(Chat.name) private readonly chats: Model<ChatDocument>,
    @InjectModel(Message.name) private readonly messages: Model<MessageDocument>,
    @InjectModel(MarketPost.name) private readonly posts: Model<MarketPostDocument>,
    @InjectModel(Announcement.name) private readonly announcements: Model<AnnouncementDocument>,
    @InjectModel(SavedItem.name) private readonly saved: Model<SavedItemDocument>,
    @InjectModel(ModelFollow.name) private readonly modelFollows: Model<ModelFollowDocument>,
    @InjectModel(BrandFollow.name) private readonly brandFollows: Model<BrandFollowDocument>,
    @InjectModel(Notification.name) private readonly notifications: Model<NotificationDocument>,
    @InjectModel(SupportMessage.name) private readonly support: Model<SupportMessageDocument>,
    @InjectModel(LegalAcceptance.name) private readonly legal: Model<LegalAcceptanceDocument>,
    @InjectModel(GroupMessage.name) private readonly groupMessages: Model<GroupMessageDocument>,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
  ) {}

  async run(): Promise<DemoSeedSummary> {
    const superAdmin = await this.ensureSuperAdmin.run();

    const admins = await this.admins();
    const distributors = await this.distributors();
    const merchants = await this.merchants();
    const buyers = await this.buyers();

    const catalog = await this.catalog(admins[0]);
    await this.priceList(distributors, catalog);
    await this.platformPriceList(await this.platformSource(), admins[0], catalog);
    await this.seedRequests(merchants, buyers, catalog);
    const posts = await this.seedPosts(merchants, catalog);
    const announcements = await this.seedAnnouncements(admins[0], catalog);
    await this.follows(merchants, catalog);
    await this.savedItems(merchants, announcements);
    await this.seedNotifications(merchants, buyers);
    await this.supportThreads(merchants);
    await this.room(merchants);
    await this.acceptances(merchants);
    await this.preDealChat(posts, merchants);

    return {
      created: await this.counts(),
      accounts: [
        ...(superAdmin
          ? [{ role: 'super_admin', mobile: String(superAdmin.mobile), name: String(superAdmin.name ?? '') }]
          : []),
        ...DEMO_ADMINS.map((admin) => ({
          role: `admin (${admin.permissions.join(', ')})`,
          mobile: admin.mobile,
          name: admin.name,
        })),
        ...DEMO_DISTRIBUTORS.map((distributor) => ({
          role: 'distributor',
          mobile: distributor.mobile,
          name: distributor.companyName,
        })),
        ...DEMO_MERCHANTS.map((merchant) => ({
          role: 'merchant',
          mobile: merchant.mobile,
          name: merchant.contactName,
          shop: merchant.shopNameAr,
          status: merchant.status,
        })),
        ...DEMO_BUYERS.map((buyer) => ({ role: 'buyer', mobile: buyer.mobile, name: buyer.name })),
      ],
      loginCode: 'the fixed OTP from OTP_FIXED_CODE (123456 by default); with OTP_SENDER=log it is printed in the server log',
    };
  }

  // --- writing helpers -------------------------------------------------------

  private track(collection: string, id: Types.ObjectId): void {
    const list = this.ids.get(collection) ?? [];
    list.push(id);
    this.ids.set(collection, list);
  }

  /** Insert a row once; a second run leaves it alone, and never uploads its file twice. */
  private async insertOnce(
    model: Model<any>,
    key: string,
    build: () => Promise<Record<string, any>> | Record<string, any>,
  ): Promise<any> {
    const id = idFor(key);
    this.track(model.collection.collectionName, id);
    const existing = await model.collection.findOne({ _id: id }, { projection: { _id: 1 } });
    if (existing) return existing;
    const doc = { _id: id, ...(await build()) };
    await model.collection.insertOne(doc);
    return doc;
  }

  /** Insert or refresh: used for rows where the demo values are the point (prices, profiles). */
  private async upsert(model: Model<any>, key: string, fields: Record<string, any>) {
    const id = idFor(key);
    this.track(model.collection.collectionName, id);
    await model.collection.updateOne({ _id: id }, { $set: fields }, { upsert: true });
    return id;
  }

  /**
   * Insert or refresh a row that carries a unique index of its own: a model's brand and
   * name, a price's distributor and variant, a follow's pair, a saved item's target. The
   * ordinary seed writes some of the same rows under ids of its own, so this adopts the
   * row it finds by the natural key instead of inserting a second one the index would
   * refuse. Adopting keeps that row's createdAt: the demo did not create it.
   */
  private async upsertNatural(
    model: Model<any>,
    key: string,
    filter: Record<string, any>,
    fields: Record<string, any>,
  ): Promise<Types.ObjectId> {
    const existing = await model.collection.findOne(filter, { projection: { _id: 1 } });
    if (existing) {
      this.track(model.collection.collectionName, existing._id as Types.ObjectId);
      const { createdAt, ...rest } = fields;
      await model.collection.updateOne({ _id: existing._id }, { $set: rest });
      return existing._id as Types.ObjectId;
    }
    return this.upsert(model, key, fields);
  }

  private async counts(): Promise<Record<string, number>> {
    const models: Record<string, Model<any>> = {
      users: this.users,
      merchantProfiles: this.profiles,
      phoneModels: this.models,
      distributorPrices: this.prices,
      priceHistory: this.snapshots,
      phoneRequests: this.requests,
      offers: this.offers,
      chats: this.chats,
      messages: this.messages,
      marketPosts: this.posts,
      announcements: this.announcements,
      savedItems: this.saved,
      modelFollows: this.modelFollows,
      brandFollows: this.brandFollows,
      notifications: this.notifications,
      supportMessages: this.support,
      legalAcceptances: this.legal,
      groupMessages: this.groupMessages,
    };
    const out: Record<string, number> = {};
    for (const [name, model] of Object.entries(models)) {
      const ids = this.ids.get(model.collection.collectionName) ?? [];
      out[name] = ids.length ? await model.collection.countDocuments({ _id: { $in: ids } }) : 0;
    }
    return out;
  }

  // --- accounts --------------------------------------------------------------

  private async upsertUser(mobile: string, fields: Record<string, any>): Promise<Types.ObjectId> {
    const existing = await this.users.findOne({ mobile }).select('_id').lean();
    if (existing) {
      this.track(this.users.collection.collectionName, (existing as any)._id);
      await this.users.collection.updateOne({ _id: (existing as any)._id }, { $set: fields });
      return (existing as any)._id;
    }
    return this.upsert(this.users, `user:${mobile}`, { mobile, ...fields, createdAt: ago(24 * 60) });
  }

  private async admins(): Promise<Types.ObjectId[]> {
    const ids: Types.ObjectId[] = [];
    for (const admin of DEMO_ADMINS) {
      ids.push(
        await this.upsertUser(admin.mobile, {
          name: admin.name,
          role: 'admin',
          permissions: admin.permissions,
          companyName: null,
        }),
      );
    }
    return ids;
  }

  private async distributors(): Promise<Types.ObjectId[]> {
    const ids: Types.ObjectId[] = [];
    for (const distributor of DEMO_DISTRIBUTORS) {
      ids.push(
        await this.upsertUser(distributor.mobile, {
          name: distributor.name,
          role: 'distributor',
          permissions: [],
          companyName: distributor.companyName,
        }),
      );
    }
    return ids;
  }

  private async merchants(): Promise<Types.ObjectId[]> {
    const ids: Types.ObjectId[] = [];
    for (const merchant of DEMO_MERCHANTS) {
      const userId = await this.upsertUser(merchant.mobile, {
        name: merchant.name,
        role: 'merchant',
        permissions: [],
        companyName: null,
      });
      ids.push(userId);

      const notifications = {
        newOffers: true,
        newMessages: true,
        announcements: true,
        prices: !merchant.quietPrices,
        dailyDigest: true,
        directMessages: true,
        replyToMyOffer: true,
        offersOnMyRequest: true,
        allMarketMessages: merchant.status === 'approved',
        mentions: true,
        importantNewsOnly: false,
        quietHoursEnabled: false,
        quietHoursStart: 23,
        quietHoursEnd: 8,
      };

      await this.upsertNatural(this.profiles, `profile:${merchant.mobile}`, { user: userId }, {
        user: userId,
        contactName: merchant.contactName,
        shopNameAr: merchant.shopNameAr ?? null,
        shopNameEn: merchant.shopNameEn ?? null,
        commercialRegistryNumber: merchant.commercialRegistryNumber ?? null,
        taxCardNumber: merchant.taxCardNumber ?? null,
        governorate: merchant.governorate,
        area: merchant.area,
        address: merchant.address ?? null,
        status: merchant.status,
        statusReason: merchant.statusReason ?? null,
        // Which document a reviewer looks at: the registry for a shop, the national ID for
        // a merchant who trades without one.
        identityDocument: merchant.shopless
          ? 'national_id'
          : merchant.commercialRegistryNumber
            ? 'commercial_registry'
            : null,
        reviewedAt: merchant.status === 'approved' ? ago(24 * 30) : null,
        settings: { notifications, language: 'ar' },
        createdAt: ago(24 * 40),
      });

      await this.attachShopFiles(
        userId,
        merchant.mobile,
        Boolean(merchant.commercialRegistryNumber),
        Boolean(merchant.shopless),
      );
    }
    return ids;
  }

  /** The registry photo an admin reviews, and the shop logo the cards show. */
  private async attachShopFiles(
    userId: Types.ObjectId,
    mobile: string,
    registry: boolean,
    shopless = false,
  ) {
    const profile = await this.profiles.findOne({ user: userId }).lean();
    if (!profile) return;
    const patch: Record<string, any> = {};

    if (shopless && !(profile as any).nationalIdPhotoKey) {
      const image = await toWebp(await picture([200, 190, 175], 900, 600), 'image/png');
      const stored = await this.storage.put({
        buffer: image.buffer,
        mimeType: image.mimeType,
        prefix: 'identity',
        ownerId: String(userId),
      });
      patch.nationalIdPhotoKey = stored.key;
    }

    if (registry && !(profile as any).registryPhotoKey) {
      const image = await toWebp(await picture([210, 205, 190], 800, 600), 'image/png');
      const stored = await this.storage.put({
        buffer: image.buffer,
        mimeType: image.mimeType,
        prefix: 'registry',
        ownerId: String(userId),
      });
      patch.registryPhotoKey = stored.key;
    }

    if (!(profile as any).logoKey) {
      const hue = [...mobile].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 200;
      const image = await toWebp(await picture([40 + hue, 90, 160], 400, 400), 'image/png');
      const stored = await this.storage.put({
        buffer: image.buffer,
        mimeType: image.mimeType,
        prefix: 'logo',
        ownerId: String(userId),
      });
      patch.logoKey = stored.key;
    }

    if (Object.keys(patch).length) {
      await this.profiles.collection.updateOne({ user: userId }, { $set: patch });
    }
  }

  private async buyers(): Promise<Types.ObjectId[]> {
    const ids: Types.ObjectId[] = [];
    for (const buyer of DEMO_BUYERS) {
      ids.push(await this.upsertUser(buyer.mobile, { name: buyer.name, role: 'user', permissions: [], companyName: null }));
    }
    return ids;
  }

  // --- the catalogue and the prices -----------------------------------------

  private async catalog(adminId: Types.ObjectId): Promise<Map<string, { id: Types.ObjectId; base: number; storages: number[]; colours: string[]; brand: string; modelName: string }>> {
    const map = new Map<string, any>();
    for (const brand of DEMO_CATALOG) {
      for (const model of brand.models) {
        const key = `${brand.brand}|${model.modelName}`;
        const id = await this.upsertNatural(this.models, `model:${key}`, {
          brand: brand.brand,
          modelName: model.modelName,
        }, {
          brand: brand.brand,
          modelName: model.modelName,
          aliases: model.aliases,
          releaseYear: model.releaseYear,
          colours: model.colours,
          specs: {
            screen: model.screen,
            chipset: model.chipset,
            ramGb: model.ramGb,
            storageOptionsGb: model.storages,
            batteryMah: model.batteryMah,
            mainCamera: model.mainCamera,
            os: model.os,
            network: model.network,
          },
          createdBy: adminId,
          createdAt: ago(24 * 60),
        });
        map.set(key, {
          id,
          base: model.base,
          storages: model.storages,
          colours: model.colours,
          brand: brand.brand,
          modelName: model.modelName,
        });
      }
    }
    return map;
  }

  /**
   * Four distributors, each with its own take on the price, so the market low, high and
   * range differ per model. Two models are priced on one colour only, which is what the
   * inheritance rule shows: the other colours take that price instead of showing nothing.
   */
  private async priceList(
    distributors: Types.ObjectId[],
    catalog: Map<string, { id: Types.ObjectId; base: number; storages: number[]; colours: string[] }>,
  ) {
    const round = (value: number) => Math.round(value / 100) * 100;
    const factor = [1, 0.97, 1.03, 0.99];

    let index = 0;
    for (const [key, model] of catalog) {
      const variantPrices: { distributor: Types.ObjectId; colour: string | null; storageGb: number | null; price: number }[] = [];

      distributors.forEach((distributor, distributorIndex) => {
        // The last distributor stays out of a few models, so not every model has four prices.
        if (distributorIndex === 3 && index % 4 === 1) return;
        const singleColour = index % 9 === 3; // one colour only: the inheritance case
        const colours = singleColour ? [model.colours[0]] : model.colours;

        colours.forEach((colour, colourIndex) => {
          model.storages.forEach((storage, storageIndex) => {
            // A distributor skips some variants, which is what makes the ranges uneven.
            if (!singleColour && (distributorIndex + colourIndex + storageIndex) % 7 === 5) return;
            const price = round(
              (model.base + storageIndex * model.base * 0.14 + colourIndex * 150) * factor[distributorIndex],
            );
            variantPrices.push({ distributor, colour, storageGb: storage, price });
          });
        });
      });

      for (const row of variantPrices) {
        await this.upsertNatural(
          this.prices,
          `price:${key}:${row.distributor}:${row.colour}:${row.storageGb}`,
          {
            distributor: row.distributor,
            phoneModel: model.id,
            colour: row.colour,
            storageGb: row.storageGb,
          },
          {
            distributor: row.distributor,
            phoneModel: model.id,
            colour: row.colour,
            storageGb: row.storageGb,
            sellingPrice: row.price,
            currency: 'EGP',
            note: 'سعر البيع',
            updatedBy: row.distributor,
            updatedAt: ago(6),
          },
        );
      }

      // Every third model moved today, and every fifth one moved yesterday: that is what
      // fills "اتغيّر النهارده" and gives the morning summary something to talk about.
      if (index % 3 === 0 || index % 5 === 0) {
        const when = index % 5 === 0 ? ago(20) : ago(3);
        for (const row of variantPrices) {
          const previous = round(row.price + (index % 2 === 0 ? 500 : 900));
          await this.insertOnce(this.snapshots, `snapshot:${key}:${row.distributor}:${row.colour}:${row.storageGb}`, () => ({
            phoneModel: model.id,
            distributor: row.distributor,
            colour: row.colour,
            storageGb: row.storageGb,
            price: row.price,
            previousPrice: previous,
            currency: 'EGP',
            recordedAt: when,
            changedBy: row.distributor,
            createdAt: when,
            updatedAt: when,
          }));
        }
      }
      index += 1;
    }
  }

  /**
   * The platform source the app reads prices from, "سوق موبايل". It is found or created the same
   * way DistributorService.platformSourceId does it, and it is not tracked: a demo reset must not
   * delete the account a running server already keeps the id of.
   */
  private async platformSource(): Promise<Types.ObjectId> {
    const name = 'سوق موبايل';
    const source = await this.users
      .findOneAndUpdate(
        { mobile: DistributorService.PLATFORM_SOURCE_MOBILE },
        { $setOnInsert: { mobile: DistributorService.PLATFORM_SOURCE_MOBILE, role: 'distributor', name, companyName: name, permissions: [] } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
      .lean();
    return (source as any)._id;
  }

  /**
   * Today's prices as the admins enter them: one price for every variant of every model, under the
   * platform source, because the price page shows the platform's prices only. Storage steps the
   * price up, so every model has a range across its variants. The same models as the traders'
   * list moved today or yesterday, with the admin who moved them on the record.
   */
  private async platformPriceList(
    platform: Types.ObjectId,
    admin: Types.ObjectId,
    catalog: Map<string, { id: Types.ObjectId; base: number; storages: number[]; colours: string[] }>,
  ) {
    const round = (value: number) => Math.round(value / 100) * 100;
    // Models the seeded notifications and news tell a story about: the price page has to tell
    // the same one. The cheapest variant lands on `from`, it moved by `move`, `hoursAgo` back.
    const stories: Record<string, { from: number; move: number; hoursAgo: number }> = {
      'Samsung|Galaxy S24 Ultra': { from: 51500, move: -2000, hoursAgo: 5 },
    };
    let index = 0;
    for (const [key, model] of catalog) {
      const story = stories[key];
      const rows: { colour: string | null; storageGb: number | null; price: number }[] = [];
      model.colours.forEach((colour, colourIndex) => {
        model.storages.forEach((storage, storageIndex) => {
          rows.push({ colour, storageGb: storage, price: round(model.base + storageIndex * model.base * 0.14 + colourIndex * 150) });
        });
      });
      if (story) {
        const shift = story.from - Math.min(...rows.map((row) => row.price));
        rows.forEach((row) => (row.price += shift));
      }
      for (const row of rows) {
        await this.upsertNatural(
          this.prices,
          `platform-price:${key}:${row.colour}:${row.storageGb}`,
          { distributor: platform, phoneModel: model.id, colour: row.colour, storageGb: row.storageGb },
          {
            distributor: platform,
            phoneModel: model.id,
            colour: row.colour,
            storageGb: row.storageGb,
            sellingPrice: row.price,
            currency: 'EGP',
            note: 'سعر سوق موبايل',
            updatedBy: admin,
            updatedAt: ago(6),
          },
        );
      }
      if (story || index % 3 === 0 || index % 5 === 0) {
        const when = story ? ago(story.hoursAgo) : index % 5 === 0 ? ago(20) : ago(3);
        for (const row of rows) {
          // Most moves are down, every fourth model went up, so «اتغيّر النهارده» shows both.
          const previous = story ? row.price - story.move : round(row.price + (index % 4 === 3 ? -400 : index % 2 === 0 ? 500 : 900));
          await this.insertOnce(this.snapshots, `platform-snapshot:${key}:${row.colour}:${row.storageGb}`, () => ({
            phoneModel: model.id,
            distributor: platform,
            colour: row.colour,
            storageGb: row.storageGb,
            price: row.price,
            previousPrice: previous,
            currency: 'EGP',
            recordedAt: when,
            changedBy: admin,
            createdAt: when,
            updatedAt: when,
          }));
        }
      }
      index += 1;
    }
  }

  // --- buyer requests, offers and the chats that follow ----------------------

  private async seedRequests(
    merchants: Types.ObjectId[],
    buyers: Types.ObjectId[],
    catalog: Map<string, { id: Types.ObjectId; brand: string; modelName: string }>,
  ) {
    for (const request of REQUESTS) {
      const created = ago(48 + request.key.length);
      const wonIndex = request.offers.findIndex((offer) => offer.won);
      const offerIds: Types.ObjectId[] = request.offers.map((offer) => idFor(`offer:${request.key}:${offer.merchant}`));

      const requestId = await this.upsert(this.requests, `request:${request.key}`, {
        buyer: buyers[request.buyer],
        brand: request.brand,
        model: request.model,
        storage: request.storage,
        condition: request.condition,
        quantity: request.quantity,
        priceHint: request.priceHint,
        currency: 'EGP',
        notes: request.notes,
        status: request.status,
        winningOffer: wonIndex >= 0 ? offerIds[wonIndex] : null,
        closedAt: request.status === 'closed' ? ago(12) : null,
        cancelledAt: request.status === 'cancelled' ? ago(20) : null,
        createdAt: created,
        updatedAt: ago(12),
      });

      for (const [offerIndex, offer] of request.offers.entries()) {
        await this.upsertNatural(
          this.offers,
          `offer:${request.key}:${offer.merchant}`,
          { request: requestId, merchant: merchants[offer.merchant] },
          {
          request: requestId,
          merchant: merchants[offer.merchant],
          merchantAlias: `Merchant #${offerIndex + 1}`,
          price: offer.price,
          currency: 'EGP',
          condition: offer.condition,
          warranty: offer.warranty,
          deliveryTimeDays: offer.deliveryTimeDays,
          notes: offer.notes,
          status: offer.won ? 'won' : request.status === 'closed' ? 'lost' : 'active',
          pickedAt: offer.won ? ago(12) : null,
          createdAt: ago(40 + offerIndex),
          updatedAt: ago(12),
        });
      }

      if (request.status === 'closed' && wonIndex >= 0 && request.chat) {
        await this.chat(
          `chat:${request.key}`,
          [buyers[request.buyer], merchants[request.offers[wonIndex].merchant]],
          { request: requestId, offer: offerIds[wonIndex] },
          request.chat,
          buyers[request.buyer],
          merchants[request.offers[wonIndex].merchant],
        );
      }
    }
  }

  private async chat(
    key: string,
    participants: Types.ObjectId[],
    links: { request?: Types.ObjectId; offer?: Types.ObjectId; post?: Types.ObjectId },
    messages: { from: 'buyer' | 'merchant'; body: string; image?: [number, number, number]; voice?: boolean }[],
    buyerId: Types.ObjectId,
    merchantId: Types.ObjectId,
  ) {
    // A chat carries a unique index of its own: one per request, one per person per post.
    // Adopt whatever is already there instead of inserting a second one.
    const naturalFilter = links.request
      ? { request: links.request }
      : { post: links.post, participants: { $all: participants } };
    const existingChat = await this.chats.collection.findOne(naturalFilter, { projection: { _id: 1 } });
    const chatId = (existingChat?._id as Types.ObjectId) ?? idFor(key);
    this.track(this.chats.collection.collectionName, chatId);

    let sent = 0;
    for (const [messageIndex, message] of messages.entries()) {
      const sender = message.from === 'buyer' ? buyerId : merchantId;
      const when = ago(messages.length - messageIndex + 1);
      const attachments: any[] = [];

      if (message.image) {
        const image = await toWebp(await picture(message.image), 'image/png');
        const stored = await this.storage.put({
          buffer: image.buffer,
          mimeType: image.mimeType,
          prefix: 'chat',
          ownerId: String(sender),
        });
        attachments.push({ key: stored.key, mimeType: image.mimeType, size: image.buffer.length });
      }
      if (message.voice) {
        const wav = voiceNoteWav();
        const stored = await this.storage.put({
          buffer: wav,
          mimeType: 'audio/wav',
          prefix: 'chat',
          ownerId: String(sender),
        });
        attachments.push({ key: stored.key, mimeType: 'audio/wav', size: wav.length });
      }

      const created = await this.insertOnce(this.messages, `${key}:message:${messageIndex}`, () => ({
        chat: chatId,
        sender,
        body: message.body,
        attachments,
        createdAt: when,
      }));
      if (created) sent += 1;
    }

    const last = messages[messages.length - 1];
    // The unique index on request is sparse, so a chat with no request must not carry
    // request: null: it would take the index's only null slot and every later post chat
    // would fail with DUPLICATE_KEY. Absent fields are unset instead of nulled.
    const set: Record<string, unknown> = {
      participants,
      lastMessageAt: ago(1),
      lastMessagePreview: last.body || (last.voice ? 'رسالة صوتية' : 'صورة'),
      updatedAt: ago(1),
    };
    const unset: Record<string, ''> = {};
    for (const field of ['request', 'offer', 'post'] as const) {
      const value = links[field];
      if (value) set[field] = value;
      else unset[field] = '';
    }
    await this.chats.collection.updateOne(
      { _id: chatId },
      {
        $set: set,
        ...(Object.keys(unset).length ? { $unset: unset } : {}),
        $setOnInsert: { createdAt: ago(messages.length + 2) },
      },
      { upsert: true },
    );
    return { chatId, sent };
  }

  // --- the open market -------------------------------------------------------

  private async seedPosts(
    merchants: Types.ObjectId[],
    catalog: Map<string, { id: Types.ObjectId; brand: string; modelName: string }>,
  ): Promise<Map<string, Types.ObjectId>> {
    const ids = new Map<string, Types.ObjectId>();
    for (const post of POSTS) {
      const model = catalog.get(`${post.brand}|${post.model}`);
      const id = idFor(`post:${post.key}`);
      ids.set(post.key, id);
      this.track(this.posts.collection.collectionName, id);
      await this.posts.collection.updateOne(
        { _id: id },
        {
          $set: {
            merchant: merchants[post.merchant],
            type: post.type,
            phoneModel: model?.id ?? null,
            brand: post.brand,
            model: post.model,
            storage: post.storage,
            colour: post.colour ?? null,
            condition: post.condition ?? null,
            quantity: post.quantity,
            price: post.price,
            currency: 'EGP',
            area: DEMO_MERCHANTS[post.merchant].area,
            notes: post.notes,
            status: post.status,
            outcome: post.outcome ?? null,
            outcomeUnits: post.outcomeUnits ?? null,
            buyerKind: post.buyerKind ?? null,
            buyerMerchant: post.buyerMerchant !== undefined ? merchants[post.buyerMerchant] : null,
            closedAt: post.status === 'closed' ? ago(post.hoursAgo - 4) : null,
            views: post.views,
            updatedAt: ago(post.hoursAgo),
          },
          $setOnInsert: { createdAt: ago(post.hoursAgo) },
        },
        { upsert: true },
      );
    }
    return ids;
  }

  /** A chat opened from a market post, before any deal: the design's "كلّمه". */
  private async preDealChat(posts: Map<string, Types.ObjectId>, merchants: Types.ObjectId[]) {
    const postId = posts.get('post-iphone15pro');
    if (!postId) return;
    await this.chat(
      'chat:post-iphone15pro',
      [merchants[4], merchants[0]],
      { post: postId },
      [
        { from: 'buyer', body: 'الجهاز لسه متاح؟ محتاج اتنين للعرض عندي.' },
        { from: 'merchant', body: 'متاح، سعر الاتنين 56,500 لو خدتهم مع بعض.', image: [30, 90, 140] },
        { from: 'buyer', body: 'تمام، هبعتلك بكرة الصبح.' },
      ],
      merchants[4],
      merchants[0],
    );
  }

  // --- news -----------------------------------------------------------------

  private async seedAnnouncements(
    adminId: Types.ObjectId,
    catalog: Map<string, { id: Types.ObjectId; modelName: string }>,
  ): Promise<Map<string, Types.ObjectId>> {
    const ids = new Map<string, Types.ObjectId>();
    const byModelName = new Map<string, Types.ObjectId>();
    for (const model of catalog.values()) byModelName.set(model.modelName, model.id);
    for (const item of DEMO_ANNOUNCEMENTS) {
      const key = `announcement:${item.key}`;
      const existing = await this.announcements.findOne({ _id: idFor(key) }).lean();
      let coverKey = (existing as any)?.coverKey ?? null;
      if (!coverKey) {
        const image = await toWebp(await picture(item.cover, 1200, 675), 'image/png');
        const stored = await this.storage.put({
          buffer: image.buffer,
          mimeType: image.mimeType,
          prefix: 'shop',
          ownerId: String(adminId),
        });
        coverKey = stored.key;
      }
      const id = await this.upsert(this.announcements, key, {
        title: item.title,
        body: item.body,
        category: item.category,
        coverKey,
        models: item.models.map((name) => byModelName.get(name)).filter(Boolean),
        audience: item.audience,
        status: 'published',
        publishedAt: ago(item.daysAgo * 24),
        createdBy: adminId,
        updatedBy: adminId,
        createdAt: ago(item.daysAgo * 24 + 2),
        updatedAt: ago(item.daysAgo * 24),
      });
      ids.set(item.key, id);
    }
    return ids;
  }

  // --- what merchants follow and keep ---------------------------------------

  private async follows(
    merchants: Types.ObjectId[],
    catalog: Map<string, { id: Types.ObjectId }>,
  ) {
    const modelId = (brand: string, modelName: string) => catalog.get(`${brand}|${modelName}`)?.id;
    const plan: { merchant: number; models?: [string, string][]; brands?: string[]; paused?: string[] }[] = [
      { merchant: 0, models: [['Apple', 'iPhone 15 Pro'], ['Samsung', 'Galaxy S24 Ultra'], ['Xiaomi', 'Redmi Note 13']], brands: ['Samsung'] },
      { merchant: 1, models: [['Apple', 'iPhone 16']], brands: ['Apple', 'Xiaomi'] },
      { merchant: 2, models: [['Samsung', 'Galaxy A55']] },
      { merchant: 3, models: [['Apple', 'iPhone 13'], ['Honor', 'X8b']], paused: ['Honor|X8b'] },
      { merchant: 4, brands: ['Samsung', 'Oppo'] },
      { merchant: 5, models: [['Tecno', 'Spark 20'], ['Infinix', 'Hot 40i']] },
    ];

    for (const entry of plan) {
      for (const [brand, modelName] of entry.models ?? []) {
        const id = modelId(brand, modelName);
        if (!id) continue;
        await this.upsertNatural(
          this.modelFollows,
          `follow:model:${entry.merchant}:${brand}:${modelName}`,
          { merchant: merchants[entry.merchant], phoneModel: id },
          {
          merchant: merchants[entry.merchant],
          phoneModel: id,
          alertThreshold: (entry.models ?? []).length % 2 === 0 ? 500 : null,
          notify: true,
          paused: (entry.paused ?? []).includes(`${brand}|${modelName}`),
        });
      }
      for (const brand of entry.brands ?? []) {
        await this.upsertNatural(
          this.brandFollows,
          `follow:brand:${entry.merchant}:${brand}`,
          { merchant: merchants[entry.merchant], brand },
          {
          merchant: merchants[entry.merchant],
          brand,
          notify: true,
        });
      }
    }
  }

  private async savedItems(
    merchants: Types.ObjectId[],
    announcements: Map<string, Types.ObjectId>,
  ) {
    const plan: { merchant: number; offers: [string, number][]; announcements: string[] }[] = [
      { merchant: 0, offers: [['iphone15-used', 0], ['redmi-bulk', 0]], announcements: ['iphone-16-arrived', 'rules-update'] },
      { merchant: 1, offers: [], announcements: ['s24-ultra-drop'] },
      { merchant: 3, offers: [['iphone13-used', 0]], announcements: [] },
      { merchant: 4, offers: [], announcements: ['photo-tips'] },
    ];

    for (const entry of plan) {
      for (const [requestKey, offerIndex] of entry.offers) {
        const request = REQUESTS.find((item) => item.key === requestKey);
        const offer = request?.offers[offerIndex];
        if (!offer) continue;
        await this.upsertNatural(
          this.saved,
          `saved:offer:${entry.merchant}:${requestKey}:${offerIndex}`,
          {
            merchant: merchants[entry.merchant],
            kind: 'offer',
            target: idFor(`offer:${requestKey}:${offer.merchant}`),
          },
          {
          merchant: merchants[entry.merchant],
          kind: 'offer',
          target: idFor(`offer:${requestKey}:${offer.merchant}`),
          createdAt: ago(30),
          updatedAt: ago(30),
        });
      }
      for (const announcementKey of entry.announcements) {
        const target = announcements.get(announcementKey);
        if (!target) continue;
        await this.upsertNatural(
          this.saved,
          `saved:announcement:${entry.merchant}:${announcementKey}`,
          { merchant: merchants[entry.merchant], kind: 'announcement', target },
          {
          merchant: merchants[entry.merchant],
          kind: 'announcement',
          target,
          createdAt: ago(28),
          updatedAt: ago(28),
        });
      }
    }
  }

  // --- notifications, support, the room, the rules ---------------------------

  private async seedNotifications(merchants: Types.ObjectId[], buyers: Types.ObjectId[]) {
    const plan: {
      person: Types.ObjectId;
      key: string;
      type: string;
      category: string;
      title: string;
      body: string;
      data: Record<string, unknown>;
      hoursAgo: number;
      read?: boolean;
    }[] = [
      {
        person: merchants[0],
        key: 'n-price-s24u',
        type: 'price_change',
        category: 'prices',
        title: 'سعر Samsung Galaxy S24 Ultra نزل 2,000 ج.م',
        body: 'بقى 51,500 ج.م بدل 53,500 ج.م في السوق',
        data: { brand: 'Samsung', model: 'Galaxy S24 Ultra', price: 51500, previousPrice: 53500, delta: -2000 },
        hoursAgo: 5,
      },
      {
        person: merchants[0],
        key: 'n-digest',
        type: 'daily_digest',
        category: 'prices',
        title: 'ملخص الصبح: 3 موبايلات من اللي بتتابعهم اتغير سعرهم',
        body: 'Samsung Galaxy S24 Ultra نزل 2,000 ج.م وبقى 51,500 ج.م، و2 غيرهم كمان',
        data: { changed: 3, up: 0, down: 3 },
        hoursAgo: 8,
      },
      {
        person: merchants[0],
        key: 'n-chat',
        type: 'chat_reply',
        category: 'messages',
        title: 'وصلتك رسالة جديدة',
        body: 'تمام، هبعتلك بكرة الصبح.',
        data: {},
        hoursAgo: 2,
      },
      {
        person: merchants[0],
        key: 'n-news',
        type: 'news',
        category: 'news',
        title: 'خبر جديد: تحديث قواعد السوق',
        body: 'افتح الأخبار تقراه',
        data: {},
        hoursAgo: 50,
        read: true,
      },
      {
        person: merchants[1],
        key: 'n-offer',
        type: 'offer_on_request',
        category: 'offers',
        title: 'عرض جديد على طلب Samsung Galaxy S24',
        body: 'تاجر عرض 36,500 ج.م',
        data: { price: 36500 },
        hoursAgo: 11,
      },
      {
        person: merchants[1],
        key: 'n-support',
        type: 'support_reply',
        category: 'messages',
        title: 'فريق الدعم رد عليك',
        body: 'المراجعة بتاخد لحد يوم عمل.',
        data: {},
        hoursAgo: 28,
      },
      {
        person: merchants[2],
        key: 'n-account',
        type: 'account_status',
        category: 'account',
        title: 'حسابك اتفعّل وبقيت تاجر موثّق',
        body: 'تقدر تعرض وتشتري في السوق من دلوقتي',
        data: { status: 'approved' },
        hoursAgo: 24 * 20,
        read: true,
      },
      {
        person: merchants[3],
        key: 'n-price-a55',
        type: 'price_change',
        category: 'prices',
        title: 'سعر Samsung Galaxy A55 نزل 500 ج.م',
        body: 'بقى 11,900 ج.م بدل 12,400 ج.م في السوق',
        data: { brand: 'Samsung', model: 'Galaxy A55', price: 11900, previousPrice: 12400, delta: -500 },
        hoursAgo: 4,
      },
      {
        person: buyers[0],
        key: 'n-buyer-offer',
        type: 'offer_on_request',
        category: 'offers',
        title: 'عرض جديد على طلب Apple iPhone 15',
        body: 'تاجر عرض 38,900 ج.م',
        data: { price: 38900 },
        hoursAgo: 6,
      },
      {
        person: buyers[1],
        key: 'n-buyer-chat',
        type: 'chat_reply',
        category: 'messages',
        title: 'وصلتك رسالة جديدة',
        body: 'كاش عند التسليم أحسن، وأنا هبعتلك بكرة.',
        data: {},
        hoursAgo: 9,
      },
    ];

    for (const item of plan) {
      await this.insertOnce(this.notifications, item.key, () => ({
        recipient: item.person,
        type: item.type,
        category: item.category,
        title: item.title,
        body: item.body,
        data: item.data,
        readAt: item.read ? ago(item.hoursAgo - 1) : null,
        createdAt: ago(item.hoursAgo),
        updatedAt: ago(item.hoursAgo),
      }));
    }
  }

  private async supportThreads(merchants: Types.ObjectId[]) {
    for (const thread of SUPPORT_THREADS) {
      for (const [index, message] of thread.messages.entries()) {
        await this.insertOnce(this.support, `support:${thread.merchant}:${index}`, () => ({
          user: merchants[thread.merchant],
          from: message.from,
          author: message.from === 'support' ? null : merchants[thread.merchant],
          body: message.body,
          createdAt: ago(message.hoursAgo),
        }));
      }
    }
  }

  private async room(merchants: Types.ObjectId[]) {
    for (const [index, message] of GROUP_MESSAGES.entries()) {
      const sender = merchants[message.merchant];
      const attachments: any[] = [];
      if (message.image) {
        const image = await toWebp(await picture(message.image, 800, 1000), 'image/png');
        const stored = await this.storage.put({
          buffer: image.buffer,
          mimeType: image.mimeType,
          prefix: 'chat',
          ownerId: String(sender),
        });
        attachments.push({ key: stored.key, mimeType: image.mimeType, size: image.buffer.length });
      }
      if (message.voice) {
        const wav = voiceNoteWav(3, 180);
        const stored = await this.storage.put({
          buffer: wav,
          mimeType: 'audio/wav',
          prefix: 'chat',
          ownerId: String(sender),
        });
        attachments.push({ key: stored.key, mimeType: 'audio/wav', size: wav.length });
      }
      await this.insertOnce(this.groupMessages, `room:${index}`, () => ({
        group: MERCHANT_GROUP,
        sender,
        body: message.body,
        attachments,
        createdAt: ago(message.hoursAgo),
      }));
    }
  }

  /** Most merchants said "تمام، فهمت" on the rules; one still has to. */
  private async acceptances(merchants: Types.ObjectId[]) {
    for (const index of [0, 1, 2, 3, 4, 6]) {
      await this.upsertNatural(this.legal, `legal:${index}`, { user: merchants[index], document: 'market_rules' }, {
        user: merchants[index],
        document: 'market_rules',
        version: '1.0.0',
        acceptedAt: ago(24 * 10),
        createdAt: ago(24 * 10),
        updatedAt: ago(24 * 10),
      });
    }
  }
}
