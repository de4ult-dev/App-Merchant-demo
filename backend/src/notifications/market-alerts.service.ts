import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { PhoneModel, PhoneModelDocument } from '../catalog/phone-model.schema';
import { BrandFollow, BrandFollowDocument, ModelFollow, ModelFollowDocument } from '../schemas/follow.schema';
import { MarketPost, MarketPostDocument } from '../schemas/market-post.schema';
import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { NotificationsService } from './notifications.service';

export interface RoomMessage {
  id: string;
  senderId: string;
  senderName: string;
  body: string;
  /** Who wrote the message being answered. */
  repliedTo: string | null;
}

/** Lower case, one space between words: how a model's name and a message are compared. */
const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const names = (text: string, name: string) => name.length > 2 && ` ${text} `.includes(` ${name} `);

/**
 * Who hears about what happens in the market, and how loudly. A new offer, an answer to him, and
 * talk about a phone he follows or has on offer ring with the important sound; the rest of the
 * room's talk rings with the ordinary one, for those who asked for it.
 */
@Injectable()
export class MarketAlertsService {
  private readonly logger = new Logger(MarketAlertsService.name);

  constructor(
    @InjectModel(MerchantProfile.name) private readonly profiles: Model<MerchantProfileDocument>,
    @InjectModel(ModelFollow.name) private readonly modelFollows: Model<ModelFollowDocument>,
    @InjectModel(BrandFollow.name) private readonly brandFollows: Model<BrandFollowDocument>,
    @InjectModel(PhoneModel.name) private readonly catalog: Model<PhoneModelDocument>,
    @InjectModel(MarketPost.name) private readonly posts: Model<MarketPostDocument>,
    private readonly notifications: NotificationsService,
  ) {}

  /** Runs behind the request: a failed alert must not fail, or slow, the offer itself. */
  offerPosted(post: any): void {
    void this.tellAboutOffer(post).catch((error) => this.logger.error('offer alert failed', error?.stack));
  }

  roomMessage(message: RoomMessage): void {
    void this.tellAboutMessage(message).catch((error) => this.logger.error('room alert failed', error?.stack));
  }

  /** Every approved merchant but the seller, unless he switched new offers off. */
  private async tellAboutOffer(post: any) {
    const sellerId = String(post.merchant);
    const members = (await this.members()).filter((member) => member.id !== sellerId && member.settings.marketOffers !== false);
    const what = `${post.brand} ${post.model}`;
    const price = post.price ? `${Number(post.price).toLocaleString('en-US')} ج.م` : 'السعر بالاتفاق';
    await this.notifications.notifyMany(members.map((member) => member.id), {
      type: 'market_post',
      title: post.type === 'wanted' ? `مطلوب شرا: ${what}` : `عرض بيع جديد: ${what}`,
      body: [price, post.area].filter(Boolean).join(' · '),
      data: { postId: String(post._id), phoneModelId: post.phoneModel ? String(post.phoneModel) : null, brand: post.brand, model: post.model, price: post.price ?? null, postType: post.type },
    });
  }

  private async tellAboutMessage(message: RoomMessage) {
    const members = (await this.members()).filter((member) => member.id !== message.senderId);
    const told = new Set<string>();
    const body = this.preview(message.body);
    const data = { groupId: 'merchant_group', messageId: message.id };

    if (message.repliedTo && members.some((member) => member.id === message.repliedTo)) {
      told.add(message.repliedTo);
      await this.notifications.notify({ recipient: message.repliedTo, type: 'mention', title: `${message.senderName} رد عليك في البورصة`, body, data, followed: true });
    }

    const interest = await this.interestedIn(message.body);
    const interested = members.filter((member) => !told.has(member.id) && (interest.followers.has(member.id) || (interest.sellers.has(member.id) && member.settings.replyToMyOffer !== false)));
    for (const member of interested) told.add(member.id);
    await this.notifications.notifyMany(interested.map((member) => member.id), { type: 'mention', title: `كلام عن ${interest.what} في البورصة`, body: `${message.senderName}: ${body}`, data, followed: true });

    const rest = members.filter((member) => !told.has(member.id) && member.settings.allMarketMessages === true);
    await this.notifications.ring(rest.map((member) => member.id), { type: 'group_message', title: 'بورصة التلفونات', body: `${message.senderName}: ${body}`, data });
  }

  /** The phones a message names, and who follows them or has an open offer for them. */
  private async interestedIn(text: string) {
    const said = plain(text);
    const none = { what: '', followers: new Set<string>(), sellers: new Set<string>() };
    if (said.length < 3) return none;

    const [modelFollows, brandFollows, open] = await Promise.all([
      this.modelFollows.find({ notify: true, paused: false }).select('merchant phoneModel').lean(),
      this.brandFollows.find({ notify: true }).select('merchant brand').lean(),
      this.posts.find({ status: 'open', phoneModel: { $ne: null } }).select('merchant phoneModel').lean(),
    ]);
    const ids = [...(modelFollows as any[]), ...(open as any[])].map((row) => row.phoneModel);
    const brands = (brandFollows as any[]).map((row) => row.brand);
    const models = await this.catalog.find({ $or: [{ _id: { $in: ids } }, { brand: { $in: brands } }] }).select('brand modelName aliases').lean();

    const matches = (models as any[])
      .map((model) => ({ model, said: [model.modelName, ...(model.aliases ?? [])].map(plain).filter((name) => names(said, name)).sort((a, b) => b.length - a.length)[0] }))
      .filter((match) => match.said);
    // «iPhone 15 Pro» is not «iPhone 15»: a name inside a longer one that was said gives way.
    const named = matches
      .filter((match) => !matches.some((other) => other.said.length > match.said.length && names(other.said, match.said)))
      .map((match) => match.model);
    const namedIds = new Set(named.map((model) => String(model._id)));
    const namedBrands = new Set([...named.map((model) => model.brand), ...brands.filter((brand) => names(said, plain(brand)))]);
    if (!namedBrands.size) return none;

    return {
      what: named.length ? `${named[0].brand} ${named[0].modelName}` : [...namedBrands][0],
      followers: new Set([
        ...(modelFollows as any[]).filter((row) => namedIds.has(String(row.phoneModel))).map((row) => String(row.merchant)),
        ...(brandFollows as any[]).filter((row) => namedBrands.has(row.brand)).map((row) => String(row.merchant)),
      ]),
      sellers: new Set((open as any[]).filter((row) => namedIds.has(String(row.phoneModel))).map((row) => String(row.merchant))),
    };
  }

  private async members() {
    const rows = await this.profiles.find({ status: 'approved' }).select('user settings').lean();
    return (rows as any[]).map((row) => ({ id: String(row.user), settings: row.settings?.notifications ?? {} }));
  }

  /** The words without the quoted line a reply to an offer starts with. */
  private preview(body: string): string {
    const words = body.startsWith('> ') ? body.slice(body.indexOf('\n') + 1) : body;
    return words.trim().slice(0, 120) || 'بعت مرفق';
  }
}
