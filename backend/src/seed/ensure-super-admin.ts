import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { AppConfig } from '../config/app-config';
import { User, UserDocument } from '../schemas/user.schema';
import { normalizeMobile } from '../auth/otp/otp.service';

/** Creates the first super admin on boot when the database has none. */
@Injectable()
export class EnsureSuperAdmin {
  private readonly logger = new Logger('Bootstrap');

  constructor(
    private readonly config: AppConfig,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
  ) {}

  async run() {
    const existing = await this.users.findOne({ role: 'super_admin' });
    if (existing) return existing;

    const mobile = normalizeMobile(this.config.admin.mobile);
    const created = await this.users.findOneAndUpdate(
      { mobile },
      {
        $setOnInsert: {
          mobile,
          name: this.config.admin.name,
          email: this.config.admin.email,
          role: 'super_admin',
          permissions: [],
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    this.logger.log(`super admin ready: ${mobile}`);
    return created;
  }
}
