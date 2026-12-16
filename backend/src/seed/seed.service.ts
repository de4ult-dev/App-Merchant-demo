import { Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { User, UserDocument } from '../schemas/user.schema';
import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { PhoneRequest, PhoneRequestDocument } from '../schemas/phone-request.schema';
import { Offer, OfferDocument } from '../schemas/offer.schema';
import { Chat, ChatDocument } from '../schemas/chat.schema';
import { Message, MessageDocument } from '../schemas/message.schema';
import { DeviceSession, DeviceSessionDocument } from '../schemas/device-session.schema';
import { OtpCode, OtpCodeDocument } from '../schemas/otp-code.schema';
import { DealsService } from '../deals/deals.service';
import { ChatsService } from '../chats/chats.service';
import { EnsureSuperAdmin } from './ensure-super-admin';
import { PhoneModel, PhoneModelSchema } from '../catalog/phone-model.schema';
import { STORAGE_SERVICE, StorageService } from '../storage/storage.interface';
import { toWebp } from '../storage/image';
import { DistributorPrice } from '../distributor/distributor-price.schema';

interface SeedAccount {
  name: string;
  mobile: string;
  role: 'user' | 'merchant' | 'distributor' | 'admin' | 'super_admin';
  permissions?: string[];
  companyName?: string;
  profile?: {
    contactName: string;
    shopNameAr?: string;
    shopNameEn?: string;
    commercialRegistryNumber?: string;
    taxCardNumber?: string;
    governorate?: string;
    area?: string;
    address?: string;
    status: 'under_review' | 'approved' | 'rejected' | 'suspended';
    statusReason?: string;
  };
}

const ACCOUNTS: SeedAccount[] = [
  {
    name: 'Mona Adel',
    mobile: '+201000000010',
    role: 'admin',
    permissions: ['merchant_reviews'],
  },
  {
    name: 'Tarek Fahmy',
    mobile: '+201000000011',
    role: 'admin',
    permissions: ['prices'],
  },
  {
    name: 'Karim Hassan',
    mobile: '+201000000001',
    role: 'merchant',
    profile: {
      contactName: 'كريم حسن',
      shopNameAr: 'موبايلات كريم',
      shopNameEn: 'Karim Mobiles',
      commercialRegistryNumber: 'CR-2019-44571',
      taxCardNumber: '512-884-993',
      governorate: 'القاهرة',
      area: 'مدينة نصر',
      address: 'شارع عباس العقاد، برج 14، الدور الثالث',
      status: 'approved',
    },
  },
  {
    name: 'Mona Ibrahim',
    mobile: '+201000000002',
    role: 'merchant',
    profile: {
      contactName: 'منى إبراهيم',
      shopNameAr: 'معرض منى للهواتف',
      shopNameEn: 'Mona Phones',
      commercialRegistryNumber: 'CR-2021-11882',
      governorate: 'الجيزة',
      area: 'الدقي',
      address: 'شارع التحرير، 22',
      status: 'approved',
    },
  },
  {
    name: 'Youssef Sami',
    mobile: '+201000000003',
    role: 'merchant',
    profile: {
      contactName: 'يوسف سامي',
      shopNameAr: 'يوسف موبايل',
      governorate: 'الإسكندرية',
      area: 'سموحة',
      address: 'شارع فوزي معاذ، 9',
      status: 'under_review',
    },
  },
  {
    name: 'Hoda Fathy',
    mobile: '+201000000005',
    role: 'merchant',
    profile: {
      contactName: 'هدى فتحي',
      shopNameAr: 'هدى للهواتف',
      commercialRegistryNumber: 'CR-2018-77120',
      governorate: 'القاهرة',
      area: 'المعادي',
      address: 'شارع 9، 40',
      status: 'suspended',
      statusReason: 'شكاوى متكررة من العملاء على وصف مخالف للمنتج',
    },
  },
  {
    name: 'الموزع الرئيسي',
    mobile: '+201000000050',
    role: 'distributor',
    companyName: 'الموزع الرئيسي للهواتف',
  },
  {
    name: 'Nour Ibrahim',
    mobile: '+201000000004',
    role: 'user',
  },
];

/** A 16x16 PNG with transparency, standing in for a photographed commercial registry document. */
const REGISTRY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAHUlEQVQ4jWMQqbgzkxLMMGrAzNEwuDMaBhXDIgwAT48BHzlxePEAAAAASUVORK5CYII=',
  'base64',
);

const PHONE_MODELS = [
  {
    brand: 'Apple',
    modelName: 'iPhone 15 Pro',
    aliases: ['ايفون 15 برو', 'iphone15pro'],
    releaseYear: 2023,
    specs: {
      screen: '6.1 inch LTPO OLED, 120Hz',
      chipset: 'Apple A17 Pro',
      ramGb: 8,
      storageOptionsGb: [128, 256, 512, 1024],
      batteryMah: 3274,
      mainCamera: '48MP + 12MP + 12MP',
      os: 'iOS 17',
      network: '5G',
    },
  },
  {
    brand: 'Samsung',
    modelName: 'Galaxy S24 Ultra',
    aliases: ['جالكسي اس 24 الترا', 's24 ultra'],
    releaseYear: 2024,
    specs: {
      screen: '6.8 inch LTPO AMOLED, 120Hz',
      chipset: 'Snapdragon 8 Gen 3',
      ramGb: 12,
      storageOptionsGb: [256, 512, 1024],
      batteryMah: 5000,
      mainCamera: '200MP + 50MP + 12MP + 10MP',
      os: 'Android 14',
      network: '5G',
    },
  },
  {
    brand: 'Xiaomi',
    modelName: 'Redmi Note 13',
    aliases: ['ريدمي نوت 13'],
    releaseYear: 2024,
    specs: {
      screen: '6.67 inch AMOLED, 120Hz',
      chipset: 'Snapdragon 685',
      ramGb: 8,
      storageOptionsGb: [128, 256],
      batteryMah: 5000,
      mainCamera: '108MP + 8MP + 2MP',
      os: 'Android 13',
      network: '4G',
    },
  },
];

@Injectable()
export class SeedService {
  constructor(
    private readonly ensureSuperAdmin: EnsureSuperAdmin,
    private readonly deals: DealsService,
    private readonly chatService: ChatsService,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectModel(MerchantProfile.name)
    private readonly profiles: Model<MerchantProfileDocument>,
    @InjectModel(PhoneRequest.name)
    private readonly requests: Model<PhoneRequestDocument>,
    @InjectModel(Offer.name) private readonly offers: Model<OfferDocument>,
    @InjectModel(Chat.name) private readonly chats: Model<ChatDocument>,
    @InjectModel(Message.name) private readonly messages: Model<MessageDocument>,
    @InjectModel(DeviceSession.name)
    private readonly sessions: Model<DeviceSessionDocument>,
    @InjectModel(OtpCode.name) private readonly otpCodes: Model<OtpCodeDocument>,
    @InjectModel(PhoneModel.name) private readonly phoneModels: Model<any>,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    @InjectModel(DistributorPrice.name)
    private readonly distributorPrices: Model<any>,
  ) {}

  async run({ reset = false }: { reset?: boolean } = {}) {
    const superAdmin = await this.ensureSuperAdmin.run();

    if (reset) {
      await Promise.all([
        this.users.deleteMany({ role: { $ne: 'super_admin' } }),
        this.profiles.deleteMany({}),
        this.requests.deleteMany({}),
        this.offers.deleteMany({}),
        this.chats.deleteMany({}),
        this.messages.deleteMany({}),
        this.sessions.deleteMany({}),
        this.otpCodes.deleteMany({}),
        this.phoneModels.deleteMany({}),
        this.distributorPrices.deleteMany({}),
      ]);
    }

    for (const phoneModel of PHONE_MODELS) {
      await this.phoneModels.updateOne(
        { brand: phoneModel.brand, modelName: phoneModel.modelName },
        { $set: phoneModel },
        { upsert: true },
      );
    }

    const byMobile = new Map<string, UserDocument>();
    for (const account of ACCOUNTS) {
      const user = await this.upsertAccount(account);
      byMobile.set(account.mobile, user);
    }

    const distributor = byMobile.get('+201000000050')!;
    const karim = byMobile.get('+201000000001')!;
    const mona = byMobile.get('+201000000002')!;
    const buyer = byMobile.get('+201000000004')!;
    const pendingMerchant = byMobile.get('+201000000003')!;

    // 1) An open request with two competing offers: the anonymous-offers demo.
    const openRequest = await this.upsertRequest({
      buyer: buyer._id,
      brand: 'Apple',
      model: 'iPhone 15 Pro',
      storage: '256GB',
      condition: 'used',
      quantity: 2,
      priceHint: 42000,
      currency: 'EGP',
      notes: 'Sealed or mint only, with warranty card. Delivery to Nasr City.',
      status: 'open',
    });

    const karimOpenOffer = await this.upsertOffer({
      request: openRequest._id,
      merchant: karim._id,
      merchantAlias: 'Merchant #1',
      price: 44500,
      currency: 'EGP',
      condition: 'new',
      warranty: '6 months shop warranty',
      deliveryTimeDays: 7,
      notes: 'Sealed units, both the same colour if you want.',
    });

    const monaOpenOffer = await this.upsertOffer({
      request: openRequest._id,
      merchant: mona._id,
      merchantAlias: 'Merchant #2',
      price: 43900,
      currency: 'EGP',
      condition: 'used',
      warranty: '12 months shop warranty',
      deliveryTimeDays: 3,
      notes: 'Mint condition, 98% battery health, box and charger included.',
    });

    // 2) A closed deal: the buyer picked Karim, so the request is closed and a chat exists.
    const dealRequest = await this.upsertRequest({
      buyer: buyer._id,
      brand: 'Samsung',
      model: 'Galaxy S24 Ultra',
      storage: '512GB',
      condition: 'new',
      quantity: 1,
      priceHint: 55000,
      currency: 'EGP',
      notes: 'Cash on delivery in Cairo, sealed box only.',
      status: 'open',
    });

    const karimDealOffer = await this.upsertOffer({
      request: dealRequest._id,
      merchant: karim._id,
      merchantAlias: 'Merchant #1',
      price: 53900,
      currency: 'EGP',
      condition: 'new',
      warranty: '12 months manufacturer warranty',
      deliveryTimeDays: 2,
      notes: 'Sealed, Egyptian market unit, invoice included.',
    });

    await this.upsertOffer({
      request: dealRequest._id,
      merchant: mona._id,
      merchantAlias: 'Merchant #2',
      price: 54900,
      currency: 'EGP',
      condition: 'new',
      warranty: '12 months manufacturer warranty',
      deliveryTimeDays: 1,
      notes: 'Sealed, delivery tomorrow morning.',
    });

    let chat = await this.chats.findOne({ request: dealRequest._id });
    if (dealRequest.status === 'open') {
      const picked = await this.deals.pick(
        { id: String(buyer._id), role: 'user', permissions: [], name: buyer.name, mobile: buyer.mobile, email: buyer.email },
        String(dealRequest._id),
        String(karimDealOffer._id),
      );
      chat = await this.chats.findById(picked.chat.id);
    } else if (!chat) {
      chat = await this.chats.create({
        participants: [buyer._id, karim._id],
        request: dealRequest._id,
        offer: karimDealOffer._id,
      });
    }

    const messageCount = await this.messages.countDocuments({ chat: chat!._id });
    if (messageCount === 0) {
      await this.chatService.send(String(chat!._id), String(buyer._id), 'Hi Karim, when can you deliver the S24 Ultra?');
      await this.chatService.send(String(chat!._id), String(karim._id), 'Tomorrow before 6pm, sealed box with the 12-month warranty card.');
      await this.chatService.send(String(chat!._id), String(buyer._id), 'Perfect, Nasr City, Building 14, floor 3. See you then.');

      // One image message, so the frontend has an attachment to render.
      const chatImage = await toWebp(REGISTRY_PNG, 'image/png');
      const storedImage = await this.storage.put({
        buffer: chatImage.buffer,
        mimeType: chatImage.mimeType,
        prefix: 'chat',
        ownerId: String(karim._id),
      });
      await this.chatService.send(
        String(chat!._id),
        String(karim._id),
        'ده شكل العلبة زي ما وصلتني.',
        [storedImage.key],
      );
    }

    // Rows written before this patch stored the number as "price"; keep them. This goes
    // through the raw collection because Mongoose drops unknown paths from an update, and
    // "price" is no longer in the schema.
    await this.distributorPrices.collection.updateMany(
      { price: { $exists: true } },
      { $rename: { price: 'sellingPrice' } },
    );

    // A distributor selling price for each demo model, so the market price page has data.
    const priceSeeds = [
      { brand: 'Apple', modelName: 'iPhone 15 Pro', price: 52000 },
      { brand: 'Samsung', modelName: 'Galaxy S24 Ultra', price: 61500 },
      { brand: 'Xiaomi', modelName: 'Redmi Note 13', price: 8900 },
    ];
    for (const seed of priceSeeds) {
      const model = await this.phoneModels
        .findOne({ brand: seed.brand, modelName: seed.modelName })
        .lean();
      if (!model) continue;
      await this.distributorPrices.updateOne(
        { distributor: distributor._id, phoneModel: (model as any)._id },
        {
          $set: {
            sellingPrice: seed.price,
            currency: 'EGP',
            note: 'سعر البيع',
            updatedBy: distributor._id,
          },
        },
        { upsert: true },
      );
    }

    return {
      superAdmin: { mobile: superAdmin?.mobile },
      distributor: { mobile: distributor.mobile, companyName: distributor.companyName },
      admins: ACCOUNTS.filter((account) => account.role === 'admin').map((account) => ({
        mobile: account.mobile,
        permissions: account.permissions,
      })),
      merchants: ACCOUNTS.filter((account) => account.profile).map((account) => ({
        mobile: account.mobile,
        shop: account.profile?.shopNameAr,
        status: account.profile?.status,
      })),
      buyer: { mobile: buyer.mobile },
      phoneModels: PHONE_MODELS.length,
      pendingMerchant: { mobile: pendingMerchant.mobile },
      loginCode: 'the fixed OTP from OTP_FIXED_CODE (123456 by default), written to the server log',
      ids: {
        openRequest: String(openRequest._id),
        closedRequest: String(dealRequest._id),
        chat: String(chat!._id),
        offers: {
          karimOpen: String(karimOpenOffer._id),
          monaOpen: String(monaOpenOffer._id),
          karimDeal: String(karimDealOffer._id),
        },
      },
    };
  }

  private async upsertAccount(account: SeedAccount): Promise<UserDocument> {
    let user = await this.users.findOne({ mobile: account.mobile });
    if (!user) {
      user = await this.users.create({
        mobile: account.mobile,
        name: account.name,
        role: account.role,
        permissions: account.permissions ?? [],
        companyName: account.companyName ?? null,
      });
    } else {
      user.name = account.name;
      user.role = account.role;
      user.permissions = (account.permissions ?? []) as any;
      user.companyName = account.companyName ?? null;
      await user.save();
    }

    if (account.profile) {
      const existing = await this.profiles.findOne({ user: user._id });
      const data = {
        contactName: account.profile.contactName,
        shopNameAr: account.profile.shopNameAr ?? null,
        shopNameEn: account.profile.shopNameEn ?? null,
        commercialRegistryNumber: account.profile.commercialRegistryNumber ?? null,
        taxCardNumber: account.profile.taxCardNumber ?? null,
        governorate: account.profile.governorate ?? null,
        area: account.profile.area ?? null,
        address: account.profile.address ?? null,
        status: account.profile.status,
        statusReason: account.profile.statusReason ?? null,
      };
      let profileId: unknown;
      if (existing) {
        await this.profiles.updateOne({ _id: existing._id }, { $set: data });
        profileId = existing._id;
      } else {
        const created = await this.profiles.create({ user: user._id, ...data });
        profileId = created._id;
      }

      // A merchant with a registry number also carries the photo an admin matches it
      // against, because approval needs both.
      if (account.profile.commercialRegistryNumber) {
        const current = await this.profiles.findById(profileId).select('registryPhotoKey').lean();
        if (!current?.registryPhotoKey) {
          const registryImage = await toWebp(REGISTRY_PNG, 'image/png');
          const stored = await this.storage.put({
            buffer: registryImage.buffer,
            mimeType: registryImage.mimeType,
            prefix: 'registry',
            ownerId: String(user._id),
          });
          await this.profiles.updateOne(
            { _id: profileId },
            { $set: { registryPhotoKey: stored.key } },
          );
        }
      }
    }

    return user;
  }

  private async upsertRequest(spec: Record<string, unknown>) {
    const existing = await this.requests.findOne({
      buyer: spec.buyer as any,
      brand: spec.brand as string,
      model: spec.model as string,
    });
    if (existing) return existing;
    return this.requests.create(spec);
  }

  private async upsertOffer(spec: Record<string, unknown>) {
    const existing = await this.offers.findOne({
      request: spec.request as any,
      merchant: spec.merchant as any,
    });
    if (existing) {
      const { request, merchant, merchantAlias, ...fields } = spec as any;
      await this.offers.updateOne({ _id: existing._id }, { $set: fields });
      return this.offers.findById(existing._id) as unknown as Promise<OfferDocument>;
    }
    return this.offers.create(spec);
  }
}
