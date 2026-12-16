import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model } from 'mongoose';

import { PhoneRequest, PhoneRequestDocument } from '../schemas/phone-request.schema';
import { Offer, OfferDocument } from '../schemas/offer.schema';
import { Chat, ChatDocument } from '../schemas/chat.schema';
import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { conflict, forbidden, notFound } from '../common/api-error';
import { serializeOffer, serializeRequest } from '../common/serializers';
import { CreateRequestDto, ListRequestsQueryDto } from './dto/request.dto';

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

@Injectable()
export class RequestsService {
  constructor(
    @InjectModel(PhoneRequest.name)
    private readonly requests: Model<PhoneRequestDocument>,
    @InjectModel(Offer.name) private readonly offers: Model<OfferDocument>,
    @InjectModel(Chat.name) private readonly chats: Model<ChatDocument>,
    @InjectModel(MerchantProfile.name)
    private readonly profiles: Model<MerchantProfileDocument>,
  ) {}

  private async assertMerchantApproved(userId: string) {
    const profile = await this.profiles.findOne({ user: userId }).lean();
    if (!profile) {
      throw forbidden('MERCHANT_PROFILE_MISSING', 'Complete your shop profile before trading');
    }
    if (profile.status !== 'approved') {
      const label = String(profile.status).replace('_', ' ');
      const reason = profile.statusReason ? ` Reason: ${profile.statusReason}` : '';
      throw forbidden(
        'MERCHANT_NOT_APPROVED',
        `Your merchant account is ${label} and cannot trade yet.${reason}`,
      );
    }
  }

  private async offerCounts(requestIds: unknown[]): Promise<Map<string, number>> {
    if (!requestIds.length) return new Map();
    const rows = await this.offers.aggregate([
      { $match: { request: { $in: requestIds }, status: { $ne: 'withdrawn' } } },
      { $group: { _id: '$request', count: { $sum: 1 } } },
    ]);
    return new Map(rows.map((row) => [String(row._id), row.count as number]));
  }

  async create(user: AuthUser, dto: CreateRequestDto) {
    const request = await this.requests.create({
      buyer: user.id,
      brand: dto.brand ?? null,
      model: dto.model ?? null,
      storage: dto.storage ?? null,
      condition: dto.condition ?? null,
      quantity: dto.quantity ?? 1,
      priceHint: dto.priceHint ?? null,
      currency: dto.currency ?? 'EGP',
      notes: dto.notes ?? null,
    });

    await request.populate('buyer', 'name role');
    return { request: serializeRequest(request.toObject(), { offersCount: 0 }) };
  }

  async listMine(user: AuthUser) {
    const rows = await this.requests
      .find({ buyer: user.id })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('buyer', 'name role')
      .lean();

    const ids = rows.map((row) => row._id);
    const [counts, chats] = await Promise.all([
      this.offerCounts(ids),
      this.chats.find({ request: { $in: ids } }).select('request').lean(),
    ]);
    const chatByRequest = new Map(chats.map((chat) => [String(chat.request), String(chat._id)]));

    return {
      count: rows.length,
      requests: rows.map((row) =>
        serializeRequest(row, {
          offersCount: counts.get(String(row._id)) ?? 0,
          chatId: chatByRequest.get(String(row._id)) ?? null,
        }),
      ),
    };
  }

  async list(user: AuthUser, query: ListRequestsQueryDto) {
    const filter: FilterQuery<PhoneRequestDocument> = {};
    const status = query.status;

    if (user.role === 'merchant') {
      await this.assertMerchantApproved(user.id);
      filter.status = 'open';
    } else if (user.role === 'user') {
      filter.buyer = user.id;
      if (status && status !== 'all') filter.status = status;
    } else if (user.role === 'admin' || user.role === 'super_admin') {
      if (status && status !== 'all') filter.status = status;
    } else {
      throw forbidden('FORBIDDEN_ROLE', 'This endpoint is not available to this account');
    }

    if (query.brand) filter.brand = new RegExp(escapeRegex(query.brand), 'i');
    if (query.model) filter.model = new RegExp(escapeRegex(query.model), 'i');
    if (query.condition) filter.condition = query.condition;

    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const [rows, total] = await Promise.all([
      this.requests
        .find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('buyer', 'name role')
        .lean(),
      this.requests.countDocuments(filter),
    ]);

    const counts = await this.offerCounts(rows.map((row) => row._id));

    return {
      count: rows.length,
      total,
      page,
      limit,
      requests: rows.map((row) =>
        serializeRequest(row, { offersCount: counts.get(String(row._id)) ?? 0 }),
      ),
    };
  }

  /**
   * Who may see a request: the owner and admins always; an approved merchant for open
   * requests, or for a request they already offered on.
   */
  async loadForViewer(user: AuthUser, id: string) {
    const request = await this.requests.findById(id).populate('buyer', 'name role').lean();
    if (!request) throw notFound('REQUEST_NOT_FOUND', 'No request with this id');

    const isOwner = String((request.buyer as any)?._id ?? request.buyer) === user.id;
    const isAdmin = user.role === 'admin' || user.role === 'super_admin';
    if (isOwner || isAdmin) return { request, isOwner, isAdmin };

    if (user.role === 'merchant') {
      await this.assertMerchantApproved(user.id);
      if (request.status === 'open') return { request, isOwner, isAdmin };
      const hasOffer = await this.offers.exists({ request: request._id, merchant: user.id });
      if (hasOffer) return { request, isOwner, isAdmin };
    }

    throw forbidden('REQUEST_FORBIDDEN', 'You are not allowed to see this request');
  }

  async get(user: AuthUser, id: string) {
    const { request, isOwner, isAdmin } = await this.loadForViewer(user, id);
    const counts = await this.offerCounts([request._id]);
    const extras: Record<string, unknown> = { offersCount: counts.get(String(request._id)) ?? 0 };

    if (request.winningOffer && (isOwner || isAdmin)) {
      const winning = await this.offers
        .findById(request.winningOffer)
        .populate('merchant', 'name mobile email')
        .lean();
      if (winning) {
        const merchantProfile = await this.profiles
          .findOne({ user: (winning as any).merchant?._id })
          .select('shopNameAr shopNameEn')
          .lean();
        extras.winningOfferDetail = serializeOffer(
          {
            ...winning,
            merchant: { ...(winning as any).merchant, ...(merchantProfile ?? {}) },
          },
          { viewerId: user.id, revealTrader: true },
        );
      }
    }
    if (isOwner || isAdmin) {
      const chat = await this.chats.findOne({ request: request._id }).select('_id').lean();
      extras.chatId = chat ? String(chat._id) : null;
    }

    return { request: serializeRequest(request, extras) };
  }

  async cancel(user: AuthUser, id: string) {
    const request = await this.requests.findById(id);
    if (!request) throw notFound('REQUEST_NOT_FOUND', 'No request with this id');
    if (String(request.buyer) !== user.id) {
      throw forbidden('NOT_REQUEST_OWNER', 'Only the buyer who posted this request can cancel it');
    }
    if (request.status !== 'open') {
      throw conflict('REQUEST_NOT_OPEN', `This request is already ${request.status}`);
    }

    request.status = 'cancelled';
    request.cancelledAt = new Date();
    await request.save();
    await request.populate('buyer', 'name role');

    return { request: serializeRequest(request.toObject(), { offersCount: 0 }) };
  }
}
