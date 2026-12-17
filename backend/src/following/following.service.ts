import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import {
  BrandFollow,
  BrandFollowDocument,
  ModelFollow,
  ModelFollowDocument,
} from '../schemas/follow.schema';
import { PhoneModel, PhoneModelDocument } from '../catalog/phone-model.schema';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { notFound } from '../common/api-error';
import { DistributorService } from '../distributor/distributor.service';
import { FollowBrandDto, FollowModelDto } from './dto/following.dto';

/**
 * What a merchant follows, screen 25. The list answers with the current market low
 * and today's move per model, so the app can draw the row without a second call.
 * Delivery of the alerts themselves belongs to the notifications patch.
 */
@Injectable()
export class FollowingService {
  constructor(
    @InjectModel(ModelFollow.name) private readonly models: Model<ModelFollowDocument>,
    @InjectModel(BrandFollow.name) private readonly brands: Model<BrandFollowDocument>,
    @InjectModel(PhoneModel.name) private readonly catalog: Model<PhoneModelDocument>,
    private readonly distributor: DistributorService,
  ) {}

  async list(user: AuthUser) {
    const [modelFollows, brandFollows] = await Promise.all([
      this.models
        .find({ merchant: user.id })
        .sort({ createdAt: -1 })
        .populate('phoneModel', 'brand modelName aliases specs')
        .lean(),
      this.brands.find({ merchant: user.id }).sort({ createdAt: -1 }).lean(),
    ]);

    const followedIds = modelFollows
      .map((row: any) => row.phoneModel?._id)
      .filter(Boolean)
      .map((id: any) => String(id));

    const [lows, moves, movedDocs] = await Promise.all([
      this.distributor.marketLowsFor(followedIds),
      this.distributor.todayMovesAll(),
      this.catalog.find({}).select('brand').lean(),
    ]);

    const moveByModel = new Map(moves.map((move) => [move.phoneModelId, move]));
    const movedIds = moves.map((move) => move.phoneModelId);
    const movedBrands = await this.catalog
      .find({ _id: { $in: movedIds.map((id) => new Types.ObjectId(id)) } })
      .select('brand')
      .lean();
    const movedPerBrand = new Map<string, number>();
    for (const doc of movedBrands as any[]) {
      movedPerBrand.set(doc.brand, (movedPerBrand.get(doc.brand) ?? 0) + 1);
    }
    const modelsPerBrand = new Map<string, number>();
    for (const doc of movedDocs as any[]) {
      modelsPerBrand.set(doc.brand, (modelsPerBrand.get(doc.brand) ?? 0) + 1);
    }

    return {
      counts: { models: modelFollows.length, brands: brandFollows.length },
      models: modelFollows.map((row: any) => {
        const id = String(row.phoneModel?._id ?? row.phoneModel);
        const low = lows.get(id) ?? null;
        const move = moveByModel.get(id) ?? null;
        return {
          phoneModel: row.phoneModel
            ? {
                id,
                brand: row.phoneModel.brand,
                model: row.phoneModel.modelName,
                aliases: row.phoneModel.aliases ?? [],
                specs: row.phoneModel.specs ?? null,
              }
            : { id },
          alertThreshold: row.alertThreshold ?? null,
          notify: row.notify !== false,
          paused: row.paused === true,
          currentPrice: low ? low.low : null,
          currency: low ? low.currency : 'EGP',
          todayDelta: move ? move.delta : 0,
          direction: move ? move.direction : 'same',
          changedAt: move ? move.changedAt : null,
        };
      }),
      brands: brandFollows.map((row: any) => ({
        brand: row.brand,
        notify: row.notify !== false,
        modelCount: modelsPerBrand.get(row.brand) ?? 0,
        changedToday: movedPerBrand.get(row.brand) ?? 0,
      })),
    };
  }

  async followModel(user: AuthUser, phoneModelId: string, dto: FollowModelDto) {
    const model = await this.catalog.findById(phoneModelId).lean();
    if (!model) throw notFound('PHONE_MODEL_NOT_FOUND', 'مفيش موديل بالرقم ده');

    const fields: Record<string, unknown> = {};
    if (dto.alertThreshold !== undefined) fields.alertThreshold = dto.alertThreshold;
    if (dto.notify !== undefined) fields.notify = dto.notify;
    if (dto.paused !== undefined) fields.paused = dto.paused;

    await this.models.updateOne(
      { merchant: user.id, phoneModel: new Types.ObjectId(phoneModelId) },
      {
        $set: fields,
        $setOnInsert: {
          merchant: user.id,
          phoneModel: new Types.ObjectId(phoneModelId),
        },
      },
      { upsert: true },
    );
    const saved = await this.models
      .findOne({ merchant: user.id, phoneModel: phoneModelId })
      .lean();
    return {
      following: true,
      phoneModelId,
      alertThreshold: (saved as any)?.alertThreshold ?? null,
      notify: (saved as any)?.notify !== false,
      paused: (saved as any)?.paused === true,
    };
  }

  async unfollowModel(user: AuthUser, phoneModelId: string) {
    await this.models.deleteOne({
      merchant: user.id,
      phoneModel: new Types.ObjectId(phoneModelId),
    });
    return { following: false, phoneModelId };
  }

  async followBrand(user: AuthUser, brand: string, dto: FollowBrandDto) {
    const name = brand.trim();
    await this.brands.updateOne(
      { merchant: user.id, brand: name },
      { $set: { notify: dto.notify ?? true }, $setOnInsert: { merchant: user.id, brand: name } },
      { upsert: true },
    );
    return { following: true, brand: name, notify: dto.notify ?? true };
  }

  async unfollowBrand(user: AuthUser, brand: string) {
    await this.brands.deleteOne({ merchant: user.id, brand: brand.trim() });
    return { following: false, brand: brand.trim() };
  }
}
