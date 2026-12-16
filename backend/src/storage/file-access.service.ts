import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { Chat, ChatDocument } from '../schemas/chat.schema';
import { Message, MessageDocument } from '../schemas/message.schema';
import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { GroupMessage, GroupMessageDocument } from '../groups/group-message.schema';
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
      return Boolean(chat);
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

    return false;
  }
}
