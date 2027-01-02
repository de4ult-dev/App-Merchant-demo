import { createSign } from 'crypto';

import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';

import { AppConfig, FirebaseAccount } from '../config/app-config';
import { DeviceSession, DeviceSessionDocument } from '../schemas/device-session.schema';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const AT_ONCE = 20;
const TIMEOUT_MS = 10_000;

/** The app's two notification channels, one per sound: app/src/features/notifications/local.ts. */
const CHANNEL = { important: 'important-v2', ordinary: 'ordinary-v2' } as const;

export interface PushMessage {
  recipient: string;
  notification: { id: string | null; type: string; title: string; body: string; data: Record<string, unknown>; followed: boolean };
}

/**
 * Sends notifications through Firebase, which wakes a phone whose app is closed. Without a
 * FIREBASE_SERVICE_ACCOUNT it does nothing, and the app falls back to what its socket hears.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly account: FirebaseAccount | null;
  private access: { token: string; expiresAt: number } | null = null;

  constructor(
    @InjectModel(DeviceSession.name) private readonly devices: Model<DeviceSessionDocument>,
    config: AppConfig,
  ) {
    this.account = config.firebase;
  }

  /** Runs behind the request: a slow or failing Firebase must not hold up what caused it. */
  send(messages: PushMessage[]): void {
    if (!this.account || !messages.length) return;
    void this.deliver(messages).catch((error) => this.logger.error(`push failed: ${error?.message}`));
  }

  private async deliver(messages: PushMessage[]) {
    const byRecipient = new Map(messages.map((message) => [message.recipient, message.notification]));
    const devices = await this.devices
      .find({
        user: { $in: [...byRecipient.keys()].map((id) => new Types.ObjectId(id)) },
        revokedAt: null,
        pushToken: { $ne: null },
        platform: { $ne: 'ios' },
      })
      .select('user pushToken')
      .lean();

    for (let i = 0; i < devices.length; i += AT_ONCE) {
      const batch = devices.slice(i, i + AT_ONCE);
      const results = await Promise.allSettled(batch.map((device) => this.post(device.pushToken!, byRecipient.get(String(device.user))!)));
      for (const result of results) {
        if (result.status === 'rejected') this.logger.warn(`push not sent: ${result.reason?.message}`);
      }
    }
  }

  private async post(pushToken: string, notification: PushMessage['notification'], retry = true): Promise<void> {
    const response = await fetch(`https://fcm.googleapis.com/v1/projects/${this.account!.projectId}/messages:send`, {
      method: 'POST',
      headers: { authorization: `Bearer ${await this.accessToken()}`, 'content-type': 'application/json' },
      body: JSON.stringify({ message: { token: pushToken, android: { priority: 'HIGH', ttl: '86400s' }, data: payload(notification) } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return;

    const reason = await response.text();
    if (response.status === 404 && reason.includes('UNREGISTERED')) {
      // The app was removed from that phone, or its token was replaced.
      await this.devices.updateMany({ pushToken }, { $set: { pushToken: null } });
      return;
    }
    if (response.status === 401) this.access = null;
    if (retry && (response.status === 401 || response.status === 429 || response.status >= 500)) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return this.post(pushToken, notification, false);
    }
    throw new Error(`Firebase answered ${response.status}: ${reason.slice(0, 200)}`);
  }

  /** Google's hour-long token, bought with the service account's signature. */
  private async accessToken(): Promise<string> {
    if (this.access && this.access.expiresAt > Date.now()) return this.access.token;
    const now = Math.floor(Date.now() / 1000);
    const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString('base64url');
    const claim = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: this.account!.clientEmail, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 })}`;
    const signature = createSign('RSA-SHA256').update(claim).sign(this.account!.privateKey, 'base64url');

    const response = await fetch(TOKEN_URL, {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${claim}.${signature}` }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Google refused the service account (${response.status})`);
    const granted = (await response.json()) as { access_token: string; expires_in: number };
    this.access = { token: granted.access_token, expiresAt: Date.now() + (granted.expires_in - 300) * 1000 };
    return this.access.token;
  }
}

/**
 * Data only, in the shape expo-notifications reads: it then draws the notification itself, on the
 * channel that has the right sound, and the tap carries `body` back to the app.
 */
function payload({ id, type, title, body, data, followed }: PushMessage['notification']): Record<string, string> {
  return {
    title,
    message: body,
    channelId: followed ? CHANNEL.important : CHANNEL.ordinary,
    body: JSON.stringify({ ...data, notificationId: id, type }),
    ...(id ? { tag: id } : {}),
  };
}
