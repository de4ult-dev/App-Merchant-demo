import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { LegalAcceptance, LegalAcceptanceDocument } from '../schemas/legal-acceptance.schema';
import { AuthUser } from '../common/decorators/current-user.decorator';

/** The version the app shows on screen 29; bump it when the text changes. */
export const MARKET_RULES_VERSION = '1.0.0';

@Injectable()
export class LegalService {
  constructor(
    @InjectModel(LegalAcceptance.name)
    private readonly acceptances: Model<LegalAcceptanceDocument>,
  ) {}

  /** Screen 29: the rules, and whether this merchant already said "تمام، فهمت". */
  async marketRules(user: AuthUser) {
    const accepted = await this.acceptances
      .findOne({ user: user.id, document: 'market_rules' })
      .lean();
    return {
      document: 'market_rules',
      version: MARKET_RULES_VERSION,
      accepted: Boolean(accepted && (accepted as any).version === MARKET_RULES_VERSION),
      acceptedVersion: (accepted as any)?.version ?? null,
      acceptedAt: (accepted as any)?.acceptedAt ?? null,
    };
  }

  /** Saying yes twice keeps one row and the latest time. */
  async acceptMarketRules(user: AuthUser) {
    await this.acceptances.updateOne(
      { user: new Types.ObjectId(user.id), document: 'market_rules' },
      {
        $set: { version: MARKET_RULES_VERSION, acceptedAt: new Date() },
        $setOnInsert: { user: user.id, document: 'market_rules' },
      },
      { upsert: true },
    );
    return { document: 'market_rules', version: MARKET_RULES_VERSION, accepted: true };
  }
}
