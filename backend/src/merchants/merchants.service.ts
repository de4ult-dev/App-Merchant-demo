import { Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { User, UserDocument } from '../schemas/user.schema';
import { SavedItem, SavedItemDocument } from '../schemas/saved-item.schema';
import { ModelFollow, ModelFollowDocument, BrandFollow, BrandFollowDocument } from '../schemas/follow.schema';
import { MarketPost, MarketPostDocument } from '../schemas/market-post.schema';
import { Chat, ChatDocument } from '../schemas/chat.schema';
import { Notification, NotificationDocument } from '../schemas/notification.schema';
import { badRequest, conflict, notFound } from '../common/api-error';
import { MAX_SHOP_PHOTOS, MERCHANT_STATUSES } from '../common/constants';
import { ApplyMerchantDto, UpdateMerchantDto, UpdateSettingsDto } from './dto/merchant.dto';
import { STORAGE_SERVICE, StorageService } from '../storage/storage.interface';
import { StatsEvents } from '../realtime/stats-events';
import { assertAcceptedImage, UploadedImage, toWebp } from '../storage/image';
import { merchantDisplayName } from './display-name';

export interface MerchantBrief {
  merchantId: string;
  shopName: string | null;
  status: string;
}

@Injectable()
export class MerchantsService {
  constructor(
    @InjectModel(MerchantProfile.name)
    private readonly profiles: Model<MerchantProfileDocument>,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectModel(SavedItem.name) private readonly savedItems: Model<SavedItemDocument>,
    @InjectModel(ModelFollow.name) private readonly modelFollows: Model<ModelFollowDocument>,
    @InjectModel(BrandFollow.name) private readonly brandFollows: Model<BrandFollowDocument>,
    @InjectModel(MarketPost.name) private readonly posts: Model<MarketPostDocument>,
    @InjectModel(Chat.name) private readonly chats: Model<ChatDocument>,
    @InjectModel(Notification.name) private readonly notifications: Model<NotificationDocument>,
    @Inject(STORAGE_SERVICE) private readonly storage: StorageService,
    private readonly statsEvents: StatsEvents,
  ) {}

  /** Every notification switch as it is saved, so the settings screen shows the truth. */
  private switches(saved: Record<string, unknown> = {}) {
    const keys = [
      'prices', 'dailyDigest', 'directMessages', 'replyToMyOffer', 'offersOnMyRequest', 'marketOffers',
      'allMarketMessages', 'mentions', 'importantNewsOnly', 'quietHoursEnabled', 'quietHoursStart', 'quietHoursEnd',
    ];
    return Object.fromEntries(keys.filter((key) => saved?.[key] !== undefined).map((key) => [key, saved[key]]));
  }

  /** Turns a stored profile into the API shape, with file URLs instead of raw keys. */
  async serialize(profile: any): Promise<Record<string, unknown>> {
    const account = await this.users.findById(profile.user).lean();
    return {
      id: String(profile._id),
      status: profile.status,
      statusReason: profile.statusReason ?? null,
      reviewedAt: profile.reviewedAt ?? null,
      reviewedBy: profile.reviewedBy ? String(profile.reviewedBy) : null,
      contactName: profile.contactName,
      /** What other merchants see: the shop name if there is one, otherwise the person. */
      displayName: merchantDisplayName(profile),
      /** A merchant may trade without a shop; nothing about review depends on this. */
      hasShop: Boolean((profile.shopNameAr ?? '').trim()),
      identityDocument: profile.identityDocument ?? null,
      shopNameAr: profile.shopNameAr ?? null,
      shopNameEn: profile.shopNameEn ?? null,
      commercialRegistryNumber: profile.commercialRegistryNumber ?? null,
      taxCardNumber: profile.taxCardNumber ?? null,
      governorate: profile.governorate ?? null,
      area: profile.area ?? null,
      address: profile.address ?? null,
      mapLocation: profile.mapLocation ?? null,
      files: {
        registryPhoto: profile.registryPhotoKey ? this.storage.url(profile.registryPhotoKey) : null,
        registryPhotoKey: profile.registryPhotoKey ?? null,
        nationalIdPhoto: profile.nationalIdPhotoKey
          ? this.storage.url(profile.nationalIdPhotoKey)
          : null,
        nationalIdPhotoKey: profile.nationalIdPhotoKey ?? null,
        logo: profile.logoKey ? this.storage.url(profile.logoKey) : null,
        logoKey: profile.logoKey ?? null,
        shopPhotos: (profile.shopPhotoKeys ?? []).map((key: string) => this.storage.url(key)),
        shopPhotoKeys: profile.shopPhotoKeys ?? [],
      },
      settings: {
        notifications: {
          ...this.switches(profile.settings?.notifications),
          newOffers: profile.settings?.notifications?.newOffers ?? true,
          newMessages: profile.settings?.notifications?.newMessages ?? true,
          announcements: profile.settings?.notifications?.announcements ?? true,
          quietHours: profile.settings?.notifications?.quietHours ?? null,
        },
        language: profile.settings?.language ?? 'ar',
      },
      account: {
        id: account ? String(account._id) : null,
        name: account?.name ?? null,
        mobile: account?.mobile ?? null,
        email: account?.email ?? null,
        lastActiveAt: account?.lastActiveAt ?? null,
        createdAt: (account as any)?.createdAt ?? null,
      },
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
    };
  }

  async apply(userId: string, dto: ApplyMerchantDto) {
    const existing = await this.profiles.findOne({ user: userId });
    if (existing) {
      throw conflict('MERCHANT_PROFILE_EXISTS', 'This account already has a shop profile');
    }

    const user = await this.users.findById(userId);
    if (!user) throw notFound('USER_NOT_FOUND', 'This account no longer exists');
    if (user.role === 'admin' || user.role === 'super_admin') {
      throw badRequest('FORBIDDEN_ROLE', 'An admin account cannot open a shop');
    }

    const profile = await this.profiles.create({
      user: user._id,
      contactName: dto.contactName,
      shopNameAr: dto.shopNameAr ?? null,
      shopNameEn: dto.shopNameEn ?? null,
      commercialRegistryNumber: dto.commercialRegistryNumber ?? null,
      taxCardNumber: dto.taxCardNumber ?? null,
      governorate: dto.governorate ?? null,
      area: dto.area ?? null,
      address: dto.address ?? null,
      mapLocation: dto.mapLocation ?? null,
      identityDocument: null,
      status: 'under_review',
      statusReason: null,
    });

    user.role = 'merchant';
    await user.save();

    // A new shop profile is one more request waiting for review.
    this.statsEvents.bump();
    return { merchant: await this.serialize(profile.toObject()) };
  }

  async findMine(userId: string) {
    const profile = await this.profiles.findOne({ user: userId }).lean();
    if (!profile) {
      throw notFound('MERCHANT_PROFILE_NOT_FOUND', 'This account has no shop profile yet');
    }
    return profile;
  }

  async getMine(userId: string) {
    const profile = await this.findMine(userId);
    return { merchant: await this.serialize(profile), steps: this.stepsFor(profile) };
  }

  /**
   * The four steps the stepper on screen 16 draws, derived from the status the admin
   * flow already keeps, so the app never has to invent them.
   */
  private stepsFor(profile: any) {
    const status = profile?.status ?? 'under_review';
    return {
      mobileVerified: 'done',
      applicationReceived: profile ? 'done' : 'pending',
      registryReview: status === 'under_review' ? 'in_progress' : 'done',
      marketAccess: status === 'approved' ? 'open' : 'locked',
    };
  }

  async updateMine(userId: string, dto: UpdateMerchantDto) {
    const profile = await this.findMine(userId);
    const fields: Record<string, unknown> = {};
    for (const field of [
      'contactName',
      'shopNameAr',
      'shopNameEn',
      'commercialRegistryNumber',
      'taxCardNumber',
      'governorate',
      'area',
      'address',
      'mapLocation',
    ] as const) {
      if (dto[field] !== undefined) fields[field] = dto[field];
    }
    if (Object.keys(fields).length === 0) {
      throw badRequest('VALIDATION_ERROR', 'Invalid request input', [
        { field: 'body', message: 'send at least one field to update' },
      ]);
    }

    // Screen 27: changing what identifies the shop sends an approved account back to
    // review. Prices stay visible meanwhile; trading waits until an admin looks again.
    const sensitive = ['shopNameAr', 'shopNameEn', 'commercialRegistryNumber'] as const;
    const touched = sensitive.filter(
      (field) => fields[field] !== undefined && fields[field] !== (profile as any)[field],
    );
    let sentBackToReview = (profile as any).status === 'approved' && touched.length > 0;
    if (sentBackToReview) {
      fields.status = 'under_review';
      fields.statusReason = 'عدّلت بيانات المحل، فالحساب رجع للمراجعة تاني';
      fields.reviewedAt = null;
      fields.reviewedBy = null;
    }
    // A registry number typed in later completes the commercial registry, which is a
    // change of identity document: same rule, same reviewer.
    const identityMoved = this.reviewAgainForIdentity(profile, fields);
    if (identityMoved) sentBackToReview = true;

    const updated = await this.profiles.findByIdAndUpdate(profile._id, { $set: fields }, { new: true }).lean();
    // Only a change that sends the account back to review moves a Home number; an address or a
    // logo does not.
    if (sentBackToReview) this.statsEvents.bump();
    return {
      merchant: await this.serialize(updated),
      sentBackToReview,
      reviewFields: touched,
    };
  }

  async updateSettings(userId: string, dto: UpdateSettingsDto) {
    const profile = await this.findMine(userId);
    const set: Record<string, unknown> = {};
    if (dto.language !== undefined) set['settings.language'] = dto.language;
    if (dto.notifications) {
      for (const [key, value] of Object.entries(dto.notifications)) {
        if (value !== undefined) set[`settings.notifications.${key}`] = value;
      }
    }
    if (Object.keys(set).length === 0) {
      throw badRequest('VALIDATION_ERROR', 'Invalid request input', [
        { field: 'body', message: 'send at least one setting' },
      ]);
    }
    const updated = await this.profiles
      .findByIdAndUpdate(profile._id, { $set: set }, { new: true })
      .lean();
    return { merchant: await this.serialize(updated) };
  }

  // --- files ---

  private assertImage(file: UploadedImage | undefined) {
    if (!file) {
      throw badRequest('FILE_REQUIRED', 'Attach the file in the "file" field', [
        { field: 'file', message: 'a file is required' },
      ]);
    }
    assertAcceptedImage(file.buffer, file.mimetype);
  }

  /**
   * Which document the reviewer is looking at, derived from what the merchant supplied.
   * A complete registry (number and photo) is the stronger document and wins; otherwise a
   * national ID photo stands in for it. Null means nothing to review yet.
   */
  private identityOf(profile: {
    commercialRegistryNumber?: string | null;
    registryPhotoKey?: string | null;
    nationalIdPhotoKey?: string | null;
  }): 'commercial_registry' | 'national_id' | null {
    const hasRegistry =
      Boolean((profile.commercialRegistryNumber ?? '').trim()) && Boolean(profile.registryPhotoKey);
    if (hasRegistry) return 'commercial_registry';
    if (profile.nationalIdPhotoKey) return 'national_id';
    return null;
  }

  /**
   * Screen 27's rule, applied to the identity document: an approved merchant who replaces
   * the document the reviewer approved goes back for review. The first upload, before any
   * approval, changes nothing.
   */
  private reviewAgainForIdentity(profile: any, fields: Record<string, unknown>): boolean {
    const before = profile.identityDocument ?? null;
    const after = this.identityOf({
      commercialRegistryNumber: (fields.commercialRegistryNumber as string) ?? profile.commercialRegistryNumber,
      registryPhotoKey: (fields.registryPhotoKey as string) ?? profile.registryPhotoKey,
      nationalIdPhotoKey: (fields.nationalIdPhotoKey as string) ?? profile.nationalIdPhotoKey,
    });
    fields.identityDocument = after;
    if (profile.status !== 'approved') return false;
    if (before === after) return false;
    fields.status = 'under_review';
    fields.statusReason = 'غيّرت مستند الهوية اللي اتراجع، فالحساب رجع للمراجعة تاني';
    fields.reviewedAt = null;
    fields.reviewedBy = null;
    return true;
  }

  /** The national ID photo: the document a merchant without a shop is reviewed on. */
  async setNationalIdPhoto(userId: string, file?: UploadedImage) {
    this.assertImage(file);
    const profile = await this.findMine(userId);
    const image = await toWebp(file!.buffer, file!.mimetype);
    const stored = await this.storage.put({
      buffer: image.buffer,
      mimeType: image.mimeType,
      prefix: 'identity',
      ownerId: userId,
    });
    const previous = profile.nationalIdPhotoKey;
    const fields: Record<string, unknown> = { nationalIdPhotoKey: stored.key };
    const sentBackToReview = this.reviewAgainForIdentity(profile, fields);
    await this.profiles.updateOne({ _id: profile._id }, { $set: fields });
    if (previous) await this.storage.remove(previous);
    const mine = await this.getMine(userId);
    return { ...mine, sentBackToReview };
  }

  async setRegistryPhoto(userId: string, file?: UploadedImage) {
    this.assertImage(file);
    const profile = await this.findMine(userId);
    const image = await toWebp(file!.buffer, file!.mimetype);
    const stored = await this.storage.put({
      buffer: image.buffer,
      mimeType: image.mimeType,
      prefix: 'registry',
      ownerId: userId,
    });
    const previous = profile.registryPhotoKey;
    const fields: Record<string, unknown> = { registryPhotoKey: stored.key };
    const sentBackToReview = this.reviewAgainForIdentity(profile, fields);
    await this.profiles.updateOne({ _id: profile._id }, { $set: fields });
    if (previous) await this.storage.remove(previous);
    const mine = await this.getMine(userId);
    return { ...mine, sentBackToReview };
  }

  async setLogo(userId: string, file?: UploadedImage) {
    this.assertImage(file);
    const profile = await this.findMine(userId);
    const image = await toWebp(file!.buffer, file!.mimetype);
    const stored = await this.storage.put({
      buffer: image.buffer,
      mimeType: image.mimeType,
      prefix: 'logo',
      ownerId: userId,
    });
    const previous = profile.logoKey;
    await this.profiles.updateOne({ _id: profile._id }, { $set: { logoKey: stored.key } });
    if (previous) await this.storage.remove(previous);
    return this.getMine(userId);
  }

  async addShopPhoto(userId: string, file?: UploadedImage) {
    this.assertImage(file);
    const profile = await this.findMine(userId);
    if ((profile.shopPhotoKeys ?? []).length >= MAX_SHOP_PHOTOS) {
      throw conflict('SHOP_PHOTO_LIMIT', `A shop can keep ${MAX_SHOP_PHOTOS} photos`);
    }
    const image = await toWebp(file!.buffer, file!.mimetype);
    const stored = await this.storage.put({
      buffer: image.buffer,
      mimeType: image.mimeType,
      prefix: 'shop',
      ownerId: userId,
    });
    await this.profiles.updateOne(
      { _id: profile._id },
      { $push: { shopPhotoKeys: stored.key } },
    );
    return this.getMine(userId);
  }

  async removeShopPhoto(userId: string, key: string) {
    const profile = await this.findMine(userId);
    if (!(profile.shopPhotoKeys ?? []).includes(key)) {
      throw notFound('FILE_NOT_FOUND', 'This photo is not on your shop');
    }
    await this.profiles.updateOne({ _id: profile._id }, { $pull: { shopPhotoKeys: key } });
    await this.storage.remove(key);
    return this.getMine(userId);
  }

  // --- admin side ---

  async listForAdmin(query: { status?: string; q?: string; page: number; limit: number }) {
    const status = query.status ?? 'under_review';
    if (status !== 'all' && !(MERCHANT_STATUSES as readonly string[]).includes(status)) {
      throw badRequest('VALIDATION_ERROR', 'Invalid request input', [
        { field: 'status', message: `status must be one of: ${MERCHANT_STATUSES.join(', ')}, all` },
      ]);
    }
    const filter: Record<string, unknown> = {};
    if (status !== 'all') filter.status = status;

    const q = (query.q ?? '').trim();
    if (q) {
      const term = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const or: Record<string, unknown>[] = [
        { shopNameAr: term },
        { shopNameEn: term },
        { contactName: term },
        { area: term },
        { governorate: term },
        { commercialRegistryNumber: term },
      ];
      // 0101234 and +20101234 are the same digits once the leading 0 or +20 is dropped.
      const digits = q.replace(/\D/g, '').replace(/^(20|0)/, '');
      if (digits.length >= 3) {
        const people = await this.users.find({ mobile: new RegExp(digits) }).select('_id').limit(200).lean();
        if (people.length) or.push({ user: { $in: people.map((p) => p._id) } });
      }
      filter.$or = or;
    }

    const [rows, total] = await Promise.all([
      this.profiles
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .lean(),
      this.profiles.countDocuments(filter),
    ]);

    return {
      count: rows.length,
      total,
      page: query.page,
      limit: query.limit,
      merchants: await Promise.all(rows.map((row) => this.serialize(row))),
    };
  }

  /**
   * The numbers on the dashboard home: merchants by status, and the market's last 24 hours.
   * Counts only, so it stays cheap enough to refresh every minute.
   */
  /** Merchant page id, display name and status for each account that has a profile. */
  async briefsByUserIds(userIds: string[]): Promise<Map<string, MerchantBrief>> {
    if (!userIds.length) return new Map();
    const rows = await this.profiles
      .find({ user: { $in: userIds.map((id) => new Types.ObjectId(id)) } })
      .select('user shopNameAr contactName status')
      .lean();
    return new Map(
      rows.map((p) => [String(p.user), { merchantId: String(p._id), shopName: merchantDisplayName(p), status: p.status }]),
    );
  }

  /** The account behind a merchant page. */
  async userIdOf(merchantId: string): Promise<string> {
    const profile = await this.profiles.findById(merchantId).select('user').lean();
    if (!profile) throw notFound('MERCHANT_NOT_FOUND', 'No merchant with this id');
    return String(profile.user);
  }

  async statsForAdmin(includeMerchants: boolean) {
    // One window for every number here: the last 24 hours, so a card's label and its count agree.
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [byStatus, openByType, postsToday, chatsToday, soldToday] = await Promise.all([
      // The merchant counts are a review tool, so they are only read for an admin who may review.
      includeMerchants ? this.profiles.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]) : Promise.resolve([]),
      // One grouped count instead of a total: a post is either a merchant selling (sale) or a
      // merchant asking to buy (wanted), and Home shows the two sides apart.
      this.posts.aggregate([{ $match: { status: 'open' } }, { $group: { _id: '$type', n: { $sum: 1 } } }]),
      this.posts.countDocuments({ createdAt: { $gte: since } }),
      this.chats.countDocuments({ createdAt: { $gte: since } }),
      this.posts.countDocuments({ status: 'closed', outcome: 'sold', updatedAt: { $gte: since } }),
    ]);
    let merchants: Record<string, number> | null = null;
    if (includeMerchants) {
      merchants = { under_review: 0, approved: 0, rejected: 0, suspended: 0 };
      for (const row of byStatus as { _id: string; n: number }[]) if (row._id in merchants) merchants[row._id] = row.n;
    }
    const openOfType = new Map((openByType as { _id: string; n: number }[]).map((row) => [row._id, row.n]));
    const sellOpen = openOfType.get('sale') ?? 0;
    const buyOpen = openOfType.get('wanted') ?? 0;
    return {
      merchants,
      market: { openPosts: sellOpen + buyOpen, sellOpen, buyOpen, postsLast24h: postsToday, chatsLast24h: chatsToday, soldLast24h: soldToday },
    };
  }

  async findForAdmin(id: string) {
    const profile = await this.profiles.findById(id).lean();
    if (!profile) throw notFound('MERCHANT_NOT_FOUND', 'No merchant with this id');
    return profile;
  }

  async getForAdmin(id: string) {
    return { merchant: await this.serialize(await this.findForAdmin(id)) };
  }

  async setStatus(
    id: string,
    adminId: string,
    status: 'approved' | 'rejected' | 'suspended',
    reason: string | null,
  ) {
    const profile = await this.findForAdmin(id);
    const updated = await this.profiles
      .findByIdAndUpdate(
        profile._id,
        {
          $set: {
            status,
            statusReason: status === 'approved' ? null : reason,
            reviewedBy: new Types.ObjectId(adminId),
            reviewedAt: new Date(),
          },
        },
        { new: true },
      )
      .lean();
    this.statsEvents.bump();
    return { merchant: await this.serialize(updated) };
  }

  /**
   * The numbers on screen 10: the three cards on top and the row counters under them.
   * Everything here is a count of what the merchant already has, so one call is enough.
   */
  async counters(userId: string) {
    const [
      chats,
      followedModels,
      followedBrands,
      openPosts,
      closedPosts,
      savedItems,
      savedOffers,
      savedArticles,
      unreadNotifications,
    ] = await Promise.all([
      this.chats.countDocuments({ participants: userId }),
      this.modelFollows.countDocuments({ merchant: userId }),
      this.brandFollows.countDocuments({ merchant: userId }),
      this.posts.countDocuments({ merchant: userId, status: 'open' }),
      this.posts.countDocuments({ merchant: userId, status: 'closed' }),
      this.savedItems.countDocuments({ merchant: userId }),
      this.savedItems.countDocuments({ merchant: userId, kind: 'offer' }),
      this.savedItems.countDocuments({ merchant: userId, kind: 'announcement' }),
      this.notifications.countDocuments({ recipient: userId, readAt: null }),
    ]);

    return {
      cards: { chats, following: followedModels + followedBrands, activePosts: openPosts },
      rows: {
        postsOpen: openPosts,
        postsClosed: closedPosts,
        followedModels,
        followedBrands,
        saved: savedItems,
        savedOffers,
        savedArticles,
        unreadNotifications,
      },
    };
  }
}
