import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';

import { PhoneModel, PhoneModelDocument } from './phone-model.schema';
import { badRequest, conflict, notFound } from '../common/api-error';
import { stripBrandFromModelName } from './model-name';
import {
  CreatePhoneModelDto,
  SearchPhoneModelsQueryDto,
  UpdatePhoneModelDto,
} from './dto/phone-model.dto';

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** "أيفون" finds "ايفون": the alef is typed both ways. */
const anyAlef = (pattern: string): string => pattern.replace(/[اأإآ]/g, '[اأإآ]');

function serialize(model: any) {
  return {
    id: String(model._id),
    brand: model.brand,
    model: model.modelName,
    aliases: model.aliases ?? [],
    releaseYear: model.releaseYear ?? null,
    colours: model.colours ?? [],
    specs: {
      screen: model.specs?.screen ?? null,
      chipset: model.specs?.chipset ?? null,
      ramGb: model.specs?.ramGb ?? null,
      storageOptionsGb: model.specs?.storageOptionsGb ?? [],
      batteryMah: model.specs?.batteryMah ?? null,
      mainCamera: model.specs?.mainCamera ?? null,
      os: model.specs?.os ?? null,
      network: model.specs?.network ?? null,
    },
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
  };
}

@Injectable()
export class CatalogService {
  constructor(
    @InjectModel(PhoneModel.name)
    private readonly models: Model<PhoneModelDocument>,
  ) {}

  /** Admins fill this in today. The Excel import will call the same write path. */
  async create(adminId: string, dto: CreatePhoneModelDto) {
    const brand = dto.brand.trim();
    const modelName = stripBrandFromModelName(brand, dto.model);
    const exists = await this.models.exists({ brand, modelName });
    if (exists) {
      throw conflict('PHONE_MODEL_EXISTS', 'This brand and model are already in the catalog');
    }
    const created = await this.models.create({
      brand,
      modelName,
      aliases: dto.aliases ?? [],
      releaseYear: dto.releaseYear ?? null,
      specs: dto.specs ?? {},
      colours: dto.colours ?? [],
      createdBy: adminId,
    });
    return { phoneModel: serialize(created.toObject()) };
  }

  async update(id: string, dto: UpdatePhoneModelDto) {
    const model = await this.models.findById(id);
    if (!model) throw notFound('PHONE_MODEL_NOT_FOUND', 'No phone model with this id');

    if (dto.brand !== undefined) model.brand = dto.brand.trim();
    // Both fields can move in one edit, so the brand is read after it is set.
    if (dto.model !== undefined || dto.brand !== undefined) {
      const nextModel = dto.model !== undefined ? dto.model : model.modelName;
      model.modelName = stripBrandFromModelName(model.brand, nextModel);
    }
    if (dto.aliases !== undefined) model.aliases = dto.aliases;
    if (dto.releaseYear !== undefined) model.releaseYear = dto.releaseYear;
    if (dto.colours !== undefined) model.colours = dto.colours;
    if (dto.specs !== undefined) {
      model.specs = { ...(model.specs as any), ...(dto.specs as any) };
      model.markModified('specs');
    }
    await model.save();
    return { phoneModel: serialize(model.toObject()) };
  }

  async remove(id: string) {
    const removed = await this.models.findByIdAndDelete(id);
    if (!removed) throw notFound('PHONE_MODEL_NOT_FOUND', 'No phone model with this id');
    return { deleted: true, id };
  }

  /** How many of the given ids are still in the catalog. */
  async countExisting(ids: unknown[]): Promise<number> {
    return this.models.countDocuments({ _id: { $in: ids } });
  }

  countAll(): Promise<number> {
    return this.models.estimatedDocumentCount();
  }

  async listForAdmin(query: SearchPhoneModelsQueryDto) {
    return this.search(query);
  }

  /**
   * Plain MongoDB search for the demo: case-insensitive contains over brand, model and
   * the aliases buyers actually type. Atlas Search takes this query over later, behind
   * the same endpoint.
   */
  async search(query: SearchPhoneModelsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const filter: FilterQuery<PhoneModelDocument> = {};

    if (query.brand) filter.brand = new RegExp(`^${escapeRegex(query.brand)}$`, 'i');
    if (query.q) {
      const term = new RegExp(anyAlef(escapeRegex(query.q.trim())), 'i');
      filter.$or = [{ brand: term }, { modelName: term }, { aliases: term }];
    }

    const [rows, total] = await Promise.all([
      this.models
        .find(filter)
        .sort({ brand: 1, modelName: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      this.models.countDocuments(filter),
    ]);

    return { count: rows.length, total, page, limit, phoneModels: rows.map(serialize) };
  }

  async getOne(id: string) {
    const model = await this.models.findById(id).lean();
    if (!model) throw notFound('PHONE_MODEL_NOT_FOUND', 'No phone model with this id');
    return { phoneModel: serialize(model) };
  }

  /** Side by side specs for two or three phones. */
  async compare(ids: string) {
    const list = String(ids)
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);

    if (list.length < 2 || list.length > 3) {
      throw badRequest('VALIDATION_ERROR', 'Invalid request input', [
        { field: 'ids', message: 'compare needs two or three phone model ids' },
      ]);
    }
    for (const id of list) {
      if (!/^[0-9a-fA-F]{24}$/.test(id)) {
        throw badRequest('VALIDATION_ERROR', 'Invalid request input', [
          { field: 'ids', message: `${id} is not a valid id` },
        ]);
      }
    }

    const rows = await this.models
      .find({ _id: { $in: list.map((id) => new Types.ObjectId(id)) } })
      .lean();
    if (rows.length !== list.length) {
      throw notFound('PHONE_MODEL_NOT_FOUND', 'One of these phone models does not exist');
    }

    const byId = new Map(rows.map((row) => [String(row._id), serialize(row)]));
    return {
      count: list.length,
      phoneModels: list.map((id) => byId.get(id)),
      differences: this.differences(list.map((id) => byId.get(id)!)),
    };
  }

  private differences(models: any[]): string[] {
    const fields = ['screen', 'chipset', 'ramGb', 'storageOptionsGb', 'batteryMah', 'mainCamera', 'os', 'network'];
    return fields.filter((field) => {
      const values = models.map((model) => JSON.stringify(model.specs?.[field] ?? null));
      return new Set(values).size > 1;
    });
  }
}
