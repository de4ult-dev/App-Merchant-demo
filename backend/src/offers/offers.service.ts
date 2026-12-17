import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { Offer, OfferDocument } from '../schemas/offer.schema';
import { PhoneRequest, PhoneRequestDocument } from '../schemas/phone-request.schema';
import { conflict, forbidden, notFound } from '../common/api-error';
import { serializeOffer } from '../common/serializers';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { RequestsService } from '../requests/requests.service';
import { CreateOfferDto, UpdateOfferDto } from './dto/offer.dto';

@Injectable()
export class OffersService {
  constructor(
    @InjectModel(Offer.name) private readonly offers: Model<OfferDocument>,
    @InjectModel(PhoneRequest.name)
    private readonly requests: Model<PhoneRequestDocument>,
    private readonly requestService: RequestsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** An approved merchant offers on an open request. One live offer per merchant per request. */
  async create(user: AuthUser, requestId: string, dto: CreateOfferDto) {
    const request = await this.requests.findById(requestId);
    if (!request) throw notFound('REQUEST_NOT_FOUND', 'No request with this id');
    if (request.status !== 'open') {
      throw conflict('REQUEST_NOT_OPEN', `This request is ${request.status} and takes no new offers`);
    }

    const existing = await this.offers.findOne({ request: request._id, merchant: user.id });
    if (existing && existing.status !== 'withdrawn') {
      throw conflict(
        'OFFER_EXISTS',
        `You already have an offer on this request (${existing.merchantAlias})`,
        [{ field: 'request', message: `existing offer id: ${String(existing._id)}` }],
      );
    }

    const fields = {
      price: dto.price,
      currency: dto.currency || request.currency || 'EGP',
      condition: dto.condition || request.condition || 'new',
      warranty: dto.warranty ?? null,
      deliveryTimeDays: dto.deliveryTimeDays ?? null,
      notes: dto.notes ?? null,
      status: 'active' as const,
    };

    let offer: OfferDocument;
    if (existing) {
      // A withdrawn offer comes back with fresh numbers and keeps its old alias.
      offer = (await this.offers.findByIdAndUpdate(
        existing._id,
        { $set: fields },
        { new: true },
      )) as OfferDocument;
    } else {
      const count = await this.offers.countDocuments({ request: request._id });
      offer = await this.offers.create({
        ...fields,
        request: request._id,
        merchant: user.id,
        merchantAlias: `Merchant #${count + 1}`,
      });
    }

    await this.notifications.offerOnRequest({
      buyerId: String(request.buyer),
      requestId: String(request._id),
      offerId: String(offer._id),
      price: offer.price,
      currency: offer.currency,
      brand: request.brand,
      model: request.model,
    });

    return { offer: serializeOffer(offer.toObject(), { viewerId: user.id }) };
  }

  /**
   * Anyone who can see the request sees the offers, but a merchant is only ever
   * "Merchant #2". The identity is revealed to an admin, and to the request owner on
   * the offer they picked.
   */
  async listForViewer(user: AuthUser, requestId: string) {
    const { request, isOwner, isAdmin } = await this.requestService.loadForViewer(
      user,
      requestId,
    );

    const offers = await this.offers
      .find({ request: request._id, status: { $ne: 'withdrawn' } })
      .sort({ price: 1, createdAt: 1 })
      .populate('merchant', 'name mobile email')
      .lean();

    return {
      count: offers.length,
      request: {
        id: String(request._id),
        status: request.status,
        winningOffer: request.winningOffer ? String(request.winningOffer) : null,
      },
      offers: offers.map((offer) =>
        serializeOffer(offer, {
          viewerId: user.id,
          revealTrader: isAdmin || (isOwner && offer.status === 'won'),
        }),
      ),
    };
  }

  async update(user: AuthUser, offerId: string, dto: UpdateOfferDto) {
    const { offer } = await this.loadOwnOffer(user, offerId);
    if (offer.status !== 'active') {
      throw conflict('OFFER_NOT_ACTIVE', `This offer is ${offer.status} and cannot be edited`);
    }

    const fields: Record<string, unknown> = {};
    for (const field of ['price', 'currency', 'condition', 'warranty', 'deliveryTimeDays', 'notes'] as const) {
      if (dto[field] !== undefined) fields[field] = dto[field];
    }
    if (Object.keys(fields).length === 0) {
      throw conflict('VALIDATION_ERROR', 'send at least one field to update', [
        { field: 'body', message: 'send at least one field to update' },
      ]);
    }

    const updated = await this.offers.findByIdAndUpdate(offer._id, { $set: fields }, { new: true }).lean();
    return { offer: serializeOffer(updated, { viewerId: user.id }) };
  }

  async withdraw(user: AuthUser, offerId: string) {
    const { offer } = await this.loadOwnOffer(user, offerId);
    const updated = await this.offers
      .findByIdAndUpdate(offer._id, { $set: { status: 'withdrawn' } }, { new: true })
      .lean();
    return { offer: serializeOffer(updated, { viewerId: user.id }) };
  }

  private async loadOwnOffer(user: AuthUser, offerId: string) {
    const offer = await this.offers.findById(offerId);
    if (!offer) throw notFound('OFFER_NOT_FOUND', 'No offer with this id');
    if (String(offer.merchant) !== user.id) {
      throw forbidden('NOT_OFFER_OWNER', 'You can only change your own offers');
    }
    const request = await this.requests.findById(offer.request);
    if (!request) throw notFound('REQUEST_NOT_FOUND', 'This offer points at a missing request');
    if (request.status !== 'open') {
      throw conflict('REQUEST_NOT_OPEN', `This request is ${request.status}; its offers are frozen`);
    }
    return { offer, request };
  }
}
