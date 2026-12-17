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
    const model = await this.catalog.getOne(phoneModelId).catch(() => null);
    if (!model) throw notFound('PHONE_MODEL_NOT_FOUND', 'مفيش موديل بالرقم ده');

    // A variant is a colour plus a storage. Sending neither keeps the model-level price
    // that every row written before variants uses.
    const colour = dto.colour ? String(dto.colour).trim() : null;
    const storageGb = dto.storageGb ?? null;
    const variantKey = { colour, storageGb };

    const before = await this.prices
      .findOne({
        distributor: user.id,
        phoneModel: new Types.ObjectId(phoneModelId),
        colour,
        storageGb,
      })
      .lean();

    const updated = await this.prices.findOneAndUpdate(
      {
        distributor: user.id,
        phoneModel: new Types.ObjectId(phoneModelId),
        colour,
        storageGb,
      },
      {
        $setOnInsert: {
          distributor: user.id,
          phoneModel: new Types.ObjectId(phoneModelId),
          ...variantKey,
        },
        $set: {
          sellingPrice: dto.sellingPrice,
          currency: dto.currency ?? 'EGP',
          note: dto.note ?? null,
          updatedBy: new Types.ObjectId(user.id),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    // Only a real move is history: saving the same number again is not a price change.
    const previousPrice = before ? before.sellingPrice : null;
    if (previousPrice === null || previousPrice !== dto.sellingPrice) {
      await this.snapshots.create({
        phoneModel: new Types.ObjectId(phoneModelId),
        distributor: new Types.ObjectId(user.id),
        colour,
        storageGb,
        price: dto.sellingPrice,
        previousPrice,
        currency: updated.currency,
        recordedAt: new Date(),
        changedBy: new Types.ObjectId(user.id),
      });

      await this.notifications.priceMoved({
        phoneModelId,
        price: dto.sellingPrice,
        previousPrice,
        currency: updated.currency,
        exceptUserId: user.id,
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

    const grouped = ids.length
      ? await this.prices.aggregate([
          { $match: { phoneModel: { $in: ids } } },
          {
            $group: {
              _id: '$phoneModel',
              lowestSellingPrice: { $min: '$sellingPrice' },
              highestSellingPrice: { $max: '$sellingPrice' },
              distributorCount: { $sum: 1 },
              currency: { $first: '$currency' },
              updatedAt: { $max: '$updatedAt' },
            },
          },
        ])
      : [];
    const byModel = new Map(grouped.map((row) => [String(row._id), row]));

    const variantGroups = ids.length
      ? await this.prices.aggregate([
          { $match: { phoneModel: { $in: ids } } },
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
    const variantsByModel = new Map<string, any[]>();
    for (const row of variantGroups as any[]) {
      const key = String(row._id.phoneModel);
      const list = variantsByModel.get(key) ?? [];
      list.push(row);
      variantsByModel.set(key, list);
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
          lowestSellingPrice: group ? group.lowestSellingPrice : null,
          highestSellingPrice: group ? group.highestSellingPrice : null,
          distributorCount: group ? group.distributorCount : 0,
          currency: group ? group.currency : null,
          updatedAt: group ? group.updatedAt : null,
        };
      }),
    };
  }

  async marketForModel(phoneModelId: string) {
    const model = await this.catalog.getOne(phoneModelId).catch(() => null);
    if (!model) throw notFound('PHONE_MODEL_NOT_FOUND', 'No phone model with this id');

    const rows = await this.prices
      .find({ phoneModel: phoneModelId })
      .sort({ sellingPrice: 1 })
      .populate('distributor', 'name companyName')
      .lean();

    return {
      phoneModel: (model as any).phoneModel,
      variants: this.variantSummary((model as any).phoneModel, rows as any[]),
      distributorCount: rows.length,
      lowestSellingPrice: rows.length ? rows[0].sellingPrice : null,
      highestSellingPrice: rows.length ? rows[rows.length - 1].sellingPrice : null,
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
    const snapshots = await this.snapshots
      .find({ recordedAt: { $gte: since } })
      .sort({ recordedAt: 1 })
      .lean();
    if (!snapshots.length) return [];

    const modelIds = [...new Set(snapshots.map((snap) => String(snap.phoneModel)))];
    const current = await this.prices
      .find({ phoneModel: { $in: modelIds.map((id) => new Types.ObjectId(id)) } })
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
  async summary() {
    const moves = await this.movesSince(this.startOfDay(new Date()));
    const last = await this.prices.findOne().sort({ updatedAt: -1 }).lean();
    return {
      changedToday: moves.length,
      up: moves.filter((move) => move.direction === 'up').length,
      down: moves.filter((move) => move.direction === 'down').length,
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
    const rows = await this.prices
      .find({ phoneModel: { $in: phoneModelIds.map((id) => new Types.ObjectId(id)) } })
      .lean();
    const lows = new Map<string, { low: number; currency: string }>();
    for (const row of rows as any[]) {
      const key = String(row.phoneModel);
      const current = lows.get(key);
      if (!current || row.sellingPrice < current.low) {
        lows.set(key, { low: row.sellingPrice, currency: row.currency });
      }
    }
    return lows;
  }
}
