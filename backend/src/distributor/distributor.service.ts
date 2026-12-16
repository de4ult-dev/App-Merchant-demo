import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { DistributorPrice, DistributorPriceDocument } from './distributor-price.schema';
import { User, UserDocument } from '../schemas/user.schema';
import { CatalogService } from '../catalog/catalog.service';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { conflict, notFound } from '../common/api-error';
import { normalizeMobile } from '../auth/otp/otp.service';
import {
  AdminSellingPriceQueryDto,
  MarketQueryDto,
  SetSellingPriceDto,
} from './dto/distributor.dto';

@Injectable()
export class DistributorService {
  constructor(
    @InjectModel(DistributorPrice.name)
    private readonly prices: Model<DistributorPriceDocument>,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    private readonly catalog: CatalogService,
  ) {}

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
    if (!model) throw notFound('PHONE_MODEL_NOT_FOUND', 'No phone model with this id');

    const updated = await this.prices.findOneAndUpdate(
      { distributor: user.id, phoneModel: new Types.ObjectId(phoneModelId) },
      {
        $set: {
          sellingPrice: dto.sellingPrice,
          currency: dto.currency ?? 'EGP',
          note: dto.note ?? null,
          updatedBy: new Types.ObjectId(user.id),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );

    return {
      distributorPrice: {
        phoneModel: (model as any).phoneModel,
        sellingPrice: updated.sellingPrice,
        currency: updated.currency,
        note: updated.note ?? null,
        updatedAt: (updated as any).updatedAt,
      },
    };
  }

  async removeSellingPrice(user: AuthUser, phoneModelId: string) {
    const removed = await this.prices.findOneAndDelete({
      distributor: user.id,
      phoneModel: phoneModelId,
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

    return {
      count: search.phoneModels.length,
      total: search.total,
      page: search.page,
      limit: search.limit,
      prices: search.phoneModels.map((model: any) => {
        const group = byModel.get(model.id);
        return {
          phoneModel: { id: model.id, brand: model.brand, model: model.model },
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
      distributorCount: rows.length,
      lowestSellingPrice: rows.length ? rows[0].sellingPrice : null,
      highestSellingPrice: rows.length ? rows[rows.length - 1].sellingPrice : null,
      offers: rows.map((row) => ({
        distributor: {
          companyName: (row.distributor as any)?.companyName ?? null,
          name: (row.distributor as any)?.name ?? null,
        },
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
}
