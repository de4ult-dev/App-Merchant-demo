import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { durationToSeconds } from '../common/utils/duration';
import { isKnownTimeZone } from '../common/utils/day';

function required(config: ConfigService, name: string): string {
  const value = config.get<string>(name);
  if (!value) {
    throw new Error(
      `${name} is missing. Copy .env.example to .env and set it before starting the server.`,
    );
  }
  return value;
}

function numberFrom(config: ConfigService, name: string, fallback: number): number {
  const raw = config.get<string>(name);
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number(raw);
  if (Number.isNaN(parsed)) throw new Error(`Environment variable ${name} must be a number`);
  return parsed;
}

/**
 * Typed, validated view of the environment. Everything that reads a setting takes it
 * from here instead of touching process.env, so a missing secret fails at boot.
 */
@Injectable()
export class AppConfig {
  readonly nodeEnv: string;
  readonly isProduction: boolean;
  readonly isTest: boolean;
  readonly port: number;
  readonly mongoUri: string;
  readonly corsOrigins: string[] | true;
  readonly jwt: {
    accessSecret: string;
    refreshSecret: string;
    accessTtl: string;
    refreshTtl: string;
    accessTtlSeconds: number;
    refreshTtlSeconds: number;
  };
  readonly otp: {
    sender: 'log' | 'sms';
    fixedCode: string;
    ttlSeconds: number;
    maxAttempts: number;
    resendCooldownSeconds: number;
  };
  readonly admin: { name: string; mobile: string; email: string };
  /** The app's own clock: the day the price screens count from, and the digest's hour. */
  readonly timezone: string;
  readonly storage: {
    driver: 'local' | 'r2';
    localDir: string;
    maxUploadBytes: number;
    publicBaseUrl: string;
  };
  /** Reconcile the database's indexes with the schemas on every boot. */
  readonly syncIndexes: boolean;
  readonly digest: {
    enabled: boolean;
    hour: number;
    tickSeconds: number;
  };

  constructor(config: ConfigService) {
    this.nodeEnv = config.get<string>('NODE_ENV') ?? 'development';
    this.isProduction = this.nodeEnv === 'production';
    this.isTest = this.nodeEnv === 'test';
    this.port = numberFrom(config, 'PORT', 4000);
    this.mongoUri = config.get<string>('MONGO_URI') ?? 'mongodb://127.0.0.1:27017/phones_chat';

    const cors = config.get<string>('CORS_ORIGIN') ?? '*';
    this.corsOrigins =
      cors.trim() === '*'
        ? true
        : cors
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean);

    const accessTtl = config.get<string>('JWT_ACCESS_TTL') ?? '15m';
    const refreshTtl = config.get<string>('JWT_REFRESH_TTL') ?? '30d';
    this.jwt = {
      accessSecret: required(config, 'JWT_ACCESS_SECRET'),
      refreshSecret: required(config, 'JWT_REFRESH_SECRET'),
      accessTtl,
      refreshTtl,
      accessTtlSeconds: durationToSeconds(accessTtl),
      refreshTtlSeconds: durationToSeconds(refreshTtl),
    };

    const sender = (config.get<string>('OTP_SENDER') ?? 'log').toLowerCase();
    if (sender !== 'log' && sender !== 'sms') {
      throw new Error('OTP_SENDER must be "log" or "sms"');
    }
    this.otp = {
      sender,
      fixedCode: config.get<string>('OTP_FIXED_CODE') ?? '123456',
      ttlSeconds: numberFrom(config, 'OTP_TTL_SECONDS', 300),
      maxAttempts: numberFrom(config, 'OTP_MAX_ATTEMPTS', 5),
      resendCooldownSeconds: numberFrom(config, 'OTP_RESEND_COOLDOWN_SECONDS', 60),
    };

    this.admin = {
      name: config.get<string>('ADMIN_NAME') ?? 'Platform Admin',
      mobile: config.get<string>('ADMIN_MOBILE') ?? '+201000000000',
      email: (config.get<string>('ADMIN_EMAIL') ?? 'admin@phones.local').toLowerCase(),
    };

    // A production server must not boot with the demo's front door left open: the fixed OTP lets
    // anyone sign in as any number, the super admin's included. ALLOW_DEMO_LOGIN=true keeps a
    // client demo running on a production build, on purpose.
    if (this.isProduction) {
      const problems: string[] = [];
      const demoLogin = (config.get<string>('ALLOW_DEMO_LOGIN') ?? '').trim().toLowerCase() === 'true';
      if (this.otp.sender === 'log' && !demoLogin) problems.push('OTP_SENDER is "log" (every number signs in with the fixed code)');
      for (const name of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET']) {
        const value = config.get<string>(name) ?? '';
        if (value.startsWith('change-me') || value.length < 32) problems.push(`${name} is the example value or shorter than 32 characters`);
      }
      if (!config.get<string>('ADMIN_MOBILE') && !demoLogin) problems.push('ADMIN_MOBILE is not set (the default super admin number is public)');
      if (problems.length) {
        throw new Error(`Refusing to start in production:\n- ${problems.join('\n- ')}`);
      }
    }

    const driver = (config.get<string>('STORAGE_DRIVER') ?? 'local').toLowerCase();
    if (driver !== 'local' && driver !== 'r2') {
      throw new Error('STORAGE_DRIVER must be "local" or "r2"');
    }
    this.storage = {
      driver,
      localDir: config.get<string>('STORAGE_LOCAL_DIR') ?? './storage',
      maxUploadBytes: numberFrom(config, 'UPLOAD_MAX_BYTES', 12 * 1024 * 1024),
      publicBaseUrl: config.get<string>('PUBLIC_BASE_URL') ?? `http://localhost:${this.port}`,
    };

    const syncFlag = (config.get<string>('SYNC_INDEXES') ?? 'true').trim().toLowerCase();
    this.syncIndexes = syncFlag !== 'false' && syncFlag !== '0' && syncFlag !== 'off';

    // "اتغيّر النهارده" resets at midnight here, not at the server's midnight.
    const timeZone = config.get<string>('APP_TIMEZONE') ?? 'Africa/Cairo';
    if (!isKnownTimeZone(timeZone)) {
      throw new Error(`APP_TIMEZONE is not a timezone the runtime knows: ${timeZone}`);
    }
    this.timezone = timeZone;

    // The morning summary, screen 28: "ملخص الصبح (كل يوم 9:00)". Off in tests unless a
    // test asks for it, so a suite never races the clock.
    const digestFlag = (config.get<string>('DIGEST_ENABLED') ?? (this.isTest ? 'false' : 'true'))
      .trim()
      .toLowerCase();
    const digestHour = numberFrom(config, 'DIGEST_HOUR', 9);
    if (!Number.isInteger(digestHour) || digestHour < 0 || digestHour > 23) {
      throw new Error('DIGEST_HOUR must be an hour from 0 to 23');
    }
    this.digest = {
      enabled: digestFlag !== 'false' && digestFlag !== '0' && digestFlag !== 'off',
      hour: digestHour,
      tickSeconds: Math.max(1, numberFrom(config, 'DIGEST_TICK_SECONDS', 60)),
    };
  }
}
