import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { Chat, ChatDocument } from '../schemas/chat.schema';
import { Message, MessageDocument } from '../schemas/message.schema';
import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { GroupMessage, GroupMessageDocument } from '../groups/group-message.schema';
import { SupportMessage, SupportMessageDocument } from '../schemas/support-message.schema';
import { AuthUser } from '../common/decorators/current-user.decorator';
import { ownerOfKey } from './file-key';

/**
 * Who may read a chat image. An image is readable by the people who can read the message
 * that carries it: the two participants of a private chat, and everyone who can read the
 * merchant group. It is never readable by just anyone with an account.
 */
@Injectable()
export class FileAccessService {
  constructor(
    @InjectModel(Message.name) private readonly messages: Model<MessageDocument>,
    @InjectModel(Chat.name) private readonly chats: Model<ChatDocument>,
    @InjectModel(GroupMessage.name)
    private readonly groupMessages: Model<GroupMessageDocument>,
    @InjectModel(SupportMessage.name)
    private readonly supportMessages: Model<SupportMessageDocument>,
    @InjectModel(MerchantProfile.name)
    private readonly profiles: Model<MerchantProfileDocument>,
  ) {}

  async canReadChatFile(key: string, user: AuthUser): Promise<boolean> {
    // The uploader can always read what he just uploaded, before it is attached.
    if (ownerOfKey(key) === user.id) return true;

    const message = await this.messages.findOne({ 'attachments.key': key }).lean();
    if (message) {
      const chat = await this.chats
        .exists({ _id: (message as any).chat, participants: user.id });
      if (chat) return true;
      // A support reply is mirrored into the merchant's chat, so its file is also a chat file -
      // and the admin who sent it is not a participant of that chat. Support files belong to the
      // thread, so any admin may read them.
      if (user.role === 'admin' || user.role === 'super_admin') {
        return Boolean(await this.chats.exists({ _id: (message as any).chat, kind: 'support' }));
      }
      return false;
    }

    const groupMessage = await this.groupMessages
      .findOne({ 'attachments.key': key })
      .lean();
    if (groupMessage) {
      if (user.role === 'admin' || user.role === 'super_admin') return true;
      if (user.role !== 'merchant') return false;
      const profile = await this.profiles.findOne({ user: user.id }).select('status').lean();
      return profile?.status === 'approved';
    }

    // A support file belongs to its thread: the merchant it is about, and the admins who answer
    // support. Nobody else, and never by guessing a key.
    const supportMessage = await this.supportMessages.findOne({ 'attachments.key': key }).select('user').lean();
    if (supportMessage) {
      if (String((supportMessage as any).user) === user.id) return true;
      return user.role === 'admin' || user.role === 'super_admin';
    }

    return false;
  }
}
