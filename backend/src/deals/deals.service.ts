import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { PhoneRequest, PhoneRequestDocument } from '../schemas/phone-request.schema';
import { Offer, OfferDocument } from '../schemas/offer.schema';
import { Chat, ChatDocument } from '../schemas/chat.schema';
import { conflict, forbidden, notFound } from '../common/api-error';
import { ChatsService } from '../chats/chats.service';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { serializeChat, serializeOffer, serializeRequest } from '../common/serializers';

@Injectable()
export class DealsService {
  constructor(
    @InjectModel(PhoneRequest.name)
    private readonly requests: Model<PhoneRequestDocument>,
    @InjectModel(Offer.name) private readonly offers: Model<OfferDocument>,
    @InjectModel(Chat.name) private readonly chats: Model<ChatDocument>,
    private readonly chatService: ChatsService,
  ) {}

  /**
   * Picks one offer in a single step: the request closes, the winner is marked won,
   * every other live offer is marked lost, and the private chat opens. The close is a
   * conditional update, so two simultaneous picks cannot both win.
   */
  async pick(user: AuthUser, requestId: string, offerId: string) {
    const request = await this.requests.findById(requestId);
    if (!request) throw notFound('REQUEST_NOT_FOUND', 'No request with this id');
    if (String(request.buyer) !== user.id) {
      throw forbidden('NOT_REQUEST_OWNER', 'Only the buyer who posted this request can pick an offer');
    }
    if (request.status !== 'open') {
      throw conflict('REQUEST_NOT_OPEN', `This request is already ${request.status}`);
    }

    const offer = await this.offers.findOne({ _id: offerId, request: request._id });
    if (!offer) throw notFound('OFFER_NOT_FOUND', 'No such offer on this request');
    if (offer.status !== 'active') {
      throw conflict('OFFER_NOT_ACTIVE', `This offer is ${offer.status} and cannot be picked`);
    }

    const now = new Date();
    const closed = await this.requests.findOneAndUpdate(
      { _id: request._id, status: 'open' },
      { $set: { status: 'closed', winningOffer: offer._id, closedAt: now } },
      { new: true },
    );
    if (!closed) {
      throw conflict('REQUEST_NOT_OPEN', 'This request was just closed by another pick');
    }

    await this.offers.updateOne({ _id: offer._id }, { $set: { status: 'won', pickedAt: now } });
    await this.offers.updateMany(
      { request: request._id, _id: { $ne: offer._id }, status: 'active' },
      { $set: { status: 'lost' } },
    );

    const chat = await this.chatService.ensureChatForDeal(closed, offer);

    const winning = await this.offers
      .findById(offer._id)
      .populate('merchant', 'name mobile email')
      .lean();
    const fullChat = await this.chats
      .findById(chat._id)
      .populate('participants', 'name role')
      .populate('request')
      .lean();

    return {
      request: serializeRequest(closed.toObject(), {
        offersCount: await this.offers.countDocuments({
          request: request._id,
          status: { $ne: 'withdrawn' },
        }),
        chatId: String(chat._id),
      }),
      winningOffer: serializeOffer(winning, { viewerId: user.id, revealTrader: true }),
      chat: serializeChat(fullChat, { viewerId: user.id }),
    };
  }
}
