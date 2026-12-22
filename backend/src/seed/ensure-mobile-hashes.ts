import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { User, UserDocument } from '../schemas/user.schema';
import { mobileHashOf } from '../common/mobile-hash';

/**
 * Accounts created before the contacts feature have no mobileHash, and the seeds write
 * users directly, so the column is filled once at boot. Cheap: it only looks at accounts
 * that are still missing one.
 */
@Injectable()
export class EnsureMobileHashes {
  private readonly logger = new Logger('MobileHashes');

  constructor(@InjectModel(User.name) private readonly users: Model<UserDocument>) {}

  async run(): Promise<void> {
    const missing = await this.users
      .find({ $or: [{ mobileHash: null }, { mobileHash: { $exists: false } }] })
      .select('mobile')
      .lean();
    let filled = 0;
    for (const user of missing) {
      const hash = mobileHashOf((user as any).mobile);
      if (!hash) continue;
      await this.users.updateOne({ _id: (user as any)._id }, { $set: { mobileHash: hash } });
      filled += 1;
    }
    if (filled) this.logger.log(`filled ${filled} mobile hashes`);
  }
}
