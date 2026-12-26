import { Inject, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { AppConfig } from '../../config/app-config';
import { OtpCode, OtpCodeDocument } from '../../schemas/otp-code.schema';
import { badRequest, tooManyRequests, unauthorized } from '../../common/api-error';
import { randomOtpCode, sha256 } from '../../common/utils/sha256';
import { normalizeMobile } from '../../common/mobile';
import { OTP_SENDER, OtpSender } from './otp-sender.interface';

export { normalizeMobile } from '../../common/mobile';

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class OtpService {
  constructor(
    private readonly config: AppConfig,
    @InjectModel(OtpCode.name) private readonly codes: Model<OtpCodeDocument>,
    @Inject(OTP_SENDER) private readonly sender: OtpSender,
  ) {}

  private hash(mobile: string, code: string): string {
    return sha256(`${mobile}:${code}`);
  }

  /** Issues a code. Never returns it: in the demo it goes to the log. */
  async request(rawMobile: string): Promise<{
    sent: true;
    mobile: string;
    expiresInSeconds: number;
    resendAfterSeconds: number;
  }> {
    const mobile = normalizeMobile(rawMobile);
    const { ttlSeconds, resendCooldownSeconds, sender, fixedCode, dailyLimit } = this.config.otp;

    const latest = await this.codes.findOne({ mobile }).sort({ createdAt: -1 }).lean();
    if (latest) {
      const ageSeconds = (Date.now() - new Date((latest as any).createdAt).getTime()) / 1000;
      if (ageSeconds < resendCooldownSeconds) {
        throw tooManyRequests(
          'OTP_COOLDOWN',
          `A code was just sent. Try again in ${Math.ceil(resendCooldownSeconds - ageSeconds)} seconds`,
        );
      }
    }

    const since = new Date(Date.now() - DAY_MS);
    const sentToday = await this.codes.countDocuments({ mobile, createdAt: { $gte: since } });
    if (sentToday >= dailyLimit) {
      throw tooManyRequests('OTP_DAILY_LIMIT', 'Too many codes for this number today. Try again tomorrow');
    }

    // A new code replaces any code still waiting to be used.
    await this.codes.updateMany(
      { mobile, consumedAt: null },
      { $set: { consumedAt: new Date() } },
    );

    const code = sender === 'log' ? fixedCode : randomOtpCode();
    await this.codes.create({
      mobile,
      codeHash: this.hash(mobile, code),
      expiresAt: new Date(Date.now() + ttlSeconds * 1000),
      attempts: 0,
      consumedAt: null,
    });

    await this.sender.send({ mobile, code, ttlSeconds });

    return {
      sent: true,
      mobile,
      expiresInSeconds: ttlSeconds,
      resendAfterSeconds: resendCooldownSeconds,
    };
  }

  /** Checks a code and burns it. Returns the normalised mobile on success. */
  async consume(rawMobile: string, code: string): Promise<string> {
    const mobile = normalizeMobile(rawMobile);
    const record = await this.codes
      .findOne({ mobile, consumedAt: null, expiresAt: { $gt: new Date() } })
      .sort({ createdAt: -1 });

    if (!record) {
      throw unauthorized('OTP_EXPIRED', 'This code expired. Request a new one');
    }
    if (record.attempts >= this.config.otp.maxAttempts) {
      throw tooManyRequests('OTP_TOO_MANY_ATTEMPTS', 'Too many attempts. Request a new code');
    }

    if (record.codeHash !== this.hash(mobile, String(code))) {
      record.attempts += 1;
      const exhausted = record.attempts >= this.config.otp.maxAttempts;
      if (exhausted) record.consumedAt = new Date();
      await record.save();
      if (exhausted) {
        throw tooManyRequests('OTP_TOO_MANY_ATTEMPTS', 'Too many attempts. Request a new code');
      }
      throw unauthorized('INVALID_OTP', 'That code is not correct');
    }

    record.consumedAt = new Date();
    await record.save();
    return mobile;
  }
}
