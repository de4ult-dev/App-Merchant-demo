import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { DistributorPrice, DistributorPriceDocument } from './distributor-price.schema';
import { PriceSnapshot, PriceSnapshotDocument } from './price-snapshot.schema';
import { User, UserDocument } from '../schemas/user.schema';
import { CatalogService } from '../catalog/catalog.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { conflict, notFound } from '../common/api-error';
import { dayFromDateString, startOfZoneDay, zoneParts } from '../common/utils/day';
import { AppConfig } from '../config/app-config';
import { normalizeMobile } from '../auth/otp/otp.service';
import {
  AdminSellingPriceQueryDto,
  ChangesQueryDto,
  MarketQueryDto,
  SetSellingPriceDto,
} from './dto/distributor.dto';

@Injectable()
export class DistributorService {
  constructor(
    @InjectModel(DistributorPrice.name)
    private readonly prices: Model<DistributorPriceDocument>,
    @InjectModel(PriceSnapshot.name)
    private readonly snapshots: Model<PriceSnapshotDocument>,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    private readonly catalog: CatalogService,
    private readonly notifications: NotificationsService,
    private readonly config: AppConfig,
  ) {}

  /** The app counts a day from midnight in its own timezone, not the server's. */
  private startOfDay(date: Date): Date {
    return startOfZoneDay(date, this.config.timezone);
  }

  private dayKey(date: Date): string {
    return zoneParts(date, this.config.timezone).dateKey;
  }

  /** A super admin turns an account into a distributor, with the company it prices for. */
  async createDistributor(dto: { mobile: string; companyName: string }) {
    const mobile = normalizeMobile(dto.mobile);
    let user = await this.users.findOne({ mobile });

    if (user && (user.role === 'admin' || user.role === 'super_admin')) {
      throw conflict('DISTRIBUTOR_IS_ADMIN', 'An admin account cannot also be a distributor');
    }
    if (user && user.role === 'distributor') {
      throw conflict('DISTRIBUTOR_EXISTS', 'This account is already a distributor');
    }
    if (user && user.role === 'merchant') {
      throw conflict('DISTRIBUTOR_IS_MERCHANT', 'A merchant account cannot also be a distributor');
    }

    if (!user) {
      user = await this.users.create({
        mobile,
        name: dto.companyName.trim(),
        role: 'distributor',
        companyName: dto.companyName.trim(),
        permissions: [],
      });
    } else {
      user.role = 'distributor';
      user.companyName = dto.companyName.trim();
      await user.save();
    }

    return {
      distributor: {
        id: String(user._id),
        mobile: user.mobile,
        name: user.name ?? null,
        companyName: user.companyName ?? null,
        role: user.role,
      },
    };
  }

  async overview(user: AuthUser) {
    const account = await this.users.findById(user.id).lean();
    const [count, last] = await Promise.all([
      this.prices.countDocuments({ distributor: user.id }),
      this.prices.findOne({ distributor: user.id }).sort({ updatedAt: -1 }).lean(),
    ]);
    return {
      distributor: {
        id: user.id,
        companyName: account?.companyName ?? null,
        mobile: account?.mobile ?? null,
        pricedModelCount: count,
        lastUpdatedAt: last ? (last as any).updatedAt : null,
      },
    };
  }

  async listOwn(user: AuthUser) {
    const rows = await this.prices
      .find({ distributor: user.id })
      .sort({ updatedAt: -1 })
      .populate('phoneModel', 'brand modelName aliases releaseYear specs')
      .lean();

    return {
      count: rows.length,
      prices: rows.map((row) => ({
        phoneModel: this.modelBrief(row.phoneModel),
        colour: row.colour ?? null,
        storageGb: row.storageGb ?? null,
        sellingPrice: row.sellingPrice,
        currency: row.currency,
        note: row.note ?? null,
        updatedAt: (row as any).updatedAt,
      })),
    };
  }

  /**
   * One selling price per distributor per phone model: setting it again replaces the
   * number. It is the price the distributor sells at, not a wholesale price.
   */
  async setSellingPrice(user: AuthUser, phoneModelId: string, dto: SetSellingPriceDto) {
    return this.writePrice(user.id, user.id, phoneModelId, dto);
  }

  /**
   * Writes one price for a source (a distributor, or the platform's own price list) and keeps the
   * history. The actor is who pressed save: the distributor itself, or the admin pricing for the platform.
   */
  private async writePrice(sourceId: string, actorId: string, phoneModelId: string, dto: SetSellingPriceDto) {
    const model = await this.catalog.getOne(phoneModelId).catch(() => null);
    if (!model) throw notFound('PHONE_MODEL_NOT_FOUND', 'مفيش موديل بالرقم ده');

    // A variant is a colour plus a storage. Sending neither keeps the model-level price
    // that every row written before variants uses.
    const colour = dto.colour ? String(dto.colour).trim() : null;
    const storageGb = dto.storageGb ?? null;
    const variantKey = { colour, storageGb };

    const before = await this.prices
      .findOne({
        distributor: sourceId,
        phoneModel: new Types.ObjectId(phoneModelId),
        colour,
        storageGb,
      })
      .lean();

    const updated = await this.prices.findOneAndUpdate(
      {
        distributor: sourceId,
        phoneModel: new Types.ObjectId(phoneModelId),
        colour,
        storageGb,
      },
      {
        $setOnInsert: {
          distributor: sourceId,
          phoneModel: new Types.ObjectId(phoneModelId),
          ...variantKey,
        },
        $set: {
          sellingPrice: dto.sellingPrice,
          currency: dto.currency ?? 'EGP',
          note: dto.note ?? null,
          updatedBy: new Types.ObjectId(actorId),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    // Only a real move is history: saving the same number again is not a price change.
    const previousPrice = before ? before.sellingPrice : null;
    if (previousPrice === null || previousPrice !== dto.sellingPrice) {
      await this.snapshots.create({
        phoneModel: new Types.ObjectId(phoneModelId),
        distributor: new Types.ObjectId(sourceId),
        colour,
        storageGb,
        price: dto.sellingPrice,
        previousPrice,
        currency: updated.currency,
        recordedAt: new Date(),
        changedBy: new Types.ObjectId(actorId),
      });

      // Followers hear about the price the app shows, which is the platform's: a trader account
      // saving its own number is not a move anybody sees.
      if (String(sourceId) === String(await this.platformSourceId())) await this.notifications.priceMoved({
        phoneModelId,
        price: dto.sellingPrice,
        previousPrice,
        currency: updated.currency,
        exceptUserId: actorId,
      });
    }

    return {
      distributorPrice: {
        phoneModel: (model as any).phoneModel,
        colour: updated.colour ?? null,
        storageGb: updated.storageGb ?? null,
        sellingPrice: updated.sellingPrice,
        currency: updated.currency,
        note: updated.note ?? null,
        updatedAt: (updated as any).updatedAt,
      },
    };
  }

  async removeSellingPrice(
    user: AuthUser,
    phoneModelId: string,
    query: { colour?: string; storageGb?: number } = {},
  ) {
    const removed = await this.prices.findOneAndDelete({
      distributor: user.id,
      phoneModel: phoneModelId,
      colour: query.colour ? String(query.colour).trim() : null,
      storageGb: query.storageGb ?? null,
    });
    if (!removed) {
      throw notFound('SELLING_PRICE_NOT_FOUND', 'You have no selling price for this phone model');
    }
    return { deleted: true, phoneModelId };
  }

  // --- the platform's own price list (admins with the prices permission) ---

  /** Not a phone number, so nobody can ever sign in to it. */
  static readonly PLATFORM_SOURCE_MOBILE = 'platform-prices';
  private platformSourceCache: string | null = null;

  /**
   * The platform's prices are kept under one source account, "سوق موبايل", whatever admin enters
   * them: the app then shows one price per model, not one per admin. Created the first time it's needed.
   */
  /**
   * For the dashboard home: were the prices kept today. How many models had their platform price
   * set or changed since midnight, when the last change was, and how many catalog models still
   * have no platform price at all (those show «لسه ملوش سعر» in the app).
   */
  async adminPriceStats() {
    const source = new Types.ObjectId(await this.platformSourceId());
    const dayStart = this.startOfDay(new Date());
    const [today, priced, last, catalog] = await Promise.all([
      this.prices.distinct('phoneModel', { distributor: source, updatedAt: { $gte: dayStart } }),
      this.prices.distinct('phoneModel', { distributor: source }),
      this.prices.findOne({ distributor: source }).sort({ updatedAt: -1 }).select('updatedAt').lean(),
      this.catalog.search({ page: 1, limit: 1 } as any),
    ]);
    return {
      updatedToday: today.length,
      unpricedModels: Math.max(0, (catalog.total ?? 0) - priced.length),
      lastUpdatedAt: (last as any)?.updatedAt ?? null,
    };
  }

  async platformSourceId(): Promise<string> {
    if (this.platformSourceCache) return this.platformSourceCache;
    const name = 'سوق موبايل';
    const source = await this.users
      .findOneAndUpdate(
        { mobile: DistributorService.PLATFORM_SOURCE_MOBILE },
        {
          $setOnInsert: {
            mobile: DistributorService.PLATFORM_SOURCE_MOBILE,
            role: 'distributor',
            name,
            companyName: name,
            permissions: [],
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
      .lean();
    this.platformSourceCache = String(source!._id);
    return this.platformSourceCache;
  }

  async adminSetPrice(admin: AuthUser, phoneModelId: string, dto: SetSellingPriceDto) {
    const result = await this.writePrice(await this.platformSourceId(), admin.id, phoneModelId, dto);
    return { price: result.distributorPrice };
  }

  /**
   * The platform's own prices, keyed the way a post names its phone: by model, and by the exact
   * variant where the platform priced that variant. A trader's number is never in here - the price
   * a phone carries is the platform's, which is the rule the price board already follows.
   */
  async platformPriceTable(
    modelIds: string[],
  ): Promise<{ byVariant: Map<string, number>; byModel: Map<string, number> }> {
    const byVariant = new Map<string, number>();
    const byModel = new Map<string, number>();
    const ids = [...new Set(modelIds.filter(Boolean))];
    if (!ids.length) return { byVariant, byModel };

    const platformId = new Types.ObjectId(await this.platformSourceId());
    const rows = (await this.prices
      .find({ distributor: platformId, phoneModel: { $in: ids.map((id) => new Types.ObjectId(id)) } })
      .select('phoneModel colour storageGb sellingPrice')
      .lean()) as any[];

    for (const row of rows) {
      const price = row.sellingPrice;
      if (typeof price !== 'number') continue;
      const model = String(row.phoneModel);
      byVariant.set(`${model}|${row.colour ?? ''}|${row.storageGb ?? ''}`, price);
      const best = byModel.get(model);
      if (best === undefined || price < best) byModel.set(model, price);
    }
    return { byVariant, byModel };
  }

  async adminRemovePrice(phoneModelId: string, query: { colour?: string; storageGb?: number } = {}) {
    const removed = await this.prices.findOneAndDelete({
      distributor: await this.platformSourceId(),
      phoneModel: phoneModelId,
      colour: query.colour ? String(query.colour).trim() : null,
      storageGb: query.storageGb ?? null,
    });
    if (!removed) throw notFound('SELLING_PRICE_NOT_FOUND', 'No platform price for this phone model or variant');
    return { deleted: true, phoneModelId };
  }

  /**
   * The pricing board: catalog models (searchable, by brand) with the platform's price for the model
   * and for each variant, the price before the last change, when it changed and which admin changed it.
   */
  async adminPriceBoard(query: { q?: string; brand?: string; page?: number; limit?: number; unpriced?: boolean }) {
    const source = await this.platformSourceId();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    let models: any;
    if (query.unpriced) {
      // "No platform price yet" is a property of the whole result, not of one page, so the
      // catalog is walked (capped) and the filtered list is paged here.
      const all = await this.catalog.search({ q: query.q, brand: query.brand, page: 1, limit: 500 } as any);
      const allIds = all.phoneModels.map((m: any) => new Types.ObjectId(m.id));
      const pricedRows = allIds.length
        ? await this.prices.find({ distributor: source, phoneModel: { $in: allIds } }).select('phoneModel').lean()
        : [];
      const pricedIds = new Set(pricedRows.map((row: any) => String(row.phoneModel)));
      const open = all.phoneModels.filter((m: any) => !pricedIds.has(String(m.id)));
      const from = (page - 1) * limit;
      models = {
        count: open.slice(from, from + limit).length,
        total: open.length,
        page,
        limit,
        phoneModels: open.slice(from, from + limit),
      };
    } else {
      models = await this.catalog.search({ q: query.q, brand: query.brand, page, limit } as any);
    }
    const ids = models.phoneModels.map((m: any) => new Types.ObjectId(m.id));

    const [rows, lastMoves, marketRows, storageMarketRows] = await Promise.all([
      this.prices
        .find({ distributor: source, phoneModel: { $in: ids } })
        .populate('updatedBy', 'name mobile')
        .lean(),
      this.snapshots.aggregate([
        { $match: { distributor: new Types.ObjectId(source), phoneModel: { $in: ids } } },
        { $sort: { recordedAt: -1 } },
        {
          $group: {
            _id: { phoneModel: '$phoneModel', colour: '$colour', storageGb: '$storageGb' },
            previousPrice: { $first: '$previousPrice' },
            changedAt: { $first: '$recordedAt' },
          },
        },
      ]),
      // What the rest of the market already charges for the model, so an admin entering a
      // platform price can see it. The platform source is left out so the column never
      // reports the board's own number back to it.
      ids.length
        ? this.prices.aggregate([
            { $match: { phoneModel: { $in: ids }, distributor: { $ne: new Types.ObjectId(source) } } },
            {
              $group: {
                _id: '$phoneModel',
                lowest: { $min: '$sellingPrice' },
                highest: { $max: '$sellingPrice' },
                currency: { $first: '$currency' },
                who: { $addToSet: '$distributor' },
              },
            },
            { $project: { lowest: 1, highest: 1, currency: 1, distributors: { $size: '$who' } } },
          ])
        : Promise.resolve([]),
      // The same reference per storage version: a 256GB and a 1TB of one model are not the same
      // market, and an admin pricing one of them needs the number for that one.
      ids.length
        ? this.prices.aggregate([
            {
              $match: {
                phoneModel: { $in: ids },
                distributor: { $ne: new Types.ObjectId(source) },
                storageGb: { $ne: null },
              },
            },
            {
              $group: {
                _id: { phoneModel: '$phoneModel', storageGb: '$storageGb' },
                lowest: { $min: '$sellingPrice' },
                highest: { $max: '$sellingPrice' },
                who: { $addToSet: '$distributor' },
              },
            },
            {
              $project: {
                lowest: 1,
                highest: 1,
                distributors: { $size: '$who' },
              },
            },
          ])
        : Promise.resolve([]),
    ]);
    const marketOf = new Map(marketRows.map((row: any) => [String(row._id), row]));
    const storageMarketOf = new Map<string, any[]>();
    for (const row of storageMarketRows as any[]) {
      const k = String(row._id.phoneModel);
      const list = storageMarketOf.get(k) ?? [];
      list.push({ storageGb: row._id.storageGb, lowest: row.lowest ?? null, highest: row.highest ?? null, distributors: row.distributors ?? 0 });
      storageMarketOf.set(k, list);
    }

    const key = (m: unknown, c: unknown, g: unknown) => `${String(m)}|${c ?? ''}|${g ?? ''}`;
    const moves = new Map(lastMoves.map((x: any) => [key(x._id.phoneModel, x._id.colour, x._id.storageGb), x]));
    const byModel = new Map<string, any[]>();
    for (const row of rows as any[]) {
      const k = String(row.phoneModel);
      const move = moves.get(key(row.phoneModel, row.colour, row.storageGb));
      const list = byModel.get(k) ?? [];
      list.push({
        colour: row.colour ?? null,
        storageGb: row.storageGb ?? null,
        sellingPrice: row.sellingPrice,
        previousPrice: move?.previousPrice ?? null,
        currency: row.currency,
        note: row.note ?? null,
        updatedAt: row.updatedAt,
        updatedBy: row.updatedBy ? { id: String(row.updatedBy._id), name: row.updatedBy.name ?? null, mobile: row.updatedBy.mobile ?? null } : null,
      });
      byModel.set(k, list);
    }

    return {
      count: models.count,
      total: models.total,
      page: models.page,
      limit: models.limit,
      models: models.phoneModels.map((m: any) => ({
        phoneModel: m,
        market: marketOf.has(String(m.id))
          ? {
              lowest: marketOf.get(String(m.id)).lowest ?? null,
              highest: marketOf.get(String(m.id)).highest ?? null,
              distributors: marketOf.get(String(m.id)).distributors ?? 0,
              currency: marketOf.get(String(m.id)).currency ?? null,
            }
          : null,
        storageMarket: (storageMarketOf.get(String(m.id)) ?? []).sort(
          (a, b) => (a.storageGb ?? 0) - (b.storageGb ?? 0),
        ),
        prices: (byModel.get(m.id) ?? []).sort(
          (a, b) => (a.storageGb ?? 0) - (b.storageGb ?? 0) || String(a.colour ?? '').localeCompare(String(b.colour ?? '')),
        ),
      })),
    };
  }

  /** Every change to the platform's price for one model, newest first, with who made it. */
  async adminPriceHistory(phoneModelId: string, limit = 50) {
    const rows = await this.snapshots
      .find({ distributor: await this.platformSourceId(), phoneModel: phoneModelId })
      .sort({ recordedAt: -1 })
      .limit(Math.min(Math.max(limit, 1), 200))
      .populate('changedBy', 'name mobile')
      .lean();
    return {
      count: rows.length,
      changes: rows.map((row: any) => ({
        colour: row.colour ?? null,
        storageGb: row.storageGb ?? null,
        price: row.price,
        previousPrice: row.previousPrice ?? null,
        currency: row.currency,
        recordedAt: row.recordedAt,
        changedBy: row.changedBy ? { id: String(row.changedBy._id), name: row.changedBy.name ?? null, mobile: row.changedBy.mobile ?? null } : null,
      })),
    };
  }

  /** The admin view of the selling prices the distributors have entered. */
  async listAll(query: AdminSellingPriceQueryDto) {
    const filter: Record<string, unknown> = {};
    if (query.distributorId) filter.distributor = query.distributorId;
    if (query.phoneModelId) filter.phoneModel = query.phoneModelId;

    const page = query.page ?? 1;
    const limit = query.limit ?? 50;

    const [rows, total] = await Promise.all([
      this.prices
        .find(filter)
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('phoneModel', 'brand modelName')
        .populate('distributor', 'name companyName mobile')
        .lean(),
      this.prices.countDocuments(filter),
    ]);

    return {
      count: rows.length,
      total,
      page,
      limit,
      prices: rows.map((row) => ({
        phoneModel: this.modelBrief(row.phoneModel),
        distributor: {
          id: String((row.distributor as any)?._id ?? row.distributor),
          companyName: (row.distributor as any)?.companyName ?? null,
          name: (row.distributor as any)?.name ?? null,
          mobile: (row.distributor as any)?.mobile ?? null,
        },
        sellingPrice: row.sellingPrice,
        currency: row.currency,
        note: row.note ?? null,
        updatedAt: (row as any).updatedAt,
      })),
    };
  }

  /**
   * The variants of one model with their prices. Every colour and storage the model lists
   * is here. A variant nobody priced explicitly inherits the price the model already
   * shows - the model-level price when there is one, otherwise the cheapest priced
   * variant - and says so with inherited: true, so the app can label it.
   */
  private variantSummary(model: any, priced: any[]) {
    const storageOptions: number[] = model?.specs?.storageOptionsGb ?? [];
    const colours: string[] = model?.colours ?? [];

    const known = priced.map((row) => ({
      colour: row._id?.colour ?? row.colour ?? null,
      storageGb: row._id?.storageGb ?? row.storageGb ?? null,
      lowestSellingPrice: row.lowestSellingPrice ?? row.sellingPrice ?? null,
      highestSellingPrice: row.highestSellingPrice ?? row.sellingPrice ?? null,
      distributorCount: row.distributorCount ?? 1,
      currency: row.currency ?? null,
      updatedAt: row.updatedAt ?? null,
    }));

    // A model with no colours or no storages listed cannot name its variants, so the
    // priced rows are the whole answer.
    if (!colours.length || !storageOptions.length) return known;

    const seen = new Set(known.map((row) => `${row.colour ?? ''}|${row.storageGb ?? ''}`));
    const modelLevel = known.find((row) => row.colour === null && row.storageGb === null) ?? null;
    const explicit = known.filter((row) => !(row.colour === null && row.storageGb === null));
    const cheapest = explicit.reduce<any | null>(
      (best, row) =>
        row.lowestSellingPrice !== null && (best === null || row.lowestSellingPrice < best.lowestSellingPrice)
          ? row
          : best,
      null,
    );
    // The rule the owner set: price one colour and the rest of the colours take the same
    // price. A variant never comes back empty while the model has any price at all.
    const fallback = modelLevel ?? cheapest;

    const missing: any[] = [];
    for (const colour of colours) {
      for (const storageGb of storageOptions) {
        if (seen.has(`${colour}|${storageGb}`)) continue;
        missing.push({
          colour,
          storageGb,
          lowestSellingPrice: fallback?.lowestSellingPrice ?? null,
          highestSellingPrice: fallback?.highestSellingPrice ?? null,
          distributorCount: fallback?.distributorCount ?? 0,
          currency: fallback?.currency ?? null,
          updatedAt: fallback?.updatedAt ?? null,
          inherited: Boolean(fallback),
          inheritedFrom: fallback ? (modelLevel ? 'model' : 'cheapest_variant') : null,
        });
      }
    }
    return [
      ...known.map((row) => ({ ...row, inherited: false, inheritedFrom: null })),
      ...missing,
    ];
  }

  /** What the app's price page reads: the selling-price range across distributors. */
  async market(query: MarketQueryDto) {
    const search = await this.catalog.search({
      q: query.q,
      brand: query.brand,
      page: query.page ?? 1,
      limit: query.limit ?? 20,
    });
    const ids = search.phoneModels.map((model: any) => new Types.ObjectId(model.id));

    // His rule: the price the page shows is the admin's price for that variant, and the traders'
    // price only while the admin has not entered one for it. So the platform's own rows are read
    // apart from the traders': where a platform row exists for a variant it is the price shown,
    // and where it does not, the traders' lowest stands in until an admin saves one.
    const platformId = new Types.ObjectId(await this.platformSourceId());
    const traderRows = ids.length
      ? await this.prices.aggregate([
          { $match: { phoneModel: { $in: ids }, distributor: { $ne: platformId } } },
          {
            $group: {
              _id: { phoneModel: '$phoneModel', colour: '$colour', storageGb: '$storageGb' },
              lowestSellingPrice: { $min: '$sellingPrice' },
              highestSellingPrice: { $max: '$sellingPrice' },
              distributorCount: { $sum: 1 },
              currency: { $first: '$currency' },
              updatedAt: { $max: '$updatedAt' },
            },
          },
        ])
      : [];
    const adminRows = ids.length
      ? await this.prices.aggregate([
          { $match: { phoneModel: { $in: ids }, distributor: platformId } },
          {
            $group: {
              _id: { phoneModel: '$phoneModel', colour: '$colour', storageGb: '$storageGb' },
              sellingPrice: { $min: '$sellingPrice' },
              currency: { $first: '$currency' },
              updatedAt: { $max: '$updatedAt' },
            },
          },
        ])
      : [];

    const variantKey = (m: unknown, c: unknown, g: unknown) => `${String(m)}|${c ?? ''}|${g ?? ''}`;
    const adminByKey = new Map<string, any>(
      (adminRows as any[]).map((row) => [variantKey(row._id.phoneModel, row._id.colour, row._id.storageGb), row]),
    );

    // His rule: the price page shows admin prices only. A trader's number is never a phone's
    // price there, so the traders' aggregates are kept apart as a reference and never fill a row.
    const adminMoves = ids.length
      ? await this.snapshots.aggregate([
          { $match: { distributor: platformId, phoneModel: { $in: ids } } },
          { $sort: { recordedAt: -1 } },
          {
            $group: {
              _id: { phoneModel: '$phoneModel', colour: '$colour', storageGb: '$storageGb' },
              previousPrice: { $first: '$previousPrice' },
              changedAt: { $first: '$recordedAt' },
            },
          },
        ])
      : [];
    const moveByKey = new Map<string, any>(
      (adminMoves as any[]).map((row) => [variantKey(row._id.phoneModel, row._id.colour, row._id.storageGb), row]),
    );

    const variantGroups: any[] = [...adminByKey.entries()].map(([key, admin]) => {
      const move = moveByKey.get(key);
      return {
        _id: admin._id,
        lowestSellingPrice: admin.sellingPrice,
        highestSellingPrice: admin.sellingPrice,
        distributorCount: 1,
        currency: admin.currency,
        updatedAt: admin.updatedAt,
        previousPrice: move?.previousPrice ?? null,
        changedAt: move?.changedAt ?? null,
        source: 'admin',
      };
    });
    adminByKey.clear();

    // What the traders charge, kept for the reference the admin board uses, never for a row.
    const traderByKey = new Map<string, any>();
    for (const row of traderRows as any[]) {
      traderByKey.set(variantKey(row._id.phoneModel, row._id.colour, row._id.storageGb), row);
    }

    const variantsByModel = new Map<string, any[]>();
    for (const row of variantGroups as any[]) {
      const key = String(row._id.phoneModel);
      const list = variantsByModel.get(key) ?? [];
      list.push(row);
      variantsByModel.set(key, list);
    }

    // The headline range follows the same rule as the lines under it: once the admin has priced
    // any storage of a model, the model's number comes from admin prices only. A traders' number
    // for a storage the admin has not priced yet must not become the model's headline.
    const byModel = new Map<string, any>();
    for (const [modelId, list] of variantsByModel) {
      const admin = list.filter((row) => row.source === 'admin');
      const priced = admin;
      const shown = priced.map((row) => row.lowestSellingPrice).filter((price) => price !== null && price !== undefined) as number[];
      if (!shown.length) continue;
      const highs = priced.map((row) => row.highestSellingPrice).filter((price) => price !== null && price !== undefined) as number[];
      const latest = list
        .filter((row) => row.changedAt)
        .sort((a, b) => new Date(b.changedAt).getTime() - new Date(a.changedAt).getTime())[0];
      // The row's previous price is the headline's, not one variant's: the cheapest price as it
      // stood before the latest day of moves. A variant moved that day counts at its old price,
      // the rest at their current one, so a move above the cheapest leaves the headline still.
      const sameDay = (at: unknown) => latest && at && new Date(at as string).toDateString() === new Date(latest.changedAt).toDateString();
      const before = priced
        .map((row) => (sameDay(row.changedAt) && row.previousPrice != null ? row.previousPrice : row.lowestSellingPrice))
        .filter((price) => price !== null && price !== undefined) as number[];
      byModel.set(modelId, {
        lowestSellingPrice: Math.min(...shown),
        highestSellingPrice: highs.length ? Math.max(...highs, ...shown) : Math.max(...shown),
        distributorCount: 1,
        currency: list.find((row) => row.currency)?.currency ?? null,
        updatedAt: list.map((row) => row.updatedAt).filter(Boolean).sort().pop() ?? null,
        previousPrice: latest && before.length ? Math.min(...before) : null,
        changedAt: latest?.changedAt ?? null,
      });
    }

    return {
      count: search.phoneModels.length,
      total: search.total,
      page: search.page,
      limit: search.limit,
      prices: search.phoneModels.map((model: any) => {
        const group = byModel.get(model.id);
        return {
          phoneModel: { id: model.id, brand: model.brand, model: model.model, colours: model.colours ?? [] },
          variants: this.variantSummary(model, variantsByModel.get(model.id) ?? []),
          // Null when the admin has not priced this model: the app shows it as unpriced rather
          // than borrowing a trader's number.
          lowestSellingPrice: group ? group.lowestSellingPrice : null,
          highestSellingPrice: group ? group.highestSellingPrice : null,
          distributorCount: group ? group.distributorCount : 0,
          currency: group ? group.currency : null,
          updatedAt: group ? group.updatedAt : null,
          priced: Boolean(group),
          previousPrice: group?.previousPrice ?? null,
          changedAt: group?.changedAt ?? null,
          // The traders' range, for a screen that wants it as a reference only: never a row's price.
          market: (() => {
            const traders = (traderRows as any[]).filter((row) => String(row._id.phoneModel) === String(model.id));
            if (!traders.length) return null;
            const lows = traders.map((row) => row.lowestSellingPrice).filter((price) => price !== null);
            const highs = traders.map((row) => row.highestSellingPrice).filter((price) => price !== null);
            return { lowest: lows.length ? Math.min(...lows) : null, highest: highs.length ? Math.max(...highs) : null, distributors: Math.max(...traders.map((row) => row.distributorCount ?? 0)) };
          })(),
        };
      }),
    };
  }

  async marketForModel(phoneModelId: string) {
    const model = await this.catalog.getOne(phoneModelId).catch(() => null);
    if (!model) throw notFound('PHONE_MODEL_NOT_FOUND', 'No phone model with this id');

    // The phone page reads the same prices the price list does: the platform's, entered by the
    // admins. A trader account's number never stands in for a variant the admins have not priced.
    const platformId = String(await this.platformSourceId());
    const rows = await this.prices
      .find({ phoneModel: phoneModelId, distributor: new Types.ObjectId(platformId) })
      .sort({ sellingPrice: 1 })
      .populate('distributor', 'name companyName')
      .lean();

    const shown = new Map<string, any>();
    for (const row of rows as any[]) {
      const key = `${row.colour ?? ''}|${row.storageGb ?? ''}`;
      const isAdmin = String(row.distributor?._id ?? row.distributor) === platformId;
      const current = shown.get(key);
      if (!current) {
        shown.set(key, { colour: row.colour ?? null, storageGb: row.storageGb ?? null, price: row.sellingPrice, admin: isAdmin });
      } else if (isAdmin) {
        shown.set(key, { ...current, price: row.sellingPrice, admin: true });
      }
    }
    const pricedRows = [...shown.values()].map((row) => ({
      colour: row.colour,
      storageGb: row.storageGb,
      lowestSellingPrice: row.price,
      highestSellingPrice: row.price,
      distributorCount: rows.length,
      currency: (rows[0] as any)?.currency ?? null,
      updatedAt: (rows[0] as any)?.updatedAt ?? null,
    }));
    // Same rule as the list: a model the admin has priced speaks with admin prices only.
    const adminPriced = [...shown.values()].filter((row) => row.admin).map((row) => row.price);
    const shownPrices = adminPriced.length
      ? adminPriced
      : pricedRows.map((row) => row.lowestSellingPrice).filter((price) => typeof price === 'number');

    return {
      phoneModel: (model as any).phoneModel,
      variants: this.variantSummary((model as any).phoneModel, pricedRows as any[]),
      distributorCount: rows.length,
      lowestSellingPrice: shownPrices.length ? Math.min(...shownPrices) : null,
      highestSellingPrice: shownPrices.length ? Math.max(...shownPrices) : null,
      pricedBy: adminPriced.length ? 'admin' : 'traders',
      offers: rows.map((row) => ({
        distributor: {
          companyName: (row.distributor as any)?.companyName ?? null,
          name: (row.distributor as any)?.name ?? null,
        },
        colour: row.colour ?? null,
        storageGb: row.storageGb ?? null,
        sellingPrice: row.sellingPrice,
        currency: row.currency,
        note: row.note ?? null,
        updatedAt: (row as any).updatedAt,
      })),
    };
  }

  private modelBrief(model: any) {
    if (!model) return null;
    return {
      id: String(model._id),
      brand: model.brand,
      model: model.modelName,
    };
  }

  // --- the price side the app reads: today against yesterday ---

  /**
   * The market low per model at the start of the day and now, for the models that
   * moved today. A distributor that has not priced anything today opens at its
   * current price, which is what keeps an unchanged competitor from looking like a move.
   */
  async movesSince(since: Date) {
    // Moves are moves of the price the app shows, so only the platform's history counts.
    const platform = new Types.ObjectId(await this.platformSourceId());
    const snapshots = await this.snapshots
      .find({ recordedAt: { $gte: since }, distributor: platform })
      .sort({ recordedAt: 1 })
      .lean();
    if (!snapshots.length) return [];

    const modelIds = [...new Set(snapshots.map((snap) => String(snap.phoneModel)))];
    const current = await this.prices
      .find({ phoneModel: { $in: modelIds.map((id) => new Types.ObjectId(id)) }, distributor: platform })
      .lean();

    const currentByModel = new Map<string, any[]>();
    for (const row of current as any[]) {
      const key = String(row.phoneModel);
      const list = currentByModel.get(key) ?? [];
      list.push(row);
      currentByModel.set(key, list);
    }

    // The opening price is tracked per distributor and per variant: one distributor can
    // price several variants of the same model, and each has its own day-start number.
    const variantKeyOf = (row: any) =>
      `${String(row.distributor)}|${row.colour ?? ''}|${row.storageGb ?? ''}`;

    const openingByDistributor = new Map<string, Map<string, number>>();
    const lastChange = new Map<string, Date>();
    for (const snap of snapshots as any[]) {
      const model = String(snap.phoneModel);
      const perDistributor = openingByDistributor.get(model) ?? new Map<string, number>();
      const key = variantKeyOf(snap);
      if (!perDistributor.has(key)) {
        perDistributor.set(key, snap.previousPrice ?? snap.price);
      }
      openingByDistributor.set(model, perDistributor);
      lastChange.set(model, snap.recordedAt);
    }

    return modelIds
      .map((model) => {
        const rows = currentByModel.get(model) ?? [];
        const perDistributor = openingByDistributor.get(model) ?? new Map<string, number>();
        let openLow: number | null = null;
        let currentLow: number | null = null;
        let currency = 'EGP';
        for (const row of rows) {
          const opening = perDistributor.has(variantKeyOf(row))
            ? (perDistributor.get(variantKeyOf(row)) as number)
            : row.sellingPrice;
          openLow = openLow === null ? opening : Math.min(openLow, opening);
          currentLow = currentLow === null ? row.sellingPrice : Math.min(currentLow, row.sellingPrice);
          currency = row.currency ?? currency;
        }
        const delta = openLow === null || currentLow === null ? 0 : currentLow - openLow;
        return {
          phoneModelId: model,
          openLow,
          currentLow,
          delta,
          direction: delta > 0 ? 'up' : delta < 0 ? 'down' : 'same',
          currency,
          changedAt: lastChange.get(model) ?? null,
        };
      })
      .filter((move) => move.openLow !== null && move.currentLow !== null);
  }

  /** Screen 18: what moved today, biggest move first, filterable by direction. */
  async changesToday(query: ChangesQueryDto) {
    const since = query.date
      ? dayFromDateString(query.date, this.config.timezone)
      : this.startOfDay(new Date());
    const direction = query.direction ?? 'all';
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const moves = (await this.movesSince(since))
      .filter((move) => (direction === 'all' ? true : move.direction === direction))
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

    const pageRows = moves.slice((page - 1) * limit, (page - 1) * limit + limit);
    const briefs = await Promise.all(
      pageRows.map((move) => this.catalog.getOne(move.phoneModelId).catch(() => null)),
    );

    return {
      date: this.dayKey(since),
      page,
      limit,
      total: moves.length,
      changed: moves.length,
      up: moves.filter((move) => move.direction === 'up').length,
      down: moves.filter((move) => move.direction === 'down').length,
      changes: pageRows.map((move, index) => ({
        phoneModel: (briefs[index] as any)?.phoneModel ?? { id: move.phoneModelId },
        openPrice: move.openLow,
        currentPrice: move.currentLow,
        delta: move.delta,
        direction: move.direction,
        currency: move.currency,
        changedAt: move.changedAt,
      })),
    };
  }

  /** The three counters and the stamp on the price page header. */
  /**
   * The three counters and the stamp on the price page header.
   *
   * They count the price changes written today, not the models whose market low moved. The low is
   * the cheapest price across every distributor, so an admin entering a platform price above the
   * cheapest one changed a real price and left the header untouched - which is exactly what he
   * saw. Every change is recorded in price_history when it is written, so counting those rows is
   * both simpler and true: a drop is a drop whoever made it and wherever it sits in the range.
   */
  async summary() {
    const since = this.startOfDay(new Date());
    // Every change written today, oldest first, so the last row per model is its latest move.
    const platform = new Types.ObjectId(await this.platformSourceId());
    const rows = await this.snapshots
      .find({ recordedAt: { $gte: since }, distributor: platform })
      .sort({ recordedAt: 1 })
      .select('phoneModel price previousPrice recordedAt')
      .lean();
    const latest = new Map<string, any>();
    for (const row of rows as any[]) latest.set(String(row.phoneModel), row);
    const moves = [...latest.values()];
    const last = await this.prices.findOne({ distributor: platform }).sort({ updatedAt: -1 }).lean();
    return {
      // How many phones had a price change today - the same set screen 18 lists - so a change the
      // admin makes always shows up here, even when it does not become the market low.
      changedToday: moves.length,
      up: moves.filter((row) => row.previousPrice != null && row.price > row.previousPrice).length,
      down: moves.filter((row) => row.previousPrice != null && row.price < row.previousPrice).length,
      changesToday: rows.length,
      lastUpdatedAt: last ? (last as any).updatedAt : null,
    };
  }

  /** Per-day history for one model, newest day first. */
  async history(phoneModelId: string, days: number) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const rows = await this.snapshots.aggregate([
      {
        $match: {
          phoneModel: new Types.ObjectId(phoneModelId),
          distributor: new Types.ObjectId(await this.platformSourceId()),
          recordedAt: { $gte: since },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: '%Y-%m-%d',
              date: '$recordedAt',
              timezone: this.config.timezone,
            },
          },
          low: { $min: '$price' },
          high: { $max: '$price' },
          changes: { $sum: 1 },
          lastAt: { $max: '$recordedAt' },
        },
      },
      { $sort: { _id: -1 } },
    ]);
    return {
      phoneModelId,
      days,
      series: rows.map((row: any) => ({
        date: row._id,
        low: row.low,
        high: row.high,
        changes: row.changes,
        lastAt: row.lastAt,
      })),
    };
  }

  /** Everything that moved today, for the follow list to read the deltas from. */
  async todayMovesAll() {
    return this.movesSince(this.startOfDay(new Date()));
  }

  /** The current market low per model, including models that did not move today. */
  async marketLowsFor(phoneModelIds: string[]) {
    if (!phoneModelIds.length) return new Map<string, { low: number; currency: string }>();
    const platformId = String(await this.platformSourceId());
    const rows = await this.prices
      .find({ phoneModel: { $in: phoneModelIds.map((id) => new Types.ObjectId(id)) }, distributor: new Types.ObjectId(platformId) })
      .lean();
    // Same rule as the price page: the admin's price stands for the variants it covers, and the
    // traders' lowest is only the stand-in for the ones it does not.
    const admin = new Map<string, number>();
    const traders = new Map<string, number>();
    const currencyOf = new Map<string, string>();
    for (const row of rows as any[]) {
      const key = String(row.phoneModel);
      const price = row.sellingPrice as number;
      if (String(row.distributor) === platformId) {
        const current = admin.get(key);
        if (current === undefined || price < current) admin.set(key, price);
      } else {
        const current = traders.get(key);
        if (current === undefined || price < current) traders.set(key, price);
      }
      currencyOf.set(key, row.currency ?? currencyOf.get(key) ?? 'EGP');
    }
    const lows = new Map<string, { low: number; currency: string }>();
    for (const [key, value] of admin) lows.set(key, { low: value, currency: currencyOf.get(key) ?? 'EGP' });
    for (const [key, value] of traders) {
      if (!lows.has(key)) lows.set(key, { low: value, currency: currencyOf.get(key) ?? 'EGP' });
    }
    return lows;
  }
}
