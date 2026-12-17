import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { MerchantProfile, MerchantProfileDocument } from '../schemas/merchant-profile.schema';
import {
  BrandFollow,
  BrandFollowDocument,
  ModelFollow,
  ModelFollowDocument,
} from '../schemas/follow.schema';
import { Notification, NotificationDocument } from '../schemas/notification.schema';
import { PhoneModel, PhoneModelDocument } from '../catalog/phone-model.schema';
import { DistributorService } from '../distributor/distributor.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AppConfig } from '../config/app-config';

const DAY_MS = 24 * 60 * 60 * 1000;
const MOVERS_IN_BODY = 3;

/** The wall clock in the digest's own timezone, whatever the server is set to. */
export function localParts(now: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const pick = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? '0');
  const year = pick('year');
  const month = pick('month');
  const day = pick('day');
  return {
    year,
    month,
    day,
    hour: pick('hour') % 24,
    dateKey: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

/** The instant the local day began, so "already sent today" means the merchant's today. */
export function startOfLocalDay(now: Date, timeZone: string): Date {
  const { year, month, day } = localParts(now, timeZone);
  const clock = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const at = (type: string) => Number(clock.find((part) => part.type === type)?.value ?? '0');
  // How far the zone's clock is ahead of UTC at this moment, in milliseconds.
  const zoneNow = Date.UTC(at('year'), at('month') - 1, at('day'), at('hour') % 24, at('minute'), at('second'));
  const offset = zoneNow - (now.getTime() - now.getMilliseconds());
  return new Date(Date.UTC(year, month - 1, day) - offset);
}

/**
 * The morning summary the design puts at 9:00 on screen 28: one notification saying
 * what happened to the prices of the models and brands the merchant follows, in the
 * last day. It is a summary of moves, never a guess: a merchant with nothing moving
 * gets nothing at all.
 */
@Injectable()
export class DigestService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Digest');
  private timer: NodeJS.Timeout | null = null;

  constructor(
    @InjectModel(MerchantProfile.name)
    private readonly profiles: Model<MerchantProfileDocument>,
    @InjectModel(ModelFollow.name)
    private readonly modelFollows: Model<ModelFollowDocument>,
    @InjectModel(BrandFollow.name)
    private readonly brandFollows: Model<BrandFollowDocument>,
    @InjectModel(Notification.name)
    private readonly notifications: Model<NotificationDocument>,
    @InjectModel(PhoneModel.name)
    private readonly catalog: Model<PhoneModelDocument>,
    private readonly distributor: DistributorService,
    private readonly notifier: NotificationsService,
    private readonly config: AppConfig,
  ) {}

  onModuleInit(): void {
    if (!this.config.digest.enabled) return;
    const every = Math.max(1, this.config.digest.tickSeconds) * 1000;
    this.timer = setInterval(() => {
      void this.tick().catch((error) => this.logger.warn(`digest tick failed: ${error}`));
    }, every);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /**
   * The clock gate. The job only speaks inside its own hour, so a server restarted at
   * noon does not send a late morning summary, and a tick every minute cannot send two.
   */
  async tick(now: Date = new Date()) {
    const { hour, dateKey } = localParts(now, this.config.digest.timezone);
    if (hour !== this.config.digest.hour) return { date: dateKey, skipped: 'outside the hour' };
    return this.run(now);
  }

  /** Every merchant who left the morning summary switched on. */
  private async people(): Promise<string[]> {
    const rows = await this.profiles
      .find({ 'settings.notifications.dailyDigest': { $ne: false } })
      .select('user')
      .lean();
    return (rows as any[]).map((row) => String(row.user));
  }

  /** What one merchant watches: their models, plus every model of a brand they follow. */
  private async followedModels(merchantId: string): Promise<Set<string>> {
    const [models, brands] = await Promise.all([
      this.modelFollows
        .find({ merchant: merchantId, notify: true, paused: false })
        .select('phoneModel')
        .lean(),
      this.brandFollows.find({ merchant: merchantId, notify: true }).select('brand').lean(),
    ]);
    const ids = new Set((models as any[]).map((row) => String(row.phoneModel)));
    const brandNames = (brands as any[]).map((row) => row.brand).filter(Boolean);
    if (brandNames.length) {
      const ofBrands = await this.catalog.find({ brand: { $in: brandNames } }).select('_id').lean();
      for (const model of ofBrands as any[]) ids.add(String(model._id));
    }
    return ids;
  }

  /**
   * Send today's summary to everyone who should get one. Safe to call repeatedly: a
   * merchant who already has a digest from today is skipped, which is also what keeps
   * a restart from sending a second one.
   */
  async run(now: Date = new Date()) {
    const { dateKey } = localParts(now, this.config.digest.timezone);
    const moves = await this.distributor.movesSince(new Date(now.getTime() - DAY_MS));
    const moved = new Map(
      moves.filter((move) => move.delta !== 0).map((move) => [move.phoneModelId, move]),
    );

    const recipients = await this.people();
    if (!moved.size) return { date: dateKey, changed: 0, candidates: recipients.length, sent: 0 };

    const dayStart = startOfLocalDay(now, this.config.digest.timezone);
    let sent = 0;

    for (const recipient of recipients) {
      const already = await this.notifications.exists({
        recipient: new Types.ObjectId(recipient),
        type: 'daily_digest',
        createdAt: { $gte: dayStart },
      });
      if (already) continue;

      const followed = await this.followedModels(recipient);
      const hits = [...followed]
        .map((id) => moved.get(id))
        .filter(Boolean)
        .sort((a: any, b: any) => Math.abs(b.delta) - Math.abs(a.delta));
      if (!hits.length) continue;

      const names = await this.catalog
        .find({ _id: { $in: hits.slice(0, MOVERS_IN_BODY).map((hit: any) => new Types.ObjectId(hit.phoneModelId)) } })
        .select('brand modelName')
        .lean();
      const nameById = new Map((names as any[]).map((model) => [String(model._id), `${model.brand} ${model.modelName}`]));

      const count = hits.length;
      const top: any = hits[0];
      const topName = nameById.get(top.phoneModelId) ?? 'موبايل بتتابعه';
      const verb = top.delta < 0 ? 'نزل' : 'طلع';
      const title =
        count === 1
          ? 'ملخص الصبح: سعر موبايل من اللي بتتابعه اتغير'
          : `ملخص الصبح: ${count} موبايلات من اللي بتتابعهم اتغير سعرهم`;
      const body =
        `${topName} ${verb} ${Math.abs(top.delta)} ج.م وبقى ${top.currentLow} ج.م` +
        (count > 1 ? `، و${count - 1} غيرهم كمان` : '');

      await this.notifier.notify({
        recipient,
        type: 'daily_digest',
        title,
        body,
        data: {
          date: dateKey,
          changed: count,
          up: hits.filter((hit: any) => hit.delta > 0).length,
          down: hits.filter((hit: any) => hit.delta < 0).length,
          movers: hits.slice(0, MOVERS_IN_BODY).map((hit: any) => ({
            phoneModelId: hit.phoneModelId,
            name: nameById.get(hit.phoneModelId) ?? null,
            openPrice: hit.openLow,
            currentPrice: hit.currentLow,
            delta: hit.delta,
            currency: hit.currency,
          })),
        },
      });
      sent += 1;
    }

    return { date: dateKey, changed: moved.size, candidates: recipients.length, sent };
  }
}
