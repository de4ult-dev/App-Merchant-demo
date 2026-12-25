import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { MarketPost, MarketPostDocument, POST_TYPES } from '../schemas/market-post.schema';
import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { User, UserDocument } from '../schemas/user.schema';
import { Chat, ChatDocument } from '../schemas/chat.schema';
import { ChatsService } from '../chats/chats.service';
import { PhoneModel, PhoneModelDocument } from '../catalog/phone-model.schema';
import { BrandFollow, BrandFollowDocument, ModelFollow, ModelFollowDocument } from '../schemas/follow.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { DistributorService } from '../distributor/distributor.service';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { badRequest, forbidden, notFound } from '../common/api-error';
import { ClosePostDto, CreatePostDto, PostsQueryDto, UpdatePostDto } from './dto/market.dto';

/** A merchant's words are words: every character a regular expression treats specially is literal. */
function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The open market: a merchant's own post, screen 05, the feed other merchants browse,
 * screen 20, my own list with views and chat counts, screen 24, and closing with an
 * outcome, screen 23. Buyer requests and private offers keep working beside it.
 */
@Injectable()
export class MarketService {
  constructor(
    @InjectModel(MarketPost.name) private readonly posts: Model<MarketPostDocument>,
    @InjectModel(MerchantProfile.name)
    private readonly profiles: Model<MerchantProfileDocument>,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectModel(Chat.name) private readonly chats: Model<ChatDocument>,
    private readonly chatsService: ChatsService,
    @InjectModel(PhoneModel.name) private readonly catalog: Model<PhoneModelDocument>,
    @InjectModel(ModelFollow.name) private readonly modelFollows: Model<ModelFollowDocument>,
    @InjectModel(BrandFollow.name) private readonly brandFollows: Model<BrandFollowDocument>,
    private readonly notifications: NotificationsService,
    private readonly distributor: DistributorService,
  ) {}

  /**
   * «سعر النهارده» for a page of posts: the platform's price for the variant a post names, falling
   * back to the model's own price, asked once for the whole page so the room opens in one request.
   */
  private async todayPrices(rows: any[]): Promise<Map<string, number | null>> {
    const out = new Map<string, number | null>();
    const models = rows.map((row) => (row.phoneModel ? String(row.phoneModel) : '')).filter(Boolean);
    if (!models.length) return out;

    const table = await this.distributor.platformPriceTable(models);
    for (const row of rows) {
      const model = row.phoneModel ? String(row.phoneModel) : '';
      const gb = row.storage ? Number(String(row.storage).replace(/[^0-9]/g, '')) : null;
      const exact = model && gb ? table.byVariant.get(`${model}|${row.colour ?? ''}|${gb}`) : undefined;
      out.set(String(row._id), exact ?? table.byModel.get(model) ?? null);
    }
    return out;
  }

  /**
   * The seller as the market shows them: shop name and area from the merchant profile,
   * nothing private. The design puts the shop name and a verified mark on every card.
   */
  private async sellersFor(merchants: any[]) {
    const ids = [...new Set(merchants.filter(Boolean).map((entry) => String(entry._id ?? entry)))];
    const sellers = new Map<string, any>();
    if (!ids.length) return sellers;

    const profiles = await this.profiles
      .find({ user: { $in: ids.map((id) => new Types.ObjectId(id)) } })
      .lean();
    const byUser = new Map((profiles as any[]).map((profile) => [String(profile.user), profile]));

    for (const merchant of merchants) {
      if (!merchant) continue;
      const id = String(merchant._id ?? merchant);
      const profile = byUser.get(id) ?? null;
      sellers.set(id, {
        id,
        /** What the card shows: the shop name, or the person's name when there is no shop. */
        displayName: (profile?.shopNameAr ?? '').trim() || profile?.contactName || merchant.name || null,
        shopNameAr: profile?.shopNameAr ?? null,
        shopNameEn: profile?.shopNameEn ?? null,
        name: profile?.contactName ?? merchant.name ?? null,
        area: profile?.area ?? null,
        governorate: profile?.governorate ?? null,
        verified: profile?.status === 'approved',
      });
    }
    return sellers;
  }

  private serialize(post: any, options: { seller?: any; viewerId?: string; chatCount?: number; todayPrice?: number | null } = {}) {
    const sellerId = String(post.merchant?._id ?? post.merchant);
    return {
      id: String(post._id),
      type: post.type,
      phoneModelId: post.phoneModel ? String(post.phoneModel) : null,
      brand: post.brand,
      model: post.model,
      storage: post.storage ?? null,
      colour: post.colour ?? null,
      condition: post.condition ?? null,
      quantity: post.quantity ?? 1,
      price: post.price,
      /** «سعر النهارده»: what the platform prices this phone at today, null when it has no price. */
      todayPrice: options.todayPrice ?? null,
      currency: post.currency,
      area: post.area ?? null,
      notes: post.notes ?? null,
      status: post.status,
      outcome: post.outcome ?? null,
      outcomeUnits: post.outcomeUnits ?? null,
      buyerKind: post.buyerKind ?? null,
      buyerMerchantId: post.buyerMerchant ? String(post.buyerMerchant) : null,
      closedAt: post.closedAt ?? null,
      views: post.views ?? 0,
      chatCount: options.chatCount ?? 0,
      isMine: options.viewerId ? sellerId === String(options.viewerId) : false,
      seller: options.seller === undefined ? undefined : options.seller,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
    };
  }

  async create(user: AuthUser, dto: CreatePostDto) {
    // A post has to name a model from the catalog: that is what lets a merchant who follows the
    // model or its brand be told about it, and what keeps the market's model names clean. Free text
    // is refused rather than guessed at.
    if (!dto.phoneModelId) {
      throw badRequest('POST_MODEL_REQUIRED', 'اختار الموديل من الكتالوج الأول قبل ما تنشر');
    }
    const picked = await this.catalog.findById(dto.phoneModelId).lean();
    if (!picked) {
      throw badRequest('PHONE_MODEL_NOT_FOUND', 'الموديل ده مش موجود في الكتالوج');
    }
    const profile = await this.profiles.findOne({ user: user.id }).lean();
    const created = await this.posts.create({
      merchant: new Types.ObjectId(user.id),
      type: dto.type,
      phoneModel: new Types.ObjectId(dto.phoneModelId),
      brand: (picked as any).brand,
      model: (picked as any).modelName,
      storage: dto.storage ?? null,
      colour: dto.colour ?? null,
      condition: dto.condition ?? null,
      quantity: dto.quantity ?? 1,
      price: dto.price,
      currency: 'EGP',
      area: dto.area ?? (profile as any)?.area ?? null,
      notes: dto.notes ?? null,
      status: 'open',
    });

    await this.tellFollowers(user, created as any, picked as any);
    const createdToday = await this.todayPrices([created as any]);
    return {
      post: this.serialize(created.toObject(), {
        viewerId: user.id,
        todayPrice: createdToday.get(String((created as any)._id)) ?? null,
      }),
    };
  }

  /**
   * Everyone following the model or its brand hears about a new post, on the followed sound: this
   * is the same pair of collections the price alerts read. The seller does not hear about his own
   * post, and neither does anyone who switched the follow off or paused it.
   */
  private async tellFollowers(user: AuthUser, post: any, model: any) {
    const [modelFollows, brandFollows] = await Promise.all([
      this.modelFollows.find({ phoneModel: model._id, notify: true, paused: false }).select('merchant').lean(),
      this.brandFollows.find({ brand: model.brand, notify: true }).select('merchant').lean(),
    ]);
    const recipients = new Set<string>();
    for (const row of modelFollows as any[]) recipients.add(String(row.merchant));
    for (const row of brandFollows as any[]) recipients.add(String(row.merchant));
    recipients.delete(String(user.id));
    if (!recipients.size) return;

    const what = `${model.brand} ${model.modelName}`;
    const wanted = post.type === 'wanted';
    await this.notifications.notifyMany([...recipients], {
      type: 'market_post',
      title: wanted ? `حد بيدور على ${what}` : `عرض جديد في السوق: ${what}`,
      body: `${post.price} ${post.currency} · ${post.area ?? ''}`.trim(),
      data: { postId: String(post._id), phoneModelId: String(model._id), brand: model.brand, model: model.modelName, price: post.price, type: post.type },
    });
  }

  /**
   * The feed: open posts by default, newest first, with the seller shown. The room asks for the
   * closed ones too, so an offer that went keeps its place in the timeline with the stamp on it.
   */
  async feed(user: AuthUser, query: PostsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const status = query.status ?? 'open';
    const filter: Record<string, unknown> = status === 'all' ? {} : { status };
    // The room scrolls up through the board, so it asks for what is older than the last offer it
    // drew. A cursor is what makes that stable: with an offset, one offer arriving between two
    // pages shifts every later page down and an offer is drawn twice or skipped.
    if (query.before) {
      const cursor = await this.posts.findById(query.before).select('createdAt').lean();
      if (!cursor) throw badRequest('INVALID_CURSOR', 'العرض اللي بتكمل منه مش موجود');
      const at = (cursor as any).createdAt as Date;
      filter.$and = [
        {
          $or: [
            { createdAt: { $lt: at } },
            { createdAt: at, _id: { $lt: new Types.ObjectId(String(query.before)) } },
          ],
        },
      ];
    }
    if (query.type && query.type !== 'all') {
      if (!(POST_TYPES as readonly string[]).includes(query.type)) {
        throw badRequest('POST_TYPE_INVALID', 'النوع لازم يكون sale أو wanted');
      }
      filter.type = query.type;
    }
    if (query.brand) filter.brand = new RegExp(`^${escapeRegex(query.brand.trim())}$`, 'i');
    if (query.q) {
      // What a merchant types in the market search is words, not a pattern: a bracket or a plus
      // used to reach the database as an invalid regular expression and came back as a 500.
      const term = new RegExp(escapeRegex(query.q.trim()), 'i');
      // The notes are where a seller writes what the phone actually is (sealed, warranty,
      // invoice), and the area is where the buyer looks, so both are part of the same search.
      filter.$or = [{ brand: term }, { model: term }, { notes: term }, { area: term }];
    }

    const [rows, total] = await Promise.all([
      this.posts
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(query.before ? 0 : (page - 1) * limit)
        .limit(limit)
        .populate('merchant', 'name shopNameAr shopNameEn area governorate status')
        .lean(),
      this.posts.countDocuments(filter),
    ]);

    const sellers = await this.sellersFor((rows as any[]).map((row) => row.merchant));
    const today = await this.todayPrices(rows as any[]);

    return {
      page,
      limit,
      total,
      posts: (rows as any[]).map((row) =>
        this.serialize(row, {
          viewerId: user.id,
          seller: sellers.get(String(row.merchant?._id ?? row.merchant)) ?? null,
          todayPrice: today.get(String(row._id)) ?? null,
        }),
      ),
    };
  }

  /** My own posts, closed ones included, with views and how many chats each opened. */
  async mine(user: AuthUser, query: PostsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: Record<string, unknown> = { merchant: new Types.ObjectId(user.id) };
    if (query.type && query.type !== 'all') filter.type = query.type;

    const [rows, total] = await Promise.all([
      this.posts
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.posts.countDocuments(filter),
    ]);

    const ids = (rows as any[]).map((row) => row._id);
    const chatCounts = ids.length
      ? await this.chats.aggregate([
          { $match: { post: { $in: ids } } },
          { $group: { _id: '$post', count: { $sum: 1 } } },
        ])
      : [];
    const countByPost = new Map(chatCounts.map((row: any) => [String(row._id), row.count]));
    const today = await this.todayPrices(rows as any[]);

    return {
      page,
      limit,
      total,
      counts: {
        open: await this.posts.countDocuments({ merchant: user.id, status: 'open' }),
        closed: await this.posts.countDocuments({ merchant: user.id, status: 'closed' }),
      },
      posts: (rows as any[]).map((row) =>
        this.serialize(row, {
          viewerId: user.id,
          chatCount: countByPost.get(String(row._id)) ?? 0,
          todayPrice: today.get(String(row._id)) ?? null,
        }),
      ),
    };
  }

  /** One post. Opening someone else's counts a view, screen 24 shows the number. */
  async one(user: AuthUser, id: string) {
    const post = await this.posts
      .findById(id)
      .populate('merchant', 'name shopNameAr shopNameEn area governorate status')
      .lean();
    if (!post) throw notFound('POST_NOT_FOUND', 'مفيش عرض بالرقم ده');

    const isMine = String((post as any).merchant?._id ?? (post as any).merchant) === String(user.id);
    if (!isMine) {
      await this.posts.updateOne({ _id: id }, { $inc: { views: 1 } });
      (post as any).views = ((post as any).views ?? 0) + 1;
    }
    const sellers = await this.sellersFor([(post as any).merchant]);
    const today = await this.todayPrices([post as any]);
    return {
      post: this.serialize(post, {
        viewerId: user.id,
        seller: sellers.get(String((post as any).merchant?._id ?? (post as any).merchant)) ?? null,
        todayPrice: today.get(String((post as any)._id)) ?? null,
      }),
    };
  }

  async update(user: AuthUser, id: string, dto: UpdatePostDto) {
    const post = await this.posts.findById(id);
    if (!post) throw notFound('POST_NOT_FOUND', 'مفيش عرض بالرقم ده');
    if (String(post.merchant) !== String(user.id)) {
      throw forbidden('NOT_YOUR_POST', 'العرض ده مش بتاعك');
    }
    if (post.status !== 'open') {
      throw badRequest('POST_CLOSED', 'العرض ده مقفول، مش هينفع تعدله');
    }

    const fields: Record<string, unknown> = {};
    if (dto.price !== undefined) fields.price = dto.price;
    if (dto.quantity !== undefined) fields.quantity = dto.quantity;
    if (dto.condition !== undefined) fields.condition = dto.condition;
    if (dto.colour !== undefined) fields.colour = dto.colour;
    if (dto.area !== undefined) fields.area = dto.area;
    if (dto.notes !== undefined) fields.notes = dto.notes;

    const updated = await this.posts.findByIdAndUpdate(id, { $set: fields }, { new: true }).lean();
    const today = await this.todayPrices([updated]);
    return { post: this.serialize(updated, { viewerId: user.id, todayPrice: today.get(String(id)) ?? null }) };
  }

  /** "كلّمه": open, or come back to, the thread with the seller of this post. */
  async openChat(user: AuthUser, id: string) {
    const post = await this.posts.findById(id).lean();
    if (!post) throw notFound('POST_NOT_FOUND', 'مفيش عرض بالرقم ده');
    if ((post as any).status !== 'open') {
      throw badRequest('POST_CLOSED', 'العرض ده مقفول، مش هينفع تكلم صاحبه');
    }
    return this.chatsService.openForPost(user.id, post);
  }

  /** Screen 23: close it with what happened, how many units and who took them. */
  async close(user: AuthUser, id: string, dto: ClosePostDto) {
    const post = await this.posts.findById(id);
    if (!post) throw notFound('POST_NOT_FOUND', 'مفيش عرض بالرقم ده');
    if (String(post.merchant) !== String(user.id)) {
      throw forbidden('NOT_YOUR_POST', 'العرض ده مش بتاعك');
    }
    if (post.status === 'closed') {
      throw badRequest('POST_ALREADY_CLOSED', 'العرض ده مقفول خلاص');
    }
    if (dto.buyerKind === 'merchant' && !dto.buyerMerchantId) {
      throw badRequest('BUYER_MERCHANT_REQUIRED', 'اختار التاجر اللي اشترى');
    }

    const updated = await this.posts
      .findByIdAndUpdate(
        id,
        {
          $set: {
            status: 'closed',
            outcome: dto.result,
            outcomeUnits: dto.units ?? (dto.result === 'sold' ? post.quantity : 0),
            buyerKind: dto.result === 'sold' ? (dto.buyerKind ?? null) : null,
            buyerMerchant:
              dto.buyerKind === 'merchant' ? new Types.ObjectId(dto.buyerMerchantId) : null,
            closedAt: new Date(),
          },
        },
        { new: true },
      )
      .lean();

    const today = await this.todayPrices([updated]);
    return { post: this.serialize(updated, { viewerId: user.id, todayPrice: today.get(String(id)) ?? null }) };
  }
}
