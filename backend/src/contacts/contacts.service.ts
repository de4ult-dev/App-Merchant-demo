import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { User, UserDocument } from '../schemas/user.schema';
import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import { notFound, tooManyRequests } from '../common/api-error';

/** How many hashes one account may send, and how often. */
const MAX_SYNCS_PER_HOUR = 12;
const ONE_HOUR = 60 * 60 * 1000;

export interface MatchedContact {
  /** The account to talk to. Nothing else about them leaves the server. */
  userId: string;
  /** Echoed back so the phone knows which of its own contacts this is. */
  hash: string;
  /** The shop name, which is public in the market anyway. */
  shopName: string | null;
}

@Injectable()
export class ContactsService {
  /** In memory on purpose: a sync is cheap to redo, and a restart only resets the window. */
  private readonly syncs = new Map<string, number[]>();

  constructor(
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectModel(MerchantProfile.name) private readonly profiles: Model<MerchantProfileDocument>,
  ) {}

  /**
   * Matches the hashes a phone sent against the accounts that are approved merchants.
   * Nothing about the address book is stored: the list is compared and forgotten.
   */
  async match(userId: string, hashes: string[]): Promise<{ count: number; contacts: MatchedContact[] }> {
    this.takeToken(userId);
    const wanted = [...new Set(hashes.map((h) => h.toLowerCase()))];

    const accounts = await this.users
      .find({ mobileHash: { $in: wanted } })
      .select('_id mobileHash')
      .lean();
    if (!accounts.length) return { count: 0, contacts: [] };

    // Only approved merchants are discoverable: a pending or rejected account is not a
    // person anyone should be able to reach from an address book.
    const ids = accounts.map((account: any) => account._id);
    const approved = await this.profiles
      .find({ user: { $in: ids }, status: 'approved' })
      .select('user shopNameAr displayName')
      .lean();
    const byUser = new Map(approved.map((profile: any) => [String(profile.user), profile]));

    const contacts = accounts
      .filter((account: any) => String(account._id) !== String(userId) && byUser.has(String(account._id)))
      .map((account: any) => {
        const profile: any = byUser.get(String(account._id));
        return {
          userId: String(account._id),
          hash: String(account.mobileHash),
          shopName: profile?.shopNameAr ?? profile?.displayName ?? null,
        };
      });
    return { count: contacts.length, contacts };
  }

  /** Only an approved merchant can be written to, the same people `match` answers with. */
  async requireMerchant(userId: string): Promise<void> {
    const approved = await this.profiles.exists({ user: new Types.ObjectId(userId), status: 'approved' });
    if (!approved) throw notFound('CONTACT_NOT_FOUND', 'التاجر ده مش متاح دلوقتي');
  }

  private takeToken(userId: string): void {
    const now = Date.now();
    const recent = (this.syncs.get(userId) ?? []).filter((at) => now - at < ONE_HOUR);
    if (recent.length >= MAX_SYNCS_PER_HOUR) {
      throw tooManyRequests('CONTACTS_RATE_LIMITED', 'حدّثت جهات الاتصال كتير، جرّب تاني بعد شوية');
    }
    recent.push(now);
    this.syncs.set(userId, recent);
  }
}
